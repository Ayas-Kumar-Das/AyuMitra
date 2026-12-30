// Connects temporary development conversations to a local inference server or an
// approved hosted provider. Hosted tests follow provider gates and consent checks.

import {
  reportTurn,
  labMarkerJsonSchema,
  validateLabMarkers,
} from '../conversations/lab-report.js';

import { ApiError } from '../routes/api-error.js';
import {
  chatConfig,
  createGateway,
  createGoogleFallback,
  discover,
  freeCandidates,
  googlePriority,
} from '../ai/chat-gateway.js';
import { prepareHostedMessages } from '../ai/hosted-input-policy.js';
import { causesAsTag, causesJsonSchema } from '../conversations/case-notes.js';
import { choicesAsTag, choicesJsonSchema } from '../conversations/symptom-interview.js';
import { memoryNotesSchema, memoryNotesTask } from '../conversations/memory-notes.js';
import { photoFindingsJsonSchema, photoFindingsTask } from '../conversations/photo-findings.js';

const unavailable = () =>
  new ApiError(
    503,
    'llm_unavailable',
    'The development model is unavailable. Start the configured local model server or check provider access.',
  );
const languageNames = {
  en: 'English',
  hi: 'Hindi',
  hinglish: 'Hindi-English',
  'hi-Latn': 'Romanized Hindi',
  od: 'Odia',
};

function localMessages(messages) {
  let language;
  const turns = messages.map((message) => {
    if (message.role !== 'user') return message;
    try {
      const data = JSON.parse(message.content);
      if (typeof data?.message === 'string') {
        language = languageNames[data.language];
        return { ...message, content: data.message };
      }
    } catch {
      /* local safety turns already use plain text */
    }
    return message;
  });
  if (language && turns[0]?.role === 'system') {
    turns[0] = {
      ...turns[0],
      content: turns[0].content + '\nCurrent response language: ' + language + '.',
    };
  }
  return turns;
}

