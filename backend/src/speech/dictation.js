// Checks short microphone recordings and chooses a transcription provider for AyuTann or
// AyuMann. Local and preview chat routes use it to turn an uploaded recording into an editable
// draft.

/** Routes short, validated dictation clips between configured speech providers. */
import { ApiError } from '../routes/api-error.js';
import { createGroqStt, groqSttConfigured, sttLanguages } from './groq-stt.js';
import { createGeminiStt, geminiSttConfigured } from './gemini-stt.js';
import { createSarvamStt } from './sarvam-stt.js';
import { voiceProvider, sarvamLanguage, sarvamLanguages } from './voice-provider.js';
import { inspectRecordedAudio } from './recorded-audio.js';
import { maxAudioBytes } from './wav.js';

export function createDictation({
  env,
  groq = createGroqStt({ env }),
  gemini = createGeminiStt({ env }),
  sarvam = createSarvamStt({ env }),
}) {
  const available = (module) => voiceProvider(env, module) !== 'browser';
  return {
    available,
    provider: (module) => voiceProvider(env, module),
    async transcribe(input) {
      const selected = env.VOICE_PROVIDER || 'auto';
      const primary = voiceProvider(env, input.module);
      if (primary === 'browser')
        throw new ApiError(
          503,
          'stt_unavailable',
          'Cloud dictation is unavailable. Use browser dictation.',
        );
      if (primary === 'sarvam') {
        try {
          return await sarvam(input);
        } catch (error) {
          input.signal?.throwIfAborted();
          if (input.mimeType && input.mimeType.split(';')[0] !== 'audio/wav') throw error;
          if (![429, 502, 503, 504].includes(error.status)) throw error;
          if (!groqSttConfigured(env, input.module) && !geminiSttConfigured(env, input.module))
            throw error;
        }
      }
      const groqReady = groqSttConfigured(env, input.module);
      const geminiReady = geminiSttConfigured(env, input.module);
      if (!groqReady && !geminiReady)
        throw new ApiError(503, 'stt_unavailable', 'Cloud dictation is unavailable.');
      const preferGemini =
        geminiReady &&
        (selected === 'gemini' ||
          (selected !== 'groq' &&
            (['od', 'od-IN', 'or-IN'].includes(input.language) || !groqReady)));
      try {
        return await (preferGemini ? gemini : groq)(input);
      } catch (error) {
        input.signal?.throwIfAborted();
        if (
          preferGemini &&
          groqReady &&
          input.language === 'od' &&
          [429, 502, 503, 504].includes(error.status)
        )
          return groq(input);
        if (!preferGemini && geminiReady && [429, 503].includes(error.status)) return gemini(input);
        throw error;
      }
    },
  };
}

// Validate the recording before sending audio to a speech provider.
export async function transcribeRequest(
  request,
  url,
  stt,
  signal,
  { rejectSilence = false, requireModule = false, provider } = {},
) {
  const mimeType = request.headers['content-type'] || '';
  const compressed = ['audio/webm', 'audio/mp4', 'audio/ogg'].includes(
    mimeType.split(';')[0].trim(),
  );
  const language = url.searchParams.get('language') ?? 'auto';
  const module = url.searchParams.get('module') ?? undefined;
  if (
    (mimeType.split(';')[0].trim() !== 'audio/wav' && !compressed) ||
    !(sttLanguages.includes(language) || sarvamLanguages.includes(sarvamLanguage(language))) ||
    ((requireModule || module !== undefined) && !['tann', 'mann'].includes(module))
  ) {
    throw new ApiError(
      400,
      'invalid_audio',
      'Send audio/wav with language auto, en, hi or od and a valid assistant.',
    );
  }
  if (compressed && provider !== 'sarvam')
    throw new ApiError(400, 'invalid_audio', 'This provider requires a PCM WAV recording.');
  const { audio, durationSeconds } = await inspectRecordedAudio(
    await readSpeechBody(request, maxAudioBytes),
    mimeType,
  );
  if (rejectSilence && !compressed) {
    let voicedSamples = 0;
    for (let offset = 44; offset < audio.length; offset += 2)
      if (Math.abs(audio.readInt16LE(offset)) > 256) voicedSamples++;
    if (voicedSamples < (audio.length - 44) / 400)
      throw new ApiError(
        400,
        'no_audio_signal',
        'No clear audio was captured. Try a new recording.',
      );
  }
  signal?.throwIfAborted();
  const started = performance.now();
  const result = await stt({ audio, language, module, mimeType, signal });
  return {
    ...result,
    durationSeconds,
    latencyMs: Math.round(performance.now() - started),
  };
}

export async function readSpeechBody(request, limit) {
  const tooLarge = () => new ApiError(413, 'body_limit', 'The speech request is too large.');
  if (Number(request.headers['content-length']) > limit) throw tooLarge();
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}
