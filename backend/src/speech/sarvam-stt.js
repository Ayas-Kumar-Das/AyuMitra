// Transcribes bounded WAV recordings for AyuTann and AyuMann using Sarvam's REST API.
// Audio stays in memory and is sent only after the speech route has checked consent.

import {
  indicativeSpeechCode,
  canonicalLanguage,
  regionalReplyScripts,
} from '../conversations/regional-languages.js';
import { ApiError } from '../routes/api-error.js';
import { inspectRecordedAudio } from './recorded-audio.js';
import { cleanWhisperTranscript } from './groq-stt.js';
import { sarvamSelected, sarvamLanguage, sarvamLanguages } from './voice-provider.js';

export function createSarvamStt({ env = process.env, fetcher = fetch } = {}) {
  return async ({ audio, language = 'auto', mimeType = 'audio/wav', signal }) => {
    if (!sarvamSelected(env))
      throw new ApiError(503, 'stt_unavailable', 'Sarvam dictation is not configured.');
    const languageCode = sarvamLanguage(language);
    if (!sarvamLanguages.includes(languageCode))
      throw new ApiError(400, 'invalid_audio', 'Unsupported speech language.');
    const model = env.SARVAM_STT_MODEL || 'saaras:v4';
    const form = new FormData();
    const recording = await inspectRecordedAudio(audio, mimeType);
    form.set('file', new Blob([recording.audio], { type: recording.mimeType }), recording.filename);
    form.set('model', model);
    form.set('mode', 'transcribe');
    form.set('language_code', languageCode);
    try {
      const response = await fetcher('https://api.sarvam.ai/speech-to-text', {
        method: 'POST',
        redirect: 'error',
        body: form,
        headers: { 'api-subscription-key': env.SARVAM_API_KEY.trim() },
        signal: AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]),
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new ApiError(
          [401, 403, 429].includes(response.status) ? response.status : 503,
          'stt_unavailable',
          'Sarvam dictation is unavailable. Try again or choose another provider.',
        );
      }
      const result = await response.json();
      if (typeof result.transcript !== 'string' || result.transcript.length > 8000)
        throw new ApiError(502, 'stt_unavailable', 'Sarvam returned an invalid transcript.');
      let transcript = cleanWhisperTranscript(result.transcript);
      const reported =
        sarvamLanguages.includes(result.language_code) && result.language_code !== 'unknown'
          ? result.language_code
          : null;
      const detected =
        !reported || reported === 'en-IN'
          ? (indicativeSpeechCode(transcript) ?? reported)
          : reported;
      const script = regionalReplyScripts[canonicalLanguage(detected)];
      // Normalize Romanized speech before the draft and model receive it.
      if (
        detected &&
        detected !== 'en-IN' &&
        script &&
        !script.test(transcript) &&
        /\p{Script=Latin}/u.test(transcript)
      ) {
        try {
          const conversion = await fetcher('https://api.sarvam.ai/transliterate', {
            method: 'POST',
            redirect: 'error',
            headers: {
              'api-subscription-key': env.SARVAM_API_KEY.trim(),
              'Content-Type': 'application/json',
            },
            signal: AbortSignal.any([AbortSignal.timeout(2500), ...(signal ? [signal] : [])]),
            body: JSON.stringify({
              input: transcript,
              source_language_code: 'en-IN',
              target_language_code: detected,
              spoken_form: false,
            }),
          });
          if (conversion.ok) {
            const converted = await conversion.json();
            if (
              typeof converted.transliterated_text === 'string' &&
              converted.transliterated_text.length <= 8000 &&
              script.test(converted.transliterated_text)
            )
              transcript = converted.transliterated_text.trim();
          } else await conversion.body?.cancel().catch(() => {});
        } catch {
          signal?.throwIfAborted();
          // Preserve the original transcript if the optional conversion is unavailable.
        }
      }
      return {
        text: transcript,
        transcript,
        language: detected,
        languageCode: detected,
        provider: 'sarvam',
        model,
      };
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'stt_unavailable', 'Sarvam dictation could not connect.');
    }
  };
}
