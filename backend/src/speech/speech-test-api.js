import { createSarvamTts } from './sarvam-tts.js';
import { sarvamSelected, voiceProvider } from './voice-provider.js';
// Handles local speech testing and development voice requests for both assistants. It checks
// access and request limits before passing recordings or test phrases to speech adapters.

/** Routes bounded audio and playback requests to speech adapters in development.
 * Checks authorization and request limits before calling a provider.
 */

import { createHash, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { ApiError } from '../routes/api-error.js';
import { createGroqStt, groqSttConfigured, whisperModels } from './groq-stt.js';
import { createEdgeTts, edgeVoices } from './edge-tts.js';
import { readSpeechBody, transcribeRequest } from './dictation.js';
import { createLocalLanguageTts } from './local-language-tts.js';

const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
const digest = (value) => createHash('sha256').update(value).digest();

export function createSpeechApi({
  enabled = false,
  env = process.env,
  authorize,
  basePath = '/api/dev/speech',
  rejectSilence = false,
  stt = createGroqStt({ env }),
  tts = createEdgeTts({ env }),
  sarvamTts = createSarvamTts({ env }),
  localTts = createLocalLanguageTts(env),
  now = Date.now,
} = {}) {
  const token = env.SPEECH_TEST_TOKEN;
  const active =
    enabled &&
    env.NODE_ENV !== 'production' &&
    env.SPEECH_TEST_MODE === 'true' &&
    (authorize || (typeof token === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(token)));
  const credential = active && !authorize ? digest(token) : null;
  let minute;
  let day;
  let recent = 0;
  let daily = 0;
  let busy = false;

  return async function speech(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    let acquired = false;
    const abort = new AbortController();
    const onClose = () => abort.abort();
    response.once('close', onClose);
    try {
      const remote = request.socket.remoteAddress;
      if (!active || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote)) {
        throw new ApiError(404, 'speech_disabled', 'Local speech testing is disabled.');
      }
      const host = new URL('http://' + request.headers.host);
      const origin = request.headers.origin;
      if (
        !loopback.has(host.hostname) ||
        (origin && origin !== host.origin) ||
        request.headers['sec-fetch-site'] === 'cross-site'
      ) {
        throw new ApiError(403, 'local_only', 'Use the local development frontend.');
      }
      const header = request.headers.authorization;
      if (
        authorize
          ? !authorize(request)
          : !header?.startsWith('Bearer ') ||
            !timingSafeEqual(digest(header.slice(7)), credential)
      ) {
        throw new ApiError(401, 'speech_auth', 'Enter the local speech test token.');
      }
      const url = new URL(request.url, host);
      const path = url.pathname;
      if (path === basePath + '/status' && request.method === 'GET') {
        const model = env.STT_MODEL || whisperModels[0];
        const configured = [undefined, 'tann', 'mann'].some((module) =>
          groqSttConfigured(env, module),
        );
        response.end(
          JSON.stringify({
            stt: { configured, model },
            edge: {
              configured:
                env.TTS_PROVIDER === 'edge' &&
                env.EDGE_TTS_PERMISSION_CONFIRMED === 'true',
            },
          }),
        );
        return;
      }
      if (
        request.method !== 'POST' ||
        ![basePath + '/transcribe', basePath + '/synthesize'].includes(path)
      ) {
        throw new ApiError(404, 'not_found', 'Speech endpoint not found.');
      }
      if (
        request.headers['x-ayu-synthetic'] !== 'true' &&
        !(
          authorize &&
          (path.endsWith('/transcribe') || (sarvamSelected(env) && path.endsWith('/synthesize'))) &&
          request.headers['x-ayu-speech-consent'] === '1'
        )
      ) {
        throw new ApiError(
          400,
          'synthetic_required',
          'Confirm this contains only synthetic test material.',
        );
      }
      const stamp = now();
      const currentDay = Math.floor(stamp / 86400000);
      const currentMinute = Math.floor(stamp / 60000);
      if (currentDay !== day) {
        day = currentDay;
        daily = 0;
      }
      if (currentMinute !== minute) {
        minute = currentMinute;
        recent = 0;
      }
      if (busy || recent >= 6 || daily >= 30) {
        throw new ApiError(
          429,
          'speech_limit',
          'The local speech test limit was reached. Try again later.',
        );
      }
      busy = acquired = true;
      recent++;
      daily++;
      const type = request.headers['content-type']?.split(';')[0].trim();
      if (path.endsWith('/transcribe')) {
        response.end(
          JSON.stringify(
            await transcribeRequest(request, url, stt, abort.signal, { rejectSilence, provider: voiceProvider(env, url.searchParams.get('module')) }),
          ),
        );
        return;
      }
      if (type !== 'application/json')
        throw new ApiError(415, 'content_type', 'Send application/json.');
      let data;
      const body = await readSpeechBody(request, 4096);
      try {
        data = JSON.parse(body.toString('utf8'));
      } catch {
        /* handled by validation */
      }
      const text = typeof data?.text === 'string' && data.text.trim();
      if (authorize && data?.engine === 'local') {
        const rate = data.rate ?? 165;
        if (
          !text ||
          text.length > 600 ||
          !Number.isInteger(rate) ||
          rate < 120 ||
          rate > 220
        ) {
          throw new ApiError(
            400,
            'invalid_phrase',
            'Enter up to 600 characters and choose a speed between 120 and 220 words per minute.',
          );
        }
        const audio = await localTts({
          text,
          rate,
          locale: data.locale,
          signal: abort.signal,
        });
        response.setHeader('Content-Type', 'audio/wav');
        response.end(audio);
        return;
      }
      if (sarvamSelected(env)) {
        const audio = await sarvamTts({ text, locale: data.locale, languageCode: data.languageCode,
          voice: data.voice, module: data.module || 'tann', signal: abort.signal });
        response.setHeader('Content-Type', 'audio/mpeg');
        response.end(audio);
        return;
      }
      const voices = Object.hasOwn(edgeVoices, data?.locale) && edgeVoices[data.locale];
      const voice = voices && Object.hasOwn(voices, data?.voice) && voices[data.voice];
      if (!text || text.length > 1000 || !voice)
        throw new ApiError(
          400,
          'invalid_phrase',
          'Enter up to 1000 characters and select a supported voice.',
        );
      const started = performance.now();
      const audio = await tts({ text, voice, signal: abort.signal });
      response.setHeader('Content-Type', 'audio/mpeg');
      response.setHeader('X-Speech-Latency-Ms', Math.round(performance.now() - started));
      response.setHeader('X-Speech-Voice', voice);
      response.end(audio);
    } catch (error) {
      if (response.destroyed) return;
      const failure =
        error instanceof ApiError
          ? error
          : new ApiError(503, 'speech_unavailable', 'Speech testing is unavailable.');
      if (failure.status === 413) response.setHeader('Connection', 'close');
      response.writeHead(failure.status, {
        'Content-Type': 'application/json; charset=utf-8',
      });
      response.end(
        JSON.stringify({ error: { code: failure.code, message: failure.message } }),
      );
    } finally {
      response.removeListener('close', onClose);
      if (acquired) busy = false;
    }
  };
}
