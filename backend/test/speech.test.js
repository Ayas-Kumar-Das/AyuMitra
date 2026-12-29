import { createServer, request } from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createSpeechApi } from '../src/speech/speech-test-api.js';
import { cleanWhisperTranscript, createGroqStt } from '../src/speech/groq-stt.js';
import { createEdgeTts } from '../src/speech/edge-tts.js';
import { inspectWav, splitWav } from '../src/speech/wav.js';
import { createGeminiStt } from '../src/speech/gemini-stt.js';
import { createDictation } from '../src/speech/dictation.js';
import { createPreviewApi } from '../src/preview/preview-api.js';
import { ApiError } from '../src/routes/api-error.js';

function wav(seconds = 1) {
  const data = Buffer.alloc(44 + 32000 * seconds);
  data.write('RIFF', 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(16000, 24);
  data.writeUInt32LE(32000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(data.length - 44, 40);
  return data;
}

test('long recordings split at the quietest moment without losing a sample', () => {
  const audio = wav(60);
  for (let at = 44; at < audio.length; at += 2) audio.writeInt16LE(at % 4 ? 4000 : -4000, at);
  // Pauses at 20-21 s and 45-46 s.
  for (const pause of [20, 45]) audio.fill(0, 44 + pause * 32000, 44 + (pause + 1) * 32000);
  const parts = splitWav(audio, 28);
  const seconds = parts.map((part) => inspectWav(part).durationSeconds);
  assert.equal(parts.length, 3);
  assert.ok(seconds[0] > 20 && seconds[0] < 21, String(seconds));
  assert.ok(seconds[0] + seconds[1] > 45 && seconds[0] + seconds[1] < 46, String(seconds));
  assert.deepEqual(Buffer.concat(parts.map((part) => part.subarray(44))), audio.subarray(44));
  assert.deepEqual(splitWav(wav(28), 28), [wav(28)]);
  // Just over the limit must not leave a last part too short to transcribe.
  assert.ok(splitWav(wav(29), 28).every((part) => inspectWav(part).durationSeconds >= 1));
});

test('WAV validation measures sample duration and strips metadata', () => {
  const sample = wav();
  const metadata = Buffer.from('JUNK\x04\x00\x00\x00test', 'latin1');
  const augmented = Buffer.concat([sample, metadata]);
  augmented.writeUInt32LE(augmented.length - 8, 4);
  const { audio, durationSeconds } = inspectWav(augmented);
  assert.equal(durationSeconds, 1);
  assert.deepEqual(audio, sample);
  assert.throws(() => inspectWav(wav(61)), { code: 'invalid_audio' });
  assert.throws(() => inspectWav(wav(0.125)), { code: 'invalid_audio' });
  assert.throws(() => inspectWav(Buffer.from('RIFFsomething')), {
    code: 'invalid_audio',
  });
});

test('Edge phrase boundary accepts 1000 characters and rejects 1001 without external calls', async (t) => {
  const token = 'synthetic_fixture_token_1234567890';
  let received;
  const speech = createSpeechApi({
    enabled: true,
    env: { SPEECH_TEST_MODE: 'true', SPEECH_TEST_TOKEN: token },
    tts: async ({ text }) => {
      received = text;
      return Buffer.from('fixture');
    },
  });
  const server = createServer((req, res) => speech(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const send = (text) =>
    fetch('http://127.0.0.1:' + server.address().port + '/api/dev/speech/synthesize', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'X-Ayu-Synthetic': 'true',
      },
      body: JSON.stringify({ text, locale: 'en-IN', voice: 'feminine' }),
    });
  assert.equal((await send('a'.repeat(1000))).status, 200);
  assert.equal(received.length, 1000);
  assert.equal((await send('a'.repeat(1001))).status, 400);
  assert.equal(received.length, 1000);
});

test('HTTP speech testing is local, opt-in, authenticated, bounded and stateless', async (t) => {
  const token = 'synthetic_fixture_token_1234567890';
  let calls = 0;
  let now = 0;
  const env = { SPEECH_TEST_MODE: 'true', SPEECH_TEST_TOKEN: token };
  const speech = createSpeechApi({
    enabled: true,
    env,
    now: () => now,
    stt: async ({ language }) => {
      calls++;
      return { text: 'Fixture transcript', language, model: 'whisper-large-v3-turbo' };
    },
    tts: async ({ voice }) => Buffer.from(voice),
  });
  const disabled = createSpeechApi({ env });
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    return req.url.includes('off=1') ? disabled(req, res) : speech(req, res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const log = t.mock.method(console, 'log');
  const endpoint = (path, options) => fetch(base + '/api/dev/speech/' + path, options);
  const auth = { Authorization: 'Bearer ' + token };
  const audioHeaders = {
    ...auth,
    'Content-Type': 'audio/wav',
    'X-Ayu-Synthetic': 'true',
  };
  assert.equal((await endpoint('status?off=1', { headers: auth })).status, 404);
  assert.equal((await endpoint('status')).status, 401);
  assert.equal(
    (await endpoint('status', { headers: { ...auth, Origin: 'https://example.test' } })).status,
    403,
  );
  assert.equal(
    (await endpoint('status', { headers: auth })).headers.get('cache-control'),
    'no-store',
  );
  assert.equal(
    (
      await endpoint('transcribe', {
        method: 'POST',
        headers: { ...audioHeaders, 'X-Ayu-Synthetic': 'false' },
        body: wav(),
      })
    ).status,
    400,
  );
  const oversized = await new Promise((resolve, reject) => {
    const upload = request(
      base + '/api/dev/speech/transcribe',
      { method: 'POST', headers: { ...audioHeaders, 'Content-Length': '3000001' } },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    upload.on('error', reject);
    upload.end();
  });
  assert.equal(oversized, 413);
  assert.equal(
    (
      await endpoint('transcribe', {
        method: 'POST',
        headers: audioHeaders,
        body: wav(61),
      })
    ).status,
    400,
  );
  const result = await endpoint('transcribe?language=hi', {
    method: 'POST',
    headers: audioHeaders,
    body: wav(),
  });
  assert.equal(result.status, 200);
  assert.deepEqual(
    await result.json().then(({ text, language, durationSeconds }) => ({
      text,
      language,
      durationSeconds,
    })),
    { text: 'Fixture transcript', language: 'hi', durationSeconds: 1 },
  );
  assert.equal(calls, 1);
  for (const [voice, suffix] of [
    ['feminine', 'Swara'],
    ['masculine', 'Madhur'],
  ]) {
    const audio = await endpoint('synthesize', {
      method: 'POST',
      headers: { ...audioHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Synthetic kite', locale: 'hi-IN', voice }),
    });
    assert.equal(audio.status, 200);
    assert.equal(audio.headers.get('x-speech-voice'), 'hi-IN-' + suffix + 'Neural');
    assert.equal(audio.headers.get('content-type'), 'audio/mpeg');
  }
  const upload = () =>
    endpoint('transcribe', { method: 'POST', headers: audioHeaders, body: wav() });
  assert.equal((await upload()).status, 200);
  assert.equal((await upload()).status, 429);
  now += 60_000;
  assert.equal((await upload()).status, 200);
  assert.equal(log.mock.callCount(), 0);
});

test('Groq forwards only supported models and hints, maps quota, and blocks unconfirmed calls', async () => {
  const env = {
    GROQ_API_KEY: 'fixture',
    STT_MODEL: 'whisper-large-v3',
    GROQ_FREE_TIER_CONFIRMED: 'true',
  };
  let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    if (url.endsWith('/models')) return Response.json({ data: [{ id: env.STT_MODEL }] });
    assert.equal(options.body.get('model'), env.STT_MODEL);
    assert.equal(options.body.get('file').name, 'speech-test.wav');
    if (calls === 2) {
      assert.equal(options.body.get('language'), null);
      return Response.json({ text: 'Fixture only', language: 'en' });
    }
    assert.equal(options.body.get('language'), 'hi');
    return new Response('', { status: 429 });
  };
  const controller = new AbortController();
  const input = { audio: wav(), signal: controller.signal };
  await assert.rejects(
    createGroqStt({ env: { ...env, GROQ_FREE_TIER_CONFIRMED: 'false' }, fetcher })({
      ...input,
      language: 'en',
    }),
    { code: 'stt_unavailable' },
  );
  assert.equal(calls, 0);
  const stt = createGroqStt({ env, fetcher });
  assert.equal((await stt({ ...input, language: 'auto' })).model, env.STT_MODEL);
  await assert.rejects(stt({ ...input, language: 'hi' }), {
    status: 429,
    code: 'provider_quota',
  });
});

test('Groq model discovery and transcription both use the selected module key', async () => {
  const env = {
    GROQ_FREE_TIER_CONFIRMED: 'true',
    GROQ_API_KEY_TANN: 'tann-fixture',
    GROQ_API_KEY_MANN: 'mann-fixture',
    GROQ_API_KEY: 'shared-fixture',
  };
  const seen = [];
  const fetcher = async (url, { headers, body }) => {
    seen.push(headers.Authorization);
    if (url.endsWith('/models')) return Response.json({ data: [{ id: 'whisper-large-v3' }] });
    assert.equal(body.get('language'), null); // Odia degrades to Whisper auto detection.
    return Response.json({ text: 'Fixture transcript' });
  };
  for (const settings of [env, { ...env, GROQ_API_KEY_MANN: '' }]) {
    const stt = createGroqStt({ env: settings, fetcher });
    for (const module of ['tann', 'mann']) await stt({ module, language: 'od', audio: wav() });
  }
  assert.deepEqual(
    seen,
    ['tann', 'tann', 'mann', 'mann', 'tann', 'tann', 'shared', 'shared'].map(
      (value) => 'Bearer ' + value + '-fixture',
    ),
  );
});

test('Gemini accepts bounded WAV only, with the module key and inline audio', async () => {
  const audio = wav();
  const env = {
    GEMINI_FREE_TIER_CONFIRMED: 'true',
    GEMINI_API_KEY_TANN: 'tann-fixture',
    GEMINI_API_KEY_MANN: 'mann-fixture',
  };
  const seen = [];
  const fetcher = async (url, options) => {
    assert.match(url, /gemini-3\.5-flash-lite:generateContent$/);
    seen.push(options.headers['x-goog-api-key']);
    const body = JSON.parse(options.body);
    assert.match(body.systemInstruction.parts[0].text, /exact language and script/);
    assert.deepEqual(body.contents[0].parts[0].inlineData, {
      mimeType: 'audio/wav',
      data: audio.toString('base64'),
    });
    return Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'ନମସ୍କାର' }] } }],
    });
  };
  const stt = createGeminiStt({ env, fetcher });
  await assert.rejects(stt({ audio: wav(61), module: 'mann' }), {
    code: 'invalid_audio',
  });
  await assert.rejects(
    createGeminiStt({ env: { ...env, GEMINI_FREE_TIER_CONFIRMED: 'false' }, fetcher })({
      audio,
      module: 'tann',
    }),
    { code: 'stt_unavailable' },
  );
  for (const module of ['tann', 'mann'])
    assert.equal((await stt({ audio, module })).text, 'ନମସ୍କାର');
  assert.deepEqual(seen, ['tann-fixture', 'mann-fixture']);
});

