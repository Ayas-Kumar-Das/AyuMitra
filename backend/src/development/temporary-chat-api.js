import { conversationLanguages } from '../conversations/regional-languages.js';
import { voiceProvider, sarvamSelected, geminiLiveSelected } from '../speech/voice-provider.js';
// Handles local development chat and speech requests for both assistants. It connects the browser to in-memory sessions, model access and clinical search.

import { validateReply } from '../conversations/reply-validation.js';
import { userProfileSchema } from '../conversations/user-profile-context.js';
/** Handles anonymous development sessions, knowledge lookup and conversation streams.
 * Restricts this API to loopback testing and checks which sources a model may receive.
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { ApiError, found } from '../routes/api-error.js';
import { createConversations } from '../conversations/conversation-manager.js';
import { createSpeechApi } from '../speech/speech-test-api.js';
import { whisperModels } from '../speech/groq-stt.js';
import { createDictation } from '../speech/dictation.js';
import { createDevelopmentModel } from './development-model.js';
import { createPersistentRetrieval } from '../knowledge/medical-document-search.js';
import { permitsHostedEvidence } from '../knowledge/hosted-evidence-policy.js';
import { googleFixtures } from '../ai/google-fixtures.js';
import { classifyHostedInput, requireHostedInput } from '../ai/hosted-input-policy.js';
import { createWindowsStt } from '../speech/windows-stt.js';
import { localTtsConfigured } from '../speech/local-language-tts.js';
import { createLocalPdfDocuments } from '../knowledge/local-pdf-documents.js';

const header = 'x-ayu-development';
const ttl = 20 * 60_000;
const scope = '/api/dev/ayu';
const empty = { language: 'auto' };
// Bounded, request-scoped local test data. Unknown fields and identifiers are rejected.
const profileField = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine(
    (value) => !/@|https?:|\d{6,}|passport|aadhaar|patient id|my name/i.test(value),
  );
const profileSchema = z
  .object({
    age: z.number().int().min(0).max(120).optional(),
    conditions: z.array(profileField).max(10).optional(),
    allergies: z.array(profileField).max(10).optional(),
    medications: z.array(profileField).max(10).optional(),
  })
  .strict();

async function json(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new ApiError(415, 'content_type', 'Send application/json.');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 3200000)
      throw new ApiError(413, 'body_limit', 'The request is too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'invalid_json', 'Invalid JSON body.');
  }
}

function guard(request, pdfNavigation = false) {
  const host = new URL('http://' + request.headers.host);
  if (
    !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(request.socket.remoteAddress) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(host.hostname) ||
    (request.headers.origin && request.headers.origin !== host.origin) ||
    request.headers['sec-fetch-site'] === 'cross-site' ||
    (!pdfNavigation && request.headers[header] !== '1')
  ) {
    throw new ApiError(403, 'local_only', 'Use the matching local AyuMitra frontend.');
  }
  return new URL(request.url, host);
}

function clean(text) {
  return text
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email removed]')
    .replace(/(?<!\w)(?:\+?\d[\s().-]*){10,15}(?!\w)/g, '[number removed]');
}

export function createLocalApi({
  env = process.env,
  model = createDevelopmentModel(env),
  retrieval = createPersistentRetrieval(undefined, {
    useVectors: env.AYU_DEV_KNOWLEDGE_VECTORS !== 'false',
    env,
  }),
  now = Date.now,
  stt,
  tts,
  documents = createLocalPdfDocuments(),
  logger = (record) => console.warn(JSON.stringify(record)),
} = {}) {
  const hostedProfiles =
    model.provider === 'gemini' && env.AYU_ALLOW_HOSTED_USER_INPUT === 'true';
  const cookie = 'ayu_local_session_' + (Number(env.PORT) || 3002);
  const identities = new Map();
  const sweeper = setInterval(() => {
    service.sweep();
    for (const [key, value] of identities) {
      if (value.expiry <= now()) {
        service.clear(key);
        identities.delete(key);
      }
    }
  }, 30000).unref();
  let activeModels = 0;
  let activeDocuments = 0;
  const classifications = [];
  const searchSources = (module, text, options) =>
    retrieval.searchAsync
      ? retrieval.searchAsync(module, text, options)
      : retrieval.search(module, text, options);
  const eligibleSources = async (module, text, options = {}) => {
    if (model.provider === 'local') return searchSources(module, text, options);
    if (model.provider !== 'gemini') return [];
    const sources =
      module === 'tann'
        ? [
            ...(await searchSources(module, text, {
              ...options,
              hosted: false,
              publicOnly: true,
            })),
            ...retrieval.search(module, text, { hosted: true }),
          ]
        : retrieval.search(module, text, { hosted: true });
    return [
      ...new Map(
        sources
          .filter((source) => permitsHostedEvidence(source, 'google-synthetic'))
          .map((source) => [source.id, source]),
      ).values(),
    ].slice(0, 4);
  };
  const service = createConversations({
    ttl,
    now,
    validateReply,
    rejectUnknownCitations: false,
    prepareTurn:
      model.provider === 'gemini'
        ? (module, text, history, options) => {
            const decision = classifyHostedInput(module, text, {
              hasAttachments: options.attachments.length > 0,
              educationalContext: history.some((turn) => {
                if (turn.role !== 'user') return false;
                try {
                  const data = JSON.parse(turn.content);
                  return (
                    data.educational === true ||
                    ['education', 'synthetic'].includes(
                      classifyHostedInput(module, data.message).category,
                    )
                  );
                } catch {
                  return false;
                }
              }),
            });
            classifications.push({
              requestId: options.requestId,
              module,
              version: decision.version,
              category: decision.category,
              reason: decision.reason,
              allowed: decision.allowed,
            });
            if (classifications.length > 50) classifications.shift();
            if (!decision.allowed) requireHostedInput(module, text);
            return decision;
          }
        : undefined,
    store: {
      profile: (key, id) => {
        const owner = identities.get(key);
        return owner?.profile.id === id ? owner.profile : null;
      },
    },
    // After input-policy approval the shared manager matches medicine mentions
    // locally, then resolves only recognized terms through the read-only catalog
    // and public guide cache. Mann never receives medication guides.
    retrieve: async (module, text, options) => ({
      status: retrieval.count ? 'ready' : 'unavailable',
      sources: await eligibleSources(module, text, options),
    }),
    async generate({
      module,
      messages,
      signal,
      onDelta,
      externalConsent,
      preferredModel,
      evidenceIds,
      attachments,
    }) {
      if (model.provider !== 'local' && externalConsent !== true) {
        throw new ApiError(
          403,
          'consent_required',
          'Allow external processing before sending an educational test question to a remote model.',
        );
      }
      if (activeModels >= 1)
        throw new ApiError(
          429,
          'model_busy',
          'Another local turn is processing. Try again shortly.',
        );
      activeModels++;
      try {
        // Hold physical-health text until the completed response passes checks.
        let prefix = '';
        const inspectDelta = (fragment) => {
          prefix += fragment;
          validateReply(prefix);
          if (module === 'mann') onDelta?.(fragment);
        };
        return await model.generate({
          module,
          messages,
          signal,
          preferredModel,
          evidenceIds,
          attachments,
          onDelta: model.provider === 'gemini' && !onDelta ? undefined : inspectDelta,
        });
      } finally {
        activeModels--;
      }
    },
  });

  function identity(request) {
    const key = request.headers.cookie?.match(
      new RegExp('(?:^|;\\s*)' + cookie + '=([A-Za-z0-9_-]{43})(?:;|$)'),
    )?.[1];
    const record = identities.get(key);
    return record?.expiry > now() ? { key, record } : null;
  }
  const voiceEnabled = env.AYU_DEV_ENABLE_VOICE === 'true';
  const windowsStt =
    env.AYU_DEV_STT_PROVIDER === 'windows' && process.platform === 'win32';
  const dictation = createDictation({ env });
  const windowsTranscribe = windowsStt ? createWindowsStt() : null;
  const speech = createSpeechApi({
    enabled: voiceEnabled,
    env: { ...env, SPEECH_TEST_MODE: voiceEnabled ? 'true' : 'false' },
    basePath: scope + '/speech',
    authorize: (request) => Boolean(identity(request)),
    rejectSilence: true,
    stt:
      stt ??
      ((input) =>
        windowsTranscribe && !dictation.available(input.module)
          ? windowsTranscribe(input)
          : dictation.transcribe(input)),
    tts,
  });

  async function handle(request, response) {
    const requestId = randomUUID();
    response.setHeader('X-Ayu-Request-Id', requestId);
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const send = (value) => response.end(JSON.stringify(value));
    const abort = new AbortController();
    const onClose = () => abort.abort();
    response.once('close', onClose);
    let streaming = false;
    const event = (value) => response.write(JSON.stringify(value) + '\n');
    try {
      // Browser PDF navigation cannot attach our fetch-only development header.
      // Only this GET route permits its absence; loopback/origin/cookie checks remain.
      const pdfMatch =
        request.method === 'GET' &&
        /^\/api\/dev\/ayu\/documents\/([A-Za-z0-9_-]{1,140})\/pdf$/.exec(
          request.url.split('?')[0],
        );
      const { pathname } = guard(request, Boolean(pdfMatch));
      let visitor = identity(request);
      if (pathname === scope + '/status' && request.method === 'GET') {
        if (!visitor) {
          if (identities.size >= 200)
            throw new ApiError(
              429,
              'local_limit',
              'Too many local identities. Try again later.',
            );
          const key = randomBytes(32).toString('base64url');
          const record = {
            expiry: now() + ttl * 3,
            profile: {
              id: randomUUID(),
              kind: 'self',
              details: { name: 'Synthetic test profile', age: 30 },
              authorization: null,
            },
            recent: [],
          };
          identities.set(key, record);
          visitor = { key, record };
          response.setHeader(
            'Set-Cookie',
            cookie + '=' + key + '; Path=' + scope + '; HttpOnly; SameSite=Strict',
          );
        }
        const sttModel = windowsStt
          ? 'Windows English desktop dictation'
          : env.STT_MODEL || whisperModels[0];
        const sttByModule = Object.fromEntries(
          ['tann', 'mann'].map((module) => [
            module,
            voiceEnabled && (windowsStt || dictation.available(module)),
          ]),
        );
        const localSttByModule = Object.fromEntries(
          ['tann', 'mann'].map((module) => [
            module,
            voiceEnabled && windowsStt && !dictation.available(module),
          ]),
        );
        return send({
          enabled: true,
          authRequired: false,
          persistent: false,
          profile: visitor.record.profile,
          llm: { ...(await model.status()), hostedProfileContext: hostedProfiles },
          rag: {
            ready: !!retrieval.count,
            count: retrieval.count,
            passages: retrieval.passages ?? retrieval.count,
            vectors: retrieval.vectors ?? 0,
            documentVectors: retrieval.documentVectors ?? 0,
            method: retrieval.method ?? 'three-note fallback',
          },
          voice: {
            provider: voiceProvider(env),
            sarvam: voiceEnabled && sarvamSelected(env),
            live: Object.fromEntries(
              ['tann', 'mann'].map((module) => [
                module,
                geminiLiveSelected(env) && env.AYU_DEV_GEMINI_LIVE === 'true' &&
                  env.GEMINI_FREE_TIER_CONFIRMED === 'true' &&
                  Boolean(
                    env['GEMINI_API_KEY_' + module.toUpperCase()] || env.GEMINI_API_KEY,
                  ),
              ]),
            ),
            enabled: voiceEnabled,
            stt: sttByModule.tann || sttByModule.mann,
            sttByModule,
            localSttByModule,
            localStt: localSttByModule.tann || localSttByModule.mann,
            model: sarvamSelected(env) ? (env.SARVAM_STT_MODEL || 'saaras:v4') : sttModel,
            localTts: voiceEnabled && localTtsConfigured(env),
            edge:
              voiceEnabled &&
              env.TTS_PROVIDER === 'edge' &&
              env.EDGE_TTS_PERMISSION_CONFIRMED === 'true',
            browserPlayback: voiceEnabled,
          },
        });
      }
      if (!visitor)
        throw new ApiError(
          401,
          'local_session',
          'The local test identity expired. Reload the page.',
        );
      if (pdfMatch) {
        const recent = (visitor.record.downloads = (
          visitor.record.downloads ?? []
        ).filter((time) => now() - time < 60000));
        if (recent.length >= 18 || activeDocuments >= 2)
          throw new ApiError(
            429,
            'document_limit',
            'Too many local PDF requests. Try again shortly.',
          );
        recent.push(now());
        activeDocuments++;
        try {
          const bytes = await documents.read(pdfMatch[1], abort.signal);
          response.setHeader('Content-Type', 'application/pdf');
          response.setHeader('Content-Disposition', 'inline; filename="document.pdf"');
          response.setHeader('X-Content-Type-Options', 'nosniff');
          response.setHeader('Content-Length', bytes.length);
          return response.end(bytes);
        } finally {
          activeDocuments--;
        }
      }
      if (pathname === scope + '/model-diagnostics' && request.method === 'GET') {
        return send({
          requests: model.diagnostics?.() ?? [],
          classifications: classifications.slice(),
        });
      }
      if (pathname === scope + '/knowledge-fixtures' && request.method === 'GET') {
        return send({ fixtures: googleFixtures });
      }
      if (pathname.startsWith(scope + '/speech/')) return await speech(request, response);
      if (request.method !== 'POST')
        throw new ApiError(404, 'not_found', 'Local route not found.');
      const { key, record } = visitor;
      record.recent = record.recent.filter((time) => now() - time < 60000);
      if (record.recent.length >= 18)
        throw new ApiError(
          429,
          'local_limit',
          'Local conversation request limit reached.',
        );
      record.recent.push(now());
      if (pathname === scope + '/knowledge-search') {
        const data = await json(request);
        if (
          !['tann', 'mann'].includes(data?.module) ||
          typeof data.text !== 'string' ||
          !data.text.trim() ||
          data.text.length > 2000
        ) {
          throw new ApiError(
            400,
            'invalid_search',
            'Choose a module and enter a fictional question.',
          );
        }
        const question = clean(data.text.trim());
        const decision = classifyHostedInput(data.module, question);
        return send({
          sources: retrieval.search(data.module, question),
          eligibleSources: await eligibleSources(data.module, decision.text ?? question, {
            externalConsent: decision.allowed && data.externalConsent === true,
            signal: abort.signal,
          }),
          method: retrieval.method ?? 'three-note fallback',
          eligible:
            model.provider === 'local' ||
            (model.provider === 'gemini' && decision.allowed),
        });
      }
      if (pathname === scope + '/sessions') {
        const data = await json(request);
        if (!['tann', 'mann'].includes(data?.module))
          throw new ApiError(400, 'invalid_module', 'Choose AyuTann or AyuMann.');
        return send(
          await service.start(key, {
            module: data.module,
            mode: 'temporary',
            profileId: record.profile.id,
          }),
        );
      }
      const match = /^\/api\/dev\/ayu\/sessions\/([a-f0-9-]{36})\/(messages|end)$/.exec(
        pathname,
      );
      found(match);
      const [, id, operation] = match;
      if (operation === 'end') return send(service.discard(key, id));
      const body = await json(request);
      const text = typeof body?.text === 'string' && body.text.trim();
      if (!text || text.length > 2000)
        throw new ApiError(400, 'invalid_text', 'Enter between 1 and 2,000 characters.');
      if (
        body.language !== undefined &&
        !conversationLanguages.includes(
          body.language,
        )
      ) {
        throw new ApiError(
          400,
          'invalid_language',
          'Choose an available reply language.',
        );
      }
      if (
        body.turnId !== undefined &&
        (typeof body.turnId !== 'string' ||
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.turnId))
      ) {
        throw new ApiError(400, 'invalid_turn', 'The turn identifier is invalid.');
      }
      const attachments = body.attachments; // The conversation manager validates using the real session module.
      let userProfileContext;
      if (body.userProfileContext !== undefined) {
        const parsed = userProfileSchema.safeParse(body.userProfileContext);
        if (!parsed.success)
          throw new ApiError(
            400,
            'invalid_profile_context',
            'Invalid local profile context.',
          );
        userProfileContext = parsed.data;
      }
      let profileContext;
      if (body.profileContext !== undefined) {
        if (model.provider !== 'local')
          throw new ApiError(
            400,
            'private_data_restricted',
            'Profile context is supported only by the local development adapter.',
          );
        const parsed = profileSchema.safeParse(body.profileContext);
        if (!parsed.success)
          throw new ApiError(
            400,
            'invalid_profile_context',
            'Use bounded age, conditions, allergies and medications fields without identifiers.',
          );
        profileContext = parsed.data;
      }
      const wantsStream = request.headers.accept === 'application/x-ndjson';
      function begin() {
        if (streaming) return;
        response.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        streaming = true;
      }
      const result = await service.send(
        key,
        id,
        { text: clean(text) },
        { ...empty, language: body.language ?? empty.language },
        {
          signal: abort.signal,
          attachments,
          profileContext,
          userProfileContext,
          allowHostedProfileContext: hostedProfiles,
          minorMode: body.minorMode === true,
          allowPrivateContext: model.provider === 'local',
          externalConsent: body.externalConsent,
          turnId: body.turnId,
          requestId,
          onStage: wantsStream
            ? (stage, detail) => {
                begin();
                event({ stage, ...detail });
              }
            : undefined,
          onDelta: wantsStream
            ? (delta) => {
                begin();
                event({ delta });
              }
            : undefined,
        },
      );
      if (result.evidence) {
        result.evidence = {
          ...result.evidence,
          sources: result.evidence.sources.map((source) => ({
            ...source,
            ...(source.document && documents.available(source.document)
              ? { documentId: source.document }
              : {}),
          })),
        };
        const cited = new Set(result.evidence.citedIds ?? []);
        result.citations = result.evidence.sources.filter((source) =>
          cited.has(source.id),
        );
      }
      if (!wantsStream) return send(result);
      begin();
      event({ reply: result });
      response.end();
    } catch (error) {
      if (abort.signal.aborted || response.destroyed) return;
      const issue =
        error instanceof ApiError
          ? error
          : new ApiError(
              503,
              'local_unavailable',
              'The local conversation service is unavailable.',
            );
      // Log fixed metadata only: no bodies, URLs, cookies, session IDs, provider payloads or stack messages.
      const stage = error.classification
        ? 'classification'
        : /^(?:response_|evidence_|reply_)/.test(issue.code)
          ? 'response_validation'
          : /^(?:provider_|model_|llm_|stream_|google_|context_|configuration|request_limit)/.test(
                issue.code,
              )
            ? 'provider'
            : 'request';
      logger({
        event: 'local_chat_error',
        requestId,
        stage,
        code: issue.code,
        status: issue.status,
        ...(error.classification ? { classification: error.classification } : {}),
      });
      const payload = { error: { code: issue.code, message: issue.message, requestId } };
      if (streaming) {
        event({ ...payload, status: issue.status });
        response.end();
      } else {
        if (issue.status === 413) response.setHeader('Connection', 'close');
        response.writeHead(issue.status, {
          'Content-Type': 'application/json; charset=utf-8',
        });
        send(payload);
      }
    } finally {
      response.removeListener('close', onClose);
    }
  }
  return {
    handle,
    liveEvidence: async (query) =>
      (
        await searchSources('tann', query, {
          hosted: false,
          publicOnly: true,
          externalConsent: false,
        })
      ).filter((source) => permitsHostedEvidence(source, 'google-synthetic')),
    close() {
      clearInterval(sweeper);
      for (const key of identities.keys()) service.clear(key);
      identities.clear();
      retrieval.close();
    },
  };
}
