// Transcribes bounded WAV recordings for AyuTann and AyuMann using Sarvam's REST API.
// Audio stays in memory and is sent only after the speech route has checked consent.

import {
  indicativeSpeechCode,
  canonicalLanguage,
  regionalReplyScripts,
} from '../conversations/regional-languages.js';
import { ApiError } from '../routes/api-error.js';
import { inspectRecordedAudio } from './recorded-audio.js';
import { splitWav } from './wav.js';
import { cleanWhisperTranscript } from './groq-stt.js';
import { sarvamSelected, sarvamLanguage, sarvamLanguages } from './voice-provider.js';

// Sarvam's REST endpoint accepts at most 30 seconds, so longer recordings go in parts.
const partSeconds = 28;

export function createSarvamStt({ env = process.env, fetcher = fetch } = {}) {
  return async ({ audio, language = 'auto', mimeType = 'audio/wav', signal }) => {
    if (!sarvamSelected(env))
      throw new ApiError(503, 'stt_unavailable', 'Sarvam dictation is not configured.');
    const languageCode = sarvamLanguage(language);
    if (!sarvamLanguages.includes(languageCode))
      throw new ApiError(400, 'invalid_audio', 'Unsupported speech language.');
    const model = env.SARVAM_STT_MODEL || 'saaras:v4';
    const recording = await inspectRecordedAudio(audio, mimeType);
    const stopParts = new AbortController();
    const transcribePart = async (part) => {
      const form = new FormData();
      form.set('file', new Blob([part], { type: recording.mimeType }), recording.filename);
      form.set('model', model);
      form.set('mode', 'transcribe');
      form.set('language_code', languageCode);
      const response = await fetcher('https://api.sarvam.ai/speech-to-text', {
        method: 'POST',
        redirect: 'error',
        body: form,
        headers: { 'api-subscription-key': env.SARVAM_API_KEY.trim() },
        signal: AbortSignal.any([
          AbortSignal.timeout(15000),
          stopParts.signal,
          ...(signal ? [signal] : []),
        ]),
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
      return { text: cleanWhisperTranscript(result.transcript), code: result.language_code };
    };
    try {
      const parts = await Promise.all(
        (recording.filename === 'recording.wav'
          ? splitWav(recording.audio, partSeconds)
          : [recording.audio]
        ).map(transcribePart),
      );
      let transcript = parts
        .map((part) => part.text)
        .filter(Boolean)
        .join(' ');
      // The part with the most words decides the language of the whole recording.
      const result = {
        language_code: parts.reduce((a, b) => (b.text.length > a.text.length ? b : a)).code,
      };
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
      stopParts.abort();
      signal?.throwIfAborted();
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'stt_unavailable', 'Sarvam dictation could not connect.');
    }
  };
}
