// Produces spoken audio with installed local voices when configured. Local voice chat for
// either assistant can use it for Hindi or Odia playback.

/** Reads Hindi or Odia aloud through an explicitly installed local eSpeak NG module. */
import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ApiError } from '../routes/api-error.js';

export const localVoiceIds = Object.freeze({ 'hi-IN': 'hi', 'or-IN': 'or' });

export function localTtsConfigured(env) {
  const file = env.AYU_LOCAL_TTS_MODULE;
  return Boolean(file && isAbsolute(file) && existsSync(file));
}

export function createLocalLanguageTts(env) {
  let engine;
  return async ({ text, locale, rate, signal }) => {
    if (!localTtsConfigured(env))
      throw new ApiError(
        503,
        'local_voice_unavailable',
        'The optional Hindi and Odia speech engine is not installed.',
      );
    if (!Object.hasOwn(localVoiceIds, locale))
      throw new ApiError(
        400,
        'invalid_voice',
        'Choose Hindi or Odia for local synthesis.',
      );
    try {
      signal.throwIfAborted();
      engine ??= import(pathToFileURL(env.AYU_LOCAL_TTS_MODULE).href).then(
        async ({ createEspeak, encodeWav }) => ({
          synth: await createEspeak(),
          encodeWav,
        }),
      );
      const { synth, encodeWav } = await engine;
      await synth.loadVoice(localVoiceIds[locale]);
      signal.throwIfAborted();
      const audio = synth.synthesize(text, { rate });
      return Buffer.from(encodeWav(audio.samples, audio.sampleRate));
    } catch (error) {
      if (signal.aborted) throw error;
      engine = undefined;
      throw new ApiError(
        503,
        'local_voice_unavailable',
        'The local voice could not synthesize this reply.',
      );
    }
  };
}