test('dictation prefers Gemini for Odia and Groq otherwise, with gated fallback', async () => {
  const env = {
    GEMINI_FREE_TIER_CONFIRMED: 'true',
    GROQ_FREE_TIER_CONFIRMED: 'true',
    GEMINI_API_KEY_TANN: 'gemini-fixture',
    GROQ_API_KEY_TANN: 'groq-fixture',
  };
  const calls = [];
  let unavailable;
  const adapter =
    (provider) =>
    async ({ module, language }) => {
      calls.push([provider, module, language]);
      if (unavailable === provider) throw new ApiError(429, 'provider_quota', 'Fixture quota');
      return { provider, text: 'Fixture transcript' };
    };
  const adapters = { groq: adapter('groq'), gemini: adapter('gemini') };
  const { transcribe } = createDictation({ env, ...adapters });
  const input = { module: 'tann', audio: wav() };
  for (const [language, provider] of [
    ['od', 'gemini'],
    ['en', 'groq'],
    ['hi', 'groq'],
    ['auto', 'groq'],
  ]) {
    calls.length = 0;
    assert.equal((await transcribe({ ...input, language })).provider, provider);
    assert.deepEqual(calls, [[provider, 'tann', language]]);
  }
  unavailable = 'groq';
  assert.equal((await transcribe({ ...input, language: 'en' })).provider, 'gemini');
  unavailable = 'gemini';
  assert.equal((await transcribe({ ...input, language: 'od' })).provider, 'groq');
  unavailable = undefined;
  assert.equal(
    (
      await createDictation({
        env: { ...env, GROQ_API_KEY_TANN: '' },
        ...adapters,
      }).transcribe({ ...input, language: 'auto' })
    ).provider,
    'gemini',
  );
  await assert.rejects(transcribe({ ...input, module: 'mann', language: 'auto' }), {
    code: 'stt_unavailable',
  });
});