export function createDevelopmentModel(env = process.env, fetcher = fetch) {
  const gateway = createGateway({ env, fetcher });
  const provider = env.AYU_DEV_LLM_PROVIDER || 'gemini';
  const google = createGoogleFallback(gateway);
  const googleEnabled =
    env.AYU_DEV_GOOGLE_SYNTHETIC === 'true' &&
    env.GEMINI_FREE_TIER_CONFIRMED === 'true' &&
    Boolean(env.GEMINI_API_KEY || env.GEMINI_API_KEY_TANN || env.GEMINI_API_KEY_MANN);
  const port = Number(env.AYU_LOCAL_LLM_PORT || 8080);
  const base = 'http://127.0.0.1:' + port + '/v1/';
  const model = env.AYU_LOCAL_LLM_MODEL;
  let latest;
  const check = async (module) => {
    if (provider === 'gemini' && googleEnabled) {
      try {
        return (await discover('gemini', { env, fetcher, module })).some((id) =>
          googlePriority.includes(id),
        );
      } catch {
        return false;
      }
    }
    if (provider === 'local' && model && Number.isInteger(port) && port >= 1024 && port <= 65535) {
      try {
        const response = await fetcher(base + 'models', {
          redirect: 'error',
          signal: AbortSignal.timeout(2000),
        });
        if (response.ok && (await response.json()).data?.some((row) => row.id === model))
          return true;
      } catch {
        /* unavailable */
      }
    }
    if (
      provider === 'groq' &&
      env.AYU_DEV_REMOTE_USE_CONFIRMED === 'true' &&
      env.GROQ_FREE_TIER_CONFIRMED === 'true'
    ) {
      const config = chatConfig(module, env);
      if (config.provider === 'groq' && freeCandidates.groq.includes(config.model)) {
        try {
          return (await discover('groq', { env, fetcher })).includes(config.model);
        } catch {
          /* unavailable */
        }
      }
    }
    return false;
  };

  return {
    provider,
    diagnostics: google.diagnostics,
    async status() {
      if (!latest || latest.until < Date.now()) {
        latest = {
          until: Date.now() + 15000,
          value: Promise.all(['tann', 'mann'].map(check)),
        };
      }
      const [tann, mann] = await latest.value;
      return {
        tann,
        mann,
        provider,
        remote: provider !== 'local',
        model: provider === 'gemini' ? googlePriority[0] : provider === 'local' ? model : undefined,
      };
    },
    async generate({
      module,
      messages,
      signal,
      onDelta,
      preferredModel,
      evidenceIds = [],
      attachments = [],
      previewProfilePermission = false,
      task,
      notesFrom,
    }) {
      signal?.throwIfAborted();
      if (attachments.length && provider !== 'gemini')
        throw new ApiError(
          400,
          'attachments_unavailable',
          'Attachments require the Gemini preview.',
        );
      if (provider === 'gemini') {
        if (!googleEnabled)
          throw new ApiError(
            503,
            'google_gate',
            'Google generation is disabled. Confirm the configured key belongs to the intended Free project with billing disabled, then enable synthetic evaluation.',
          );
        // Notes are read from a saved chat whose identifiers are already removed. The request always
        // uses the steadier AyuTann settings, whichever assistant the chat was with.
        if (task === memoryNotesTask)
          return google.generate({
            module: 'tann',
            messages,
            signal,
            responseSchema: memoryNotesSchema(notesFrom),
          });
        // Recheck history and adult profile permission at the transport boundary; strip structured
        // user wrappers.
        const prepared = prepareHostedMessages(module, messages, {
          hasAttachments: attachments.length > 0,
          allowHostedUserInput:
            previewProfilePermission === true ||
            (env.AYU_ALLOW_HOSTED_USER_INPUT === 'true' && env.NODE_ENV !== 'production'),
        });
        // The private photo scan returns its own fields, not an answer for the user.
        if (task === photoFindingsTask)
          return google.generate({
            module,
            messages: prepared,
            attachments,
            signal,
            responseSchema: photoFindingsJsonSchema,
          });
        // The conversation builder owns personality and rhythm. This transport adds
        // only source obligations, so AyuMann does not inherit a clinical persona.
        if (evidenceIds.length)
          prepared[0] = {
            ...prepared[0],
            content:
              prepared[0].content +
              '\nUse the supplied evidence only for claims it supports. Include supporting IDs in [ref:ID] format for this turn, even if a source appeared earlier. Follow the selected assistant’s conversational style.',
          };
        let currentText = '';
        try {
          currentText = JSON.parse(messages.at(-1).content).message ?? '';
        } catch {}
        const report =
          module === 'tann' &&
          !currentText.startsWith('List clearly readable medicine names') &&
          reportTurn(currentText, attachments);
        const photosOnly =
          attachments.length > 0 &&
          attachments.every(
            (item) => item.kind === 'image' && !item.isDocument && item.sourceType !== 'document',
          );
        // Every AyuTann answer returns its causes, tap answers and urgency as fields. Only the
        // separate medicine-name reading pass returns a plain list.
        const structured =
          module === 'tann' && !currentText.startsWith('List clearly readable medicine names');
        // Lab reports explain values; symptom and photo turns also rank the likely causes.
        const ranksCauses = structured && (photosOnly || !report);
        const responseSchema = structured
          ? {
              type: 'object',
              properties: {
                ...(ranksCauses ? { causes: causesJsonSchema } : {}),
                answer: {
                  type: 'string',
                  description: photosOnly
                    ? 'For a photo of a visible problem: what is visible, which cause fits best and why, what else it could be, when to get care, and last, always, one question that would change the ranking (for raw or widely sore lips or mouth: any medicine started or finished in the last two months, fever, red eyes or skin rash). End with the hidden urgency tag. For a photographed report: its findings in plain everyday words. Never a confirmed diagnosis, never invented findings.'
                    : report
                      ? 'Explain the findings in plain everyday language, including what they can mean and practical questions to ask a doctor. Do not diagnose or invent findings.'
                      : 'For a greeting or general question, a direct plain answer. For symptoms: a brief warm acknowledgment in plain everyday words, then what the symptoms most likely point to and the detail that makes it fit, what the newest answer changes, and one easy question that best separates the remaining causes, or the four-part final answer when the instructions call for it. Put a blank line between the four parts. No checklist, no unexplained medical jargon, no generic tips or escalation offers. End symptom replies with the hidden urgency tag.',
                },
                ...(ranksCauses
                  ? {
                      choices: choicesJsonSchema,
                      urgency: {
                        type: 'string',
                        enum: ['home', 'soon', 'now', 'none'],
                        description:
                          'How soon to get care: home, soon (a doctor within a day or two) or now (hospital today). Required for every reply about symptoms, including the final answer. none only when no symptom is being discussed.',
                      },
                      danger: {
                        type: 'string',
                        enum: ['none', 'emergency', 'selfharm', 'home'],
                        description:
                          'The danger check from the instructions, for what is happening now. none for everything else.',
                      },
                    }
                  : {}),
                ...(report ? { labMarkers: labMarkerJsonSchema } : {}),
                citations: {
                  type: 'array',
                  minItems: 0,
                  items: {
                    type: 'string',
                    ...(evidenceIds.length ? { enum: evidenceIds } : {}),
                  },
                  description: 'Exact IDs of the supplied records supporting the answer.',
                },
              },
              required: photosOnly
                ? ['causes', 'answer', 'choices', 'urgency']
                : attachments.length
                  ? ['answer']
                  : report
                    ? ['answer', 'citations', 'labMarkers']
                    : ['causes', 'answer', 'choices', 'urgency', 'danger', 'citations'],
              additionalProperties: false,
            }
          : undefined;
        if (report)
          prepared[0].content +=
            ' Extract only visible lab measurements into labMarkers. Return [] for medicine strips, prescriptions without lab measurements, or symptom-only chats. Use canonical English parameter names; explain meanings in the requested reply language. Omit names, identifiers and doctor names. Never invent values or ranges. Status uses only a printed lab range or explicit lab flag; otherwise info. Do not diagnose or recommend supplements or dosing.';
        const result = await google.generate({
          module,
          messages: prepared,
          attachments,
          signal,
          preferredModel,
          responseSchema,
          onDelta: module === 'mann' ? onDelta : undefined,
        });
        if (!structured || !result.model.startsWith('gemini-')) return result;
        // Without guideline records there are no citations to check, so plain text is acceptable.
        if (!evidenceIds.length && !report && !/^\s*(?:```|\{)/u.test(result.text)) return result;
        let data;
        try {
          data = JSON.parse(result.text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''));
        } catch {
          const answerMatch =
            attachments.length && result.text.match(/"answer"\s*:\s*"((?:[^"\\]|\\.)*)"/);
          if (answerMatch) {
            data = {
              answer: JSON.parse('"' + answerMatch[1] + '"'),
              citations: [],
              labMarkers: [],
            };
          } else
            // Document explanations may arrive as ordinary text when optional metadata is omitted.
            if (
              attachments.length &&
              result.text.trim() &&
              !/^[{[]/.test(result.text.trim()) &&
              !result.text.trim().startsWith('```')
            )
              data = { answer: result.text, citations: [], labMarkers: [] };
            else
              throw new ApiError(
                502,
                'evidence_conflict',
                'The model returned incomplete evidence metadata. The reply was discarded.',
              );
        }
        if ((attachments.length || !evidenceIds.length) && data && typeof data === 'object') {
          data.citations ??= [];
          data.labMarkers ??= [];
        }
        if (
          !data ||
          typeof data.answer !== 'string' ||
          !data.answer.trim() ||
          !Array.isArray(data.citations)
        ) {
          throw new ApiError(
            502,
            'evidence_conflict',
            'The model returned invalid evidence metadata. The reply was discarded.',
          );
        }
        const urgency = ['home', 'soon', 'now'].includes(data.urgency) ? data.urgency : undefined;
        const danger = ['emergency', 'selfharm', 'home'].includes(data.danger)
          ? data.danger
          : undefined;
        return {
          ...result,
          labMarkers: report ? validateLabMarkers(data.labMarkers) : [],
          text:
            // The urgency field replaces any tag the model also wrote inside the answer.
            (urgency ? data.answer.replace(/\s*\[urgency:[^\]]*\]/giu, '') : data.answer) +
            (urgency ? ' [urgency:' + urgency + ']' : '') +
            (danger ? ' [danger:' + danger + ']' : '') +
            causesAsTag(data.causes) +
            choicesAsTag(data.choices) +
            ' ' +
            [...new Set(data.citations.filter((id) => evidenceIds.includes(id)))]
              .map((id) => '[ref:' + id + ']')
              .join(' '),
        };
      }
      if (provider === 'groq') {
        if (
          env.AYU_DEV_REMOTE_USE_CONFIRMED !== 'true' ||
          chatConfig(module, env).provider !== 'groq'
        )
          throw unavailable();
        return gateway({ module, messages: localMessages(messages), signal });
      }
      if (provider !== 'local' || !model || !Number.isInteger(port) || port < 1024 || port > 65535)
        throw unavailable();
      const deadline = AbortSignal.any([
        signal ?? new AbortController().signal,
        AbortSignal.timeout(60000),
      ]);
      let text = '';
      let finish;
      let done = false;
      try {
        const response = await fetcher(base + 'chat/completions', {
          method: 'POST',
          redirect: 'error',
          signal: deadline,
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({
            model,
            messages: localMessages(messages),
            stream: true,
            temperature: module === 'tann' ? 0.1 : 0.35,
            max_tokens: 220,
            cache_prompt: false,
          }),
        });
        if (response.status === 429)
          throw new ApiError(429, 'model_busy', 'The local model is busy. Try again shortly.');
        if (
          !response.ok ||
          !response.body ||
          !response.headers.get('content-type')?.includes('text/event-stream')
        )
          throw unavailable();
        const decoder = new TextDecoder();
        let pending = '';
        for await (const bytes of response.body) {
          pending += decoder.decode(bytes, { stream: true });
          if (pending.length > 65536) throw unavailable();
          const lines = pending.split('\n');
          pending = lines.pop();
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (data === '[DONE]') {
              done = true;
              continue;
            }
            const choice = JSON.parse(data).choices?.[0];
            if (choice?.finish_reason) finish = choice.finish_reason;
            if (typeof choice?.delta?.content === 'string') {
              text += choice.delta.content;
              if (text.length > 10000) throw unavailable();
              onDelta?.(choice.delta.content);
            }
          }
        }
        if (!done || !text.trim() || !['stop', 'length'].includes(finish)) {
          throw new ApiError(
            502,
            'stream_interrupted',
            'The model stream ended before a complete reply. The partial reply was discarded.',
          );
        }
      } catch (error) {
        if (error instanceof ApiError || signal?.aborted) throw error;
        if (deadline.aborted)
          throw new ApiError(504, 'model_timeout', 'The local model timed out.');
        throw unavailable();
      }
      return {
        text,
        provider: 'local',
        model,
        status: finish === 'length' ? 'truncated' : 'complete',
        usage: null,
      };
    },
  };
}
