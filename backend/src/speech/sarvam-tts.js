// Reads a short, complete portion of either assistant's validated reply using Sarvam.
// The full reply stays on screen; audio and credentials are never stored or logged.
import { ApiError } from '../routes/api-error.js';
import { hasBlockedReplyContent } from '../conversations/reply-validation.js';
import { sarvamSelected, sarvamLanguage, sarvamLanguages } from './voice-provider.js';

export function trimSpokenText(input, limit = 600) {
  const text = String(input || '').replace(/\[ref:[^\]]*\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '').replace(/[*#_`>]/g, '')
    .replace(/\s+/g, ' ').trim();
  if (text.length <= limit) return text;
  const prefix = text.slice(0, limit);
  const endings = [...prefix.matchAll(/[.!?।॥](?=\s|$)/gu)];
  if (endings.length) return prefix.slice(0, endings.at(-1).index + 1).trim();
  const boundary = prefix.lastIndexOf(' ');
  return prefix.slice(0, boundary > 0 ? boundary : limit - 1).trimEnd() + '…';
}

export function createSarvamTts({ env = process.env, fetcher = fetch } = {}) {
  return async ({ text, locale = 'en-IN', voice = 'masculine', module = 'tann', signal }) => {
    if (!sarvamSelected(env)) throw new ApiError(503, 'tts_unavailable', 'Sarvam playback is unavailable. Use browser playback.');
    if (typeof text !== 'string' || !text.trim() || text.length > 12000 || hasBlockedReplyContent(text))
      throw new ApiError(400, 'invalid_phrase', 'Use a safe reply without dosing instructions or links.');
    const spoken = trimSpokenText(text);
    if (!spoken) throw new ApiError(400, 'invalid_phrase', 'Enter readable speech text.');
    const language = sarvamLanguage(locale);
    if (!sarvamLanguages.includes(language) || language === 'unknown')
      throw new ApiError(400, 'invalid_phrase', 'Select a supported playback language.');
    const model = env.SARVAM_TTS_MODEL || 'bulbul:v4-flash';
    const female = ['feminine', 'female'].includes(voice);
    if (!['tann', 'mann'].includes(module)) throw new ApiError(400, 'invalid_phrase', 'Select a supported assistant.');
    const speakerFor = (version) => version === 'bulbul:v3'
      ? (female ? (module === 'tann' ? 'ritu' : 'simran') : (module === 'tann' ? 'aditya' : 'shubh'))
      : module === 'mann'
        ? (female ? 'simran_enhi_companion' : 'shubh_enhi_companion')
        : language === 'hi-IN'
          ? (female ? 'ritu_hi_medical' : 'aditya_hi_conversational')
          : (female ? 'ritu_en_medical' : 'shubh_en_narration_gentle');
    const deadline = AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]);
    try {
      for (const version of model === 'bulbul:v4-flash' ? [model, 'bulbul:v3'] : [model]) {
        const response = await fetcher('https://api.sarvam.ai/text-to-speech', {
          method: 'POST', redirect: 'error', signal: deadline,
          headers: { 'api-subscription-key': env.SARVAM_API_KEY.trim(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: spoken, language_code: language, model: version,
            speaker: speakerFor(version), speech_sample_rate: 24000, pace: module === 'tann' ? 0.94 : 1.02,
            pitch: module === 'tann' ? -0.02 : 0.02 }),
        });
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          // Only incompatibility permits a legacy-model retry, never quota/auth failures.
          if (version === 'bulbul:v4-flash' && [400, 404, 422].includes(response.status) &&
              /model|speaker/i.test(String(error.error?.message || error.message || ''))) continue;
          throw new ApiError(response.status === 429 ? 429 : 503, 'tts_unavailable', 'Sarvam playback is unavailable. Use browser playback.');
        }
        const result = await response.json();
        if (!Array.isArray(result.audios) || !result.audios.length ||
            result.audios.some((audio) => typeof audio !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(audio)) ||
            result.audios.join('').length > 8000000)
          throw new ApiError(502, 'tts_unavailable', 'Sarvam returned invalid audio.');
        const audio = Buffer.from(result.audios.join(''), 'base64');
        if (audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE')
          throw new ApiError(502, 'tts_unavailable', 'Sarvam returned unsupported audio.');
        return audio;
      }
      throw new ApiError(503, 'tts_unavailable', 'Sarvam voice model is unavailable.');
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'tts_unavailable', 'Sarvam playback could not connect.');
    }
  };
}
