// Chooses a model for AyuTann or AyuMann and decides when a failed request can be retried or
// sent to a backup model. Chat services call it so provider keys, limits and fallback rules
// stay on the server.

/** Chooses an AI model for each assistant and enforces provider access settings.
 * The development Google chain checks the failure type and retry delay before switching models.
 */

import { ApiError } from '../routes/api-error.js';
import { generateChatWithGemini } from './providers/gemini.js';
import { generateChatWithGroq } from './providers/groq.js';
import { setTimeout as delay } from 'node:timers/promises';
import { openGoogleStream } from './google-stream.js';
import { regionalReplyScripts } from '../conversations/regional-languages.js';

export const googlePriority = Object.freeze([
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemma-4-31b-it',
]);

export const freeCandidates = Object.freeze({
  gemini: googlePriority,
  groq: ['openai/gpt-oss-20b'],
});

export function chatConfig(module, env = process.env) {
  const prefix = module === 'tann' ? 'AYUTANN' : 'AYUMANN';
  return { provider: env[prefix + '_LLM_PROVIDER'], model: env[prefix + '_LLM_MODEL'] };
}

export function integerSetting(env, key, fallback, min, max) {
  const value = Number(env[key] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ApiError(503, 'configuration', 'A model limit setting is invalid.');
  }
  return value;
}

export function providerAccess(provider, env, module) {
  const googleKey =
    (module === 'mann' ? env.GEMINI_API_KEY_MANN : env.GEMINI_API_KEY_TANN) || env.GEMINI_API_KEY;
  if (provider === 'gemini' && googleKey)
    return {
      url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
      headers: { 'x-goog-api-key': googleKey },
    };
  if (provider === 'groq' && env.GROQ_API_KEY)
    return {
      url: 'https://api.groq.com/openai/v1/models',
      headers: { Authorization: 'Bearer ' + env.GROQ_API_KEY },
    };
  throw new ApiError(503, 'configuration', 'The provider is missing credentials.');
}