test('preview dictation reports per-assistant readiness and validates bounded WAV uploads', async (t) => {
  const env = {
    AYU_PREVIEW_DEMO: 'true',
    AYU_PREVIEW_SESSION_SECRET: '1'.repeat(64),
    GEMINI_FREE_TIER_CONFIRMED: 'true',
    GEMINI_API_KEY_TANN: 'fixture',
  };
  const calls = [];
  const dictation = createDictation({
    env,
    gemini: async (input) => {
      calls.push(input);
      return { text: 'Fixture transcript', provider: 'gemini' };
    },
  });
  const api = createPreviewApi({ env, dictation, retrieval: { count: 0, close() {} } });
  const server = createServer(api.handle);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    api.close();
  });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/preview/ayu/';
  const headers = {
    'X-Ayu-Preview': '1',
    'X-Ayu-Speech-Consent': '1',
    'Content-Type': 'audio/wav',
  };
  const { voice } = await (await fetch(root + 'status', { headers })).json();
  assert.deepEqual(voice.sttByModule, { tann: true, mann: false });
  assert.equal(voice.enabled, true);
  assert.equal(voice.stt, true);
  assert.equal(voice.edge, false);
  assert.equal(voice.browserPlayback, true);
  const audio = wav();
  audio.writeInt16LE(2000, 44);
  for (let i = 46; i < 2000; i += 2) audio.writeInt16LE(2000, i);
  const send = (body, params = 'language=od&module=tann', add = {}) =>
    fetch(root + 'speech/transcribe?' + params, {
      method: 'POST',
      headers: { ...headers, ...add },
      body,
    });
  assert.equal((await send(audio, undefined, { Origin: 'https://example.invalid' })).status, 403);
  assert.equal((await send(audio, undefined, { 'X-Ayu-Speech-Consent': '' })).status, 403);
  assert.equal((await send(audio, 'language=od')).status, 400);
  assert.equal((await send(wav(61))).status, 400);
  assert.equal((await send(wav())).status, 400);
  assert.equal((await send(Buffer.alloc(3_000_001))).status, 413);
  const result = await send(audio);
  assert.equal(result.status, 200);
  assert.equal((await result.json()).text, 'Fixture transcript');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].module, 'tann');
  assert.equal(calls[0].language, 'od');
  assert.deepEqual(calls[0].audio, audio);
});

