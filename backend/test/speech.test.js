import { createServer, request } from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createSpeechApi } from '../src/speech/speech-test-api.js';
import { createGroqStt } from '../src/speech/groq-stt.js';
import { createEdgeTts } from '../src/speech/edge-tts.js';
import { inspectWav } from '../src/speech/wav.js';

function wav(seconds = 1) {
  const data = Buffer.alloc(44 + 32000 * seconds);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(16000, 24); data.writeUInt32LE(32000, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(data.length - 44, 40);
  return data;
}

test('WAV validation measures sample duration and strips metadata', () => {
  const sample = wav();
  const metadata = Buffer.from('JUNK\x04\x00\x00\x00test', 'latin1');
  const augmented = Buffer.concat([sample, metadata]);
  augmented.writeUInt32LE(augmented.length - 8, 4);
  const { audio, durationSeconds } = inspectWav(augmented);
  assert.equal(durationSeconds, 1);
  assert.deepEqual(audio, sample);
  assert.throws(() => inspectWav(wav(16)), { code: 'invalid_audio' });
  assert.throws(() => inspectWav(wav(0.125)), { code: 'invalid_audio' });
  assert.throws(() => inspectWav(Buffer.from('RIFFsomething')), { code: 'invalid_audio' });
});

test('Edge phrase boundary accepts 1000 characters and rejects 1001 without external calls', async t=>{
  const token='synthetic_fixture_token_1234567890';let received;
  const speech=createSpeechApi({enabled:true,env:{SPEECH_TEST_MODE:'true',SPEECH_TEST_TOKEN:token},tts:async({text})=>{received=text;return Buffer.from('fixture');}});
  const server=createServer((req,res)=>speech(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const send=text=>fetch('http://127.0.0.1:'+server.address().port+'/api/dev/speech/synthesize',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Ayu-Synthetic':'true'},body:JSON.stringify({text,locale:'en-IN',voice:'feminine'})});
  assert.equal((await send('a'.repeat(1000))).status,200);assert.equal(received.length,1000);
  assert.equal((await send('a'.repeat(1001))).status,400);assert.equal(received.length,1000);
});

test('HTTP speech testing is local, opt-in, authenticated, bounded and stateless', async t => {
  const token = 'synthetic_fixture_token_1234567890';
  let calls = 0;
  let now = 0;
  const env = { SPEECH_TEST_MODE: 'true', SPEECH_TEST_TOKEN: token };
  const speech = createSpeechApi({ enabled: true, env, now: () => now, stt: async ({ language }) => {
    calls++;
    return { text: 'Fixture transcript', language, model: 'whisper-large-v3-turbo' };
  }, tts: async ({ voice }) => Buffer.from(voice) });
  const disabled = createSpeechApi({ env });
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    return req.url.includes('off=1') ? disabled(req, res) : speech(req, res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const log = t.mock.method(console, 'log');
  const endpoint = (path, options) => fetch(base + '/api/dev/speech/' + path, options);
  const auth = { Authorization: 'Bearer ' + token };
  const audioHeaders = { ...auth, 'Content-Type': 'audio/wav', 'X-Ayu-Synthetic': 'true' };
  assert.equal((await endpoint('status?off=1', { headers: auth })).status, 404);
  assert.equal((await endpoint('status')).status, 401);
  assert.equal((await endpoint('status', { headers: { ...auth, Origin: 'https://example.test' } })).status, 403);
  assert.equal((await endpoint('status', { headers: auth })).headers.get('cache-control'), 'no-store');
  assert.equal((await endpoint('transcribe', { method: 'POST', headers: { ...audioHeaders, 'X-Ayu-Synthetic': 'false' }, body: wav() })).status, 400);
  const oversized = await new Promise((resolve, reject) => {
    const upload = request(base + '/api/dev/speech/transcribe', { method: 'POST',
      headers: { ...audioHeaders, 'Content-Length': '3000001' } }, response => {
      response.resume();
      resolve(response.statusCode);
    });
    upload.on('error', reject);
    upload.end();
  });
  assert.equal(oversized, 413);
  assert.equal((await endpoint('transcribe', { method: 'POST', headers: audioHeaders, body: wav(16) })).status, 400);
  const result = await endpoint('transcribe?language=hi', { method: 'POST', headers: audioHeaders, body: wav() });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json().then(({ text, language, durationSeconds }) => ({ text, language, durationSeconds })),
    { text: 'Fixture transcript', language: 'hi', durationSeconds: 1 });
  assert.equal(calls, 1);
  for (const [voice, suffix] of [['feminine','Swara'], ['masculine','Madhur']]) {
    const audio = await endpoint('synthesize', { method: 'POST',
      headers: { ...audioHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Synthetic kite', locale: 'hi-IN', voice }),
    });
    assert.equal(audio.status, 200);
    assert.equal(audio.headers.get('x-speech-voice'), 'hi-IN-' + suffix + 'Neural');
    assert.equal(audio.headers.get('content-type'), 'audio/mpeg');
  }
  const upload = () => endpoint('transcribe', { method: 'POST', headers: audioHeaders, body: wav() });
  assert.equal((await upload()).status, 200);
  assert.equal((await upload()).status, 429);
  now += 60_000;
  assert.equal((await upload()).status, 200);
  assert.equal(log.mock.callCount(), 0);
});

test('Groq forwards only supported models and hints, maps quota, and blocks unconfirmed calls', async () => {
  const env = { GROQ_API_KEY: 'fixture', STT_MODEL: 'whisper-large-v3', GROQ_FREE_TIER_CONFIRMED: 'true' };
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
  await assert.rejects(createGroqStt({ env: { ...env, GROQ_FREE_TIER_CONFIRMED: 'false' }, fetcher })({ ...input, language: 'en' }), { code: 'stt_unavailable' });
  assert.equal(calls, 0);
  const stt = createGroqStt({ env, fetcher });
  assert.equal((await stt({ ...input, language: 'auto' })).model, env.STT_MODEL);
  await assert.rejects(stt({ ...input, language: 'hi' }), { status: 429, code: 'provider_quota' });
});

test('Edge adapter gates permission, feeds text through stdin and handles missing audio', async () => {
  const signal = new AbortController().signal;
  const config = { text: 'Kite', voice: 'en-IN-NeerjaNeural', signal };
  const env = { TTS_PROVIDER: 'edge', EDGE_TTS_PERMISSION_CONFIRMED: 'true' };
  const launch = (python, args, options) => {
    assert.equal(python, 'python');
    assert.ok(!args.includes(config.text));
    assert.ok(!Object.hasOwn(options.env, 'GROQ_API_KEY'));
    const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), kill() {} });
    child.stdin.on('data', data => {
      const { text, voice } = JSON.parse(data);
      assert.equal(text, config.text);
      assert.equal(voice, config.voice);
      child.stdout.write('fixture');
      child.emit('close', 0);
    });
    return child;
  };
  await assert.rejects(createEdgeTts({ env: {}, launch: () => assert.fail('No process expected') })(config), { code: 'tts_unavailable' });
  assert.equal((await createEdgeTts({ env, launch })(config)).toString(), 'fixture');
  await assert.rejects(createEdgeTts({ env: { ...env, EDGE_TTS_PYTHON: 'missing-fixture-executable' } })(config),
    { code: 'tts_unavailable' });
});