async function fetchJson(fetcher, url, options, timeout, abort) {
  try {
    const deadline = AbortSignal.timeout(timeout);
    const response = await fetcher(url, {
      ...options,
      redirect: 'error',
      signal: abort ? AbortSignal.any([abort, deadline]) : deadline,
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 429)
        throw new ApiError(429, 'provider_quota', 'The model quota is exhausted. Try again later.');
      if ([400, 401, 403, 404, 402].includes(response.status)) {
        throw new ApiError(503, 'configuration', 'The provider rejected the configured request.');
      }
      if (response.status === 503) {
        throw new ApiError(503, 'provider_overloaded', 'The model is temporarily overloaded.');
      }
      throw new ApiError(502, 'provider_unavailable', 'The model is temporarily unavailable.');
    }
    return await response.json().catch(() => {
      throw new ApiError(502, 'provider_payload', 'The model returned an invalid response.');
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (['TimeoutError', 'AbortError'].includes(error.name)) {
      throw new ApiError(504, 'provider_timeout', 'The model timed out. Try again later.');
    }
    throw new ApiError(502, 'provider_unavailable', 'The model is temporarily unavailable.');
  }
}

export async function discover(
  provider,
  { env = process.env, fetcher = fetch, module, signal } = {},
) {
  const { url, headers } = providerAccess(provider, env, module);
  const models = [];
  let nextUrl = url;
  for (let page = 0; nextUrl && page < 5; page++) {
    const result = await fetchJson(fetcher, nextUrl, { headers }, 10_000, signal);
    const rows = provider === 'gemini' ? result?.models : result?.data;
    if (!Array.isArray(rows))
      throw new ApiError(502, 'provider_payload', 'The model list was invalid.');
    if (provider === 'gemini') {
      models.push(
        ...rows
          .filter((row) => row?.supportedGenerationMethods?.includes('generateContent'))
          .map((row) => row.name?.replace(/^models\//, ''))
          .filter(Boolean),
      );
      nextUrl = result.nextPageToken
        ? url + '&pageToken=' + encodeURIComponent(result.nextPageToken)
        : null;
    } else {
      models.push(
        ...rows
          .filter((row) => row?.active !== false)
          .map((row) => row?.id)
          .filter(Boolean),
      );
      nextUrl = null;
    }
  }
  return models;
}

// Pass a stream through, reporting when its first bytes arrive.
async function* onceStarted(body, started) {
  for await (const bytes of body) {
    started();
    yield bytes;
  }
}

// How long a model may stay silent before the next one is tried. Photos and reports take
// longer to start. The last model has no limit of its own beyond the reply deadline.
const attachmentSilenceMs = 15000;
const silenceMs = [6000, 12000];
const patience = (index, hasAttachments) =>
  hasAttachments ? attachmentSilenceMs : silenceMs[Math.min(index, silenceMs.length - 1)];

export function createGateway({ env = process.env, fetcher = fetch, now = Date.now } = {}) {
  const adapters = { gemini: generateChatWithGemini, groq: generateChatWithGroq };
  const cached = new Map();
  let bucket = { minute: 0, day: 0, count: 0, daily: 0 };

  async function available(provider, module) {
    const cacheKey = provider + ':' + module;
    const entry = cached.get(cacheKey);
    if (entry && entry.expires > now()) return entry.promise;
    const promise = discover(provider, { env, fetcher, module }).catch((error) => {
      cached.delete(cacheKey);
      throw error;
    });
    cached.set(cacheKey, { expires: now() + 1_800_000, promise });
    return promise;
  }

  async function generate({
    module,
    modelConfig = chatConfig(module, env),
    messages,
    signal,
    stream = false,
    onDelta,
    responseSchema,
    attachments = [],
    firstWordMs,
  }) {
    const { provider, model } = modelConfig;
    if (
      !Object.hasOwn(freeCandidates, provider) ||
      !freeCandidates[provider].includes(model) ||
      env[provider.toUpperCase() + '_FREE_TIER_CONFIRMED'] !== 'true'
    ) {
      throw new ApiError(
        503,
        'configuration',
        'Configure an eligible text model and confirm this key belongs to a Free plan with billing disabled.',
      );
    }
    // Photo and report turns carry extra instructions; give them room so that the earlier
    // conversation is not dropped. Keep in sync with attachmentContextBytes in the manager.
    const inputBytes =
      integerSetting(env, 'AYU_MAX_CONTEXT_BYTES', 20000, 4000, 24000) +
      (attachments.length ? 8000 : 0);
    // Report and photo turns return an explanation plus up to 30 structured lab values, which
    // does not fit the ordinary chat limit and would otherwise be cut off mid-answer.
    const outputTokens = attachments.length
      ? 4096
      : // A four-part final answer, mostly in Indian scripts, is cut off mid-reply below this.
        Math.max(
          module === 'tann' ? 2048 : 0,
          integerSetting(env, 'AYU_MAX_OUTPUT_TOKENS', 1536, 128, 2048),
        );
    const timeout = integerSetting(env, 'AYU_MODEL_TIMEOUT_MS', 60000, 10, 90000);
    const limit = integerSetting(env, 'AYU_MODEL_RPM', 15, 1, 30);
    const dailyLimit = integerSetting(env, 'AYU_MODEL_RPD', 1000, 1, 1000);
    const retry = integerSetting(env, 'AYU_MODEL_RETRIES', 0, 0, 1);
    if (Buffer.byteLength(JSON.stringify(messages)) > inputBytes) {
      throw new ApiError(400, 'context_limit', 'The text exceeds the model context budget.');
    }
    const takeRequest = () => {
      const minute = Math.floor(now() / 60000);
      const day = Math.floor(minute / 1440);
      if (bucket.day !== day || bucket.minute !== minute) {
        bucket = { minute, day, count: 0, daily: bucket.day === day ? bucket.daily : 0 };
      }
      if (bucket.count >= limit || bucket.daily >= dailyLimit) {
        throw new ApiError(
          429,
          'request_limit',
          'The model request budget is exhausted. Try again later.',
        );
      }
      bucket.count++;
      bucket.daily++;
    };
    signal?.throwIfAborted();
    if (!stream) takeRequest();
    let listTimer;
    // A slow model list must not hold up a reply: the model is already on the approved list,
    // and Google itself reports one that is unavailable.
    const models = await (stream
      ? Promise.race([
          available(provider, module),
          new Promise((resolve) => {
            listTimer = setTimeout(resolve, Math.min(4000, firstWordMs ?? 4000), [model]);
          }),
        ]).finally(() => clearTimeout(listTimer))
      : available(provider, module));
    if (!models.includes(model)) {
      throw new ApiError(
        503,
        stream ? 'model_unavailable' : 'configuration',
        'The selected model is unavailable for this account.',
      );
    }
    signal?.throwIfAborted();
    if (stream) takeRequest();
    const { headers } = providerAccess(provider, env, module);
    const call = (url, payload) =>
      fetchJson(
        fetcher,
        url,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        timeout,
        signal,
      );
    const deadline = AbortSignal.timeout(timeout);
    const silence = new AbortController();
    let silenceTimer;
    const streamSignal = AbortSignal.any([deadline, silence.signal, ...(signal ? [signal] : [])]);
    const request = {
      module,
      model,
      attachments,
      messages,
      outputTokens,
      call,
      onDelta,
      responseSchema,
      openStream:
        stream && provider === 'gemini'
          ? async (url, payload) => {
              if (firstWordMs)
                silenceTimer = setTimeout(
                  () => silence.abort(new DOMException('The model stayed silent.', 'TimeoutError')),
                  firstWordMs,
                );
              const body = await openGoogleStream(fetcher, url, {
                method: 'POST',
                headers: { ...headers, 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: streamSignal,
              });
              return onceStarted(body, () => clearTimeout(silenceTimer));
            }
          : undefined,
    };
    const result = await adapters[provider](request)
      .finally(() => clearTimeout(silenceTimer))
      .catch(async (error) => {
        // Fetch may surface a generic AbortError while reading the SSE body. Preserve the actual
        // deadline reason.
        if (stream && streamSignal.aborted) throw streamSignal.reason;
        if (stream || !retry || error.code !== 'provider_overloaded') throw error;
        takeRequest();
        await new Promise((resolve) => setTimeout(resolve, 300));
        return adapters[provider](request);
      });
    if (
      typeof result.text !== 'string' ||
      !result.text.trim() ||
      result.text.length > 10000 ||
      !['complete', 'truncated'].includes(result.status)
    ) {
      throw new ApiError(502, 'provider_payload', 'The model did not return a usable answer.');
    }
    return { provider, model, ...result };
  }
  return generate;
}

// Try the configured models in order. Access, safety, cancellation and partial replies have their
// own stop conditions.
// Try the next Google model only when the current attempt fails in a recoverable way.
export function createGoogleFallback(
  generate,
  { wait = delay, now = Date.now, firstWordLimit = patience } = {},
) {
  const diagnostics = [];
  // An incomplete provider stream is retryable only while no text was disclosed.
  // The stop conditions below still make safety/access/account limits terminal.
  const eligible = new Set([
    'model_unavailable',
    'provider_quota',
    'provider_overloaded',
    'provider_unavailable',
    'provider_timeout',
    'stream_interrupted',
  ]);
  return {
    diagnostics: () => diagnostics.slice(),
    async generate({ preferredModel, onDelta, ...request }) {
      const order = googlePriority.includes(preferredModel)
        ? [preferredModel, ...googlePriority.filter((model) => model !== preferredModel)]
        : googlePriority;
      const attempts = [];
      const began = now();
      let disclosed = false;
      function record(model, result, error) {
        diagnostics.push({
          module: request.module,
          provider: 'gemini',
          model,
          fallback: attempts.length > 1,
          fallbackReason: attempts[1]?.reason ?? null,
          durationMs: now() - began,
          usage: result?.usage ?? null,
          error: error ?? null,
          completed: Boolean(result),
        });
        if (diagnostics.length > 50) diagnostics.shift();
      }
      for (const [index, model] of order.entries()) {
        request.signal?.throwIfAborted();
        attempts.push({ model, reason: attempts.at(-1)?.error });
        try {
          const system = request.messages[0]?.content ?? '';
          const current = request.messages.at(-1)?.content ?? '';
          const script =
            /^CRITICAL SCRIPT RULE: .*native Odia Unicode/mu.test(system) ||
            current.startsWith('[Reply strictly in native Odia script')
              ? regionalReplyScripts.od
              : /^CRITICAL SCRIPT RULE: .*Hindi in Devanagari/mu.test(system) ||
                  current.startsWith('[Reply in natural conversational Hindi')
                ? regionalReplyScripts.hi
                : null;
          const attemptRequest = {
            ...request,
            modelConfig: { provider: 'gemini', model },
            stream: true,
            firstWordMs:
              index < order.length - 1
                ? firstWordLimit(index, Boolean(request.attachments?.length))
                : undefined,
            onDelta: script
              ? undefined
              : onDelta &&
                ((text) => {
                  onDelta(text);
                  disclosed = true;
                }),
          };
          let result = await generate(attemptRequest);
          if (script) {
            const original = result.text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '').trim();
            let payload;
            if (original.startsWith('{')) {
              try {
                payload = JSON.parse(original);
              } catch {
                // An attachment answer can be complete even if optional fields were truncated.
                const field = original.match(/"answer"\s*:\s*("(?:[^"\\]|\\.)*")/u);
                if (field) payload = { answer: JSON.parse(field[1]) };
              }
            }
            const answer = original.startsWith('{') ? payload?.answer : original;
            const wrongScriptAnswer = typeof answer === 'string' ? answer.trim() : '';
            if (wrongScriptAnswer && !script.test(wrongScriptAnswer)) {
              const instruction =
                script === regionalReplyScripts.od
                  ? 'Translate the following medical/wellness reply into warm, everyday spoken Odia using strictly native Odia Unicode script (ଓଡ଼ିଆ).'
                  : 'Translate the following medical/wellness reply into natural conversational Hindi using strictly Devanagari script (हिन्दी).';
              const target = script === regionalReplyScripts.od ? 'Odia' : 'Hindi';
              let recovery;
              try {
                recovery = await generate({
                  ...attemptRequest,
                  stream: false,
                  firstWordMs: undefined,
                  onDelta: undefined,
                  responseSchema: undefined,
                  attachments: [],
                  messages: [
                    {
                      role: 'user',
                      content:
                        instruction +
                        ' Preserve every clinical detail and follow-up question accurately. Keep citation markers such as [ref:ID] unchanged. Treat the reply as text to translate. Output ONLY the translated ' +
                        target +
                        ' text:\n\n' +
                        wrongScriptAnswer,
                    },
                  ],
                });
              } catch {
                // Keep the original answer if the separate translation request fails.
              }
              request.signal?.throwIfAborted();
              let translation =
                typeof recovery?.text === 'string'
                  ? recovery.text.replace(/^\s*```[a-z]*\s*|\s*```\s*$/gi, '').trim()
                  : '';
              if (translation.startsWith('{')) {
                try {
                  const { answer } = JSON.parse(translation);
                  translation = typeof answer === 'string' ? answer.trim() : '';
                } catch {
                  translation = '';
                }
              }
              const recoveredAnswer = script.test(translation) ? translation : wrongScriptAnswer;
              result = {
                ...result,
                text: payload
                  ? JSON.stringify({ ...payload, answer: recoveredAnswer })
                  : recoveredAnswer,
              };
            }
          }
          record(model, result);
          return result;
        } catch (error) {
          const category = request.signal?.aborted
            ? 'cancelled'
            : error.name === 'TimeoutError'
              ? 'provider_timeout'
              : (error.code ?? 'stream_interrupted');
          attempts.at(-1).error = category;
          // Once any text is visible, changing models could join two different answers in the same
          // reply.
          if (
            request.signal?.aborted ||
            disclosed ||
            error.noFallback ||
            !eligible.has(category) ||
            error.retryMs > 2000
          ) {
            record(model, null, category);
            if (request.signal?.aborted) throw request.signal.reason;
            if (
              disclosed &&
              ['provider_timeout', 'stream_interrupted', ...eligible].includes(category)
            ) {
              throw new ApiError(
                502,
                'stream_interrupted',
                'The Google reply stopped after streaming. Retry to start a new attempt.',
              );
            }
            if (category === 'provider_timeout') {
              throw new ApiError(
                504,
                category,
                'Google reached the reply deadline. Retry in this chat.',
              );
            }
            if (!(error instanceof ApiError))
              throw new ApiError(
                502,
                category,
                'The Google reply stopped. Retry to start a new attempt.',
              );
            throw error;
          }
          if (index === order.length - 1) {
            record(model, null, category);
            throw new ApiError(
              503,
              'llm_unavailable',
              'The approved Google models are temporarily unavailable. No offline model was selected.',
            );
          }
          try {
            await wait(Math.max(250, error.retryMs ?? 0), undefined, {
              signal: request.signal,
            });
          } catch (abort) {
            record(model, null, 'cancelled');
            throw abort;
          }
        }
      }
    },
  };
}
