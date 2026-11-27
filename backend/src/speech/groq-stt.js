// Uses Groq Whisper to turn a short recording into text for AyuTann or AyuMann. The dictation
// router uses the matching assistant's key when available, with a shared key as a fallback.

/** Sends validated development audio to the configured Groq Whisper model
 * after the free-tier gate is satisfied.
 */

import { ApiError } from '../routes/api-error.js';
import { discover } from '../ai/chat-gateway.js';

export const whisperModels = ['whisper-large-v3', 'whisper-large-v3-turbo'];
export const sttLanguages = ['auto', 'en', 'hi', 'od'];

export function cleanWhisperTranscript(text) {
  const trimmed = text.trim();
  const plain = trimmed
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
  if (
    !plain ||
    /^(?:(?:thank you|thanks) for watching|mbc news)(?:\s+(?:(?:thank you|thanks) for watching|mbc news))*$/u.test(
      plain,
    ) ||
    /^subtitles by\b/u.test(plain)
  )
    return '';
  return trimmed;
}
const keyFor = (env, module) =>
  (module === 'tann'
    ? env.GROQ_API_KEY_TANN
    : module === 'mann'
      ? env.GROQ_API_KEY_MANN
      : undefined
  )?.trim() || env.GROQ_API_KEY?.trim();
export const groqSttConfigured = (env, module) =>
  (env.STT_PROVIDER || 'groq') === 'groq' &&
  whisperModels.includes(env.STT_MODEL || whisperModels[0]) &&
  env.GROQ_FREE_TIER_CONFIRMED === 'true' &&
  Boolean(keyFor(env, module));

export function createGroqStt({ env = process.env, fetcher = fetch } = {}) {
  const model = env.STT_MODEL || whisperModels[0];
  const catalogs = new Map();
  return async ({ audio, language = 'auto', module, signal }) => {
    const key = keyFor(env, module);
    if (!groqSttConfigured(env, module)) {
      throw new ApiError(
        503,
        'stt_unavailable',
        'Confirm the Groq Free plan with billing disabled and configure a supported Whisper model.',
      );
    }
    let catalog = catalogs.get(module);
    if (!catalog || catalog.expires <= Date.now()) {
      const models = await discover('groq', {
        env: { GROQ_API_KEY: key },
        fetcher,
        signal,
      });
      catalog = { models, expires: Date.now() + 300000 };
      catalogs.set(module, catalog);
    }
    if (!catalog.models.includes(model)) {
      throw new ApiError(
        503,
        'stt_unavailable',
        'This Whisper model is unavailable for the configured Groq account.',
      );
    }
    const form = new FormData();
    form.set('file', new Blob([audio], { type: 'audio/wav' }), 'speech-test.wav');
    form.set('model', model);
    form.set('response_format', 'verbose_json');
    form.set('temperature', '0');
    // Whisper has no Odia language hint. Its fallback uses automatic detection.
    if (['en', 'hi'].includes(language)) form.set('language', language);
    let response;
    try {
      response = await fetcher('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        redirect: 'error',
        body: form,
        signal: AbortSignal.any([
          AbortSignal.timeout(15000),
          ...(signal ? [signal] : []),
        ]),
        headers: { Authorization: 'Bearer ' + key },
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        if (response.status === 429) {
          throw new ApiError(
            429,
            'provider_quota',
            'Groq speech quota is exhausted. Try again later.',
          );
        }
        throw new ApiError(502, 'stt_unavailable', 'Groq transcription is unavailable.');
      }
      const result = await response.json();
      if (typeof result?.text !== 'string' || result.text.length > 8000)
        throw new Error();
      return {
        text: cleanWhisperTranscript(result.text),
        language:
          typeof result.language === 'string' ? result.language.slice(0, 40) : null,
        provider: 'groq',
        model,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (['TimeoutError', 'AbortError'].includes(error.name)) {
        throw new ApiError(
          504,
          'stt_timeout',
          'Transcription timed out or was cancelled.',
        );
      }
      throw new ApiError(502, 'stt_unavailable', 'Groq transcription is unavailable.');
    }
  };
}