test('Edge adapter gates permission, feeds text through stdin and handles missing audio', async () => {
  const signal = new AbortController().signal;
  const config = { text: 'Kite', voice: 'en-IN-NeerjaNeural', signal };
  const env = { TTS_PROVIDER: 'edge', EDGE_TTS_PERMISSION_CONFIRMED: 'true' };
  const launch = (python, args, options) => {
    assert.equal(python, 'python');
    assert.ok(!args.includes(config.text));
    assert.ok(!Object.hasOwn(options.env, 'GROQ_API_KEY'));
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      kill() {},
    });
    child.stdin.on('data', (data) => {
      const { text, voice } = JSON.parse(data);
      assert.equal(text, config.text);
      assert.equal(voice, config.voice);
      child.stdout.write('fixture');
      child.emit('close', 0);
    });
    return child;
  };
  await assert.rejects(
    createEdgeTts({ env: {}, launch: () => assert.fail('No process expected') })(config),
    { code: 'tts_unavailable' },
  );
  assert.equal((await createEdgeTts({ env, launch })(config)).toString(), 'fixture');
  await assert.rejects(
    createEdgeTts({ env: { ...env, EDGE_TTS_PYTHON: 'missing-fixture-executable' } })(config),
    { code: 'tts_unavailable' },
  );
});

test('Whisper silence hallucinations are rejected without removing genuine speech', () => {
  for (const transcript of [
    'Thank you for watching!',
    'Thanks for watching.',
    'Subtitles by Example',
    'MBC News.',
    '…!?',
  ]) {
    assert.equal(cleanWhisperTranscript(transcript), '');
  }
  assert.equal(
    cleanWhisperTranscript('Thanks for watching my dog.'),
    'Thanks for watching my dog.',
  );
});
