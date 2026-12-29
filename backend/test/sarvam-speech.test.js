// Verifies Sarvam request shapes and provider selection without using speech credits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createSarvamStt } from '../src/speech/sarvam-stt.js';
import { createSarvamTts, trimSpokenText } from '../src/speech/sarvam-tts.js';
import { createDictation } from '../src/speech/dictation.js';
import { voiceProvider, geminiLiveSelected } from '../src/speech/voice-provider.js';
import { createVoiceLive } from '../src/routes/voice-live.js';
import { createPreviewApi } from '../src/preview/preview-api.js';

function wav(seconds = 1) {
  const audio = Buffer.alloc(44 + 32000 * seconds);
  audio.write('RIFF');
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write('WAVEfmt ', 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(16000, 24);
  audio.writeUInt32LE(32000, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write('data', 36);
  audio.writeUInt32LE(32000 * seconds, 40);
  return audio;
}
const env = {
  SARVAM_API_KEY: 'synthetic',
  VOICE_PROVIDER: 'sarvam',
  GROQ_API_KEY_TANN: 'synthetic-tann',
  GROQ_API_KEY_MANN: 'synthetic-mann',
  GROQ_FREE_TIER_CONFIRMED: 'true',
  GEMINI_API_KEY_TANN: 'synthetic-tann',
  GEMINI_API_KEY_MANN: 'synthetic-mann',
  GEMINI_FREE_TIER_CONFIRMED: 'true',
};

test('Saaras v4 uses multipart, correct Indic language tags and original-language transcription', async () => {
  let calls = 0;
  const stt = createSarvamStt({
    env,
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.sarvam.ai/speech-to-text');
      assert.equal(options.headers['api-subscription-key'], 'synthetic');
      assert.equal(options.body.get('model'), 'saaras:v4');
      assert.equal(options.body.get('mode'), 'transcribe');
      assert.equal(options.body.get('file').type, 'audio/wav');
      assert.equal(
        options.body.get('language_code'),
        [
          'unknown',
          'en-IN',
          'hi-IN',
          'od-IN',
          'bn-IN',
          'ta-IN',
          'te-IN',
          'mr-IN',
          'gu-IN',
          'kn-IN',
          'ml-IN',
          'pa-IN',
        ][calls++],
      );
      return Response.json({ transcript: 'Synthetic transcript', language_code: 'en-IN' });
    },
  });
  for (const language of ['auto', 'en', 'hi', 'od', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa'])
    assert.equal((await stt({ audio: wav(), language })).provider, 'sarvam');
  await assert.rejects(stt({ audio: Buffer.from('invalid') }));
});

test('a one-minute recording is sent in parts under 30 seconds and joined in order', async () => {
  const sizes = [];
  const stt = createSarvamStt({
    env,
    fetcher: async (url, options) => {
      const index = sizes.push(options.body.get('file').size) - 1;
      // The first part answers last, so joining must follow the recording, not arrival.
      await new Promise((resolve) => setTimeout(resolve, 30 - index * 10));
      return Response.json({
        transcript: ['Mujhe do din se bukhar hai aur', 'pet mein bhi dard hai', 'aaj'][index],
        language_code: 'en-IN',
      });
    },
  });
  const result = await stt({ audio: wav(60), language: 'en' });
  assert.equal(sizes.length, 3);
  assert.ok(sizes.every((size) => size <= 44 + 32000 * 28));
  assert.match(result.transcript, /bukhar hai aur pet mein bhi dard hai aaj$/);
  await assert.rejects(
    createSarvamStt({
      env,
      fetcher: async () => new Response('', { status: 429 }),
    })({ audio: wav(60) }),
    { status: 429 },
  );
});

test('explicit voice providers isolate routes, auto prefers Sarvam, and keyless Docker uses browser', async () => {
  for (const provider of ['sarvam', 'groq', 'gemini', 'auto']) {
    const calls = [];
    const router = createDictation({
      env: { ...env, VOICE_PROVIDER: provider },
      sarvam: async () => {
        calls.push('sarvam');
        return {};
      },
      groq: async () => {
        calls.push('groq');
        return {};
      },
      gemini: async () => {
        calls.push('gemini');
        return {};
      },
    });
    await router.transcribe({ module: 'mann', language: 'en' });
    assert.deepEqual(calls, [provider === 'auto' ? 'sarvam' : provider]);
  }
  assert.equal(voiceProvider({ VOICE_PROVIDER: 'sarvam' }), 'browser');
  assert.equal(createDictation({ env: {} }).available('tann'), false);
  assert.equal(voiceProvider({ ...env, SARVAM_API_KEY: '' }), 'groq');
  assert.equal(geminiLiveSelected(env), false);
  assert.equal(geminiLiveSelected({ SARVAM_API_KEY: 'synthetic' }), false);
  assert.equal(geminiLiveSelected({ ...env, VOICE_PROVIDER: 'gemini' }), true);
  assert.equal(
    createVoiceLive({ env: { ...env, AYU_DEV_GEMINI_LIVE: 'true' } }).available('tann'),
    false,
  );
  const fallback = createDictation({
    env,
    sarvam: async () => {
      throw Object.assign(new Error(), { status: 429 });
    },
    groq: async () => ({ provider: 'groq' }),
  });
  assert.equal((await fallback.transcribe({ module: 'tann', language: 'en' })).provider, 'groq');
});

test('Bulbul v4 Flash uses model-specific voices, sentence trimming, and bounded MP3 audio', async () => {
  let sent;
  const tts = createSarvamTts({
    env,
    fetcher: async (url, options) => {
      assert.equal(url, 'https://api.sarvam.ai/text-to-speech');
      sent = JSON.parse(options.body);
      return Response.json({ audios: [Buffer.from('ID3synthetic-mp3').toString('base64')] });
    },
  });
  const text = 'A complete first sentence. ' + 'Another complete sentence. '.repeat(40);
  const audio = await tts({ text, locale: 'hi-IN', voice: 'feminine' });
  assert.equal(audio.toString(), 'ID3synthetic-mp3');
  assert.equal(sent.model, 'bulbul:v4-flash');
  assert.equal(sent.speaker, 'ritu_hi_customer');
  assert.equal(sent.language_code, 'hi-IN');
  assert.ok(sent.text.length <= 600);
  assert.match(sent.text, /\.$/);
  assert.equal(trimSpokenText('**Hello** [ref:abc]'), 'Hello');
  assert.ok(trimSpokenText('x'.repeat(1000)).length <= 600);
  await assert.rejects(tts({ text: 'Take 2 tablets.' }), { code: 'invalid_phrase' });
  await assert.rejects(createSarvamTts({ env: {} })({ text: 'Hello.' }), {
    code: 'tts_unavailable',
  });
});

test('Bulbul retries only unsupported model/speaker errors with the v4 default persona', async () => {
  const models = [];
  const tts = createSarvamTts({
    env,
    fetcher: async (_url, options) => {
      const body = JSON.parse(options.body);
      models.push([body.model, body.speaker]);
      return models.length === 1
        ? Response.json({ error: { message: 'Unsupported model' } }, { status: 400 })
        : Response.json({ audios: [Buffer.from('ID3synthetic-mp3').toString('base64')] });
    },
  });
  await tts({ text: 'Hello.', voice: 'feminine', module: 'mann' });
  assert.deepEqual(models, [
    ['bulbul:v4-flash', 'roopa_en_conversational'],
    ['bulbul:v4-flash', 'simran_en_customer'],
  ]);
  let calls = 0;
  await assert.rejects(
    createSarvamTts({
      env,
      fetcher: async () => {
        calls++;
        return Response.json({}, { status: 429 });
      },
    })({ text: 'Hello.' }),
  );
  assert.equal(calls, 1);
});

test('preview synthesis enforces consent and reports provider readiness without exposing keys', async (t) => {
  let calls = 0;
  const api = createPreviewApi({
    env: { ...env, AYU_PREVIEW_DEMO: 'true', AYU_PREVIEW_SESSION_SECRET: 'a'.repeat(64) },
    retrieval: { count: 0, close() {} },
    synthesize: async () => {
      calls++;
      return wav();
    },
  });
  const server = createServer((request, response) => api.handle(request, response));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    api.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const status = await (
    await fetch(base + '/api/preview/ayu/status', { headers: { 'X-Ayu-Preview': '1' } })
  ).json();
  assert.equal(status.voice.model, 'saaras:v4');
  assert.equal(status.voice.provider, 'sarvam');
  assert.equal(status.voice.sarvam, true);
  assert.equal(status.voice.live.tann, false);
  assert.equal(status.voice.sttByModule.mann, true);
  assert.ok(!JSON.stringify(status).includes('synthetic-tann'));
  const headers = { 'X-Ayu-Preview': '1', 'Content-Type': 'application/json' };
  const body = JSON.stringify({ module: 'tann', text: 'Hello.', voice: 'masculine' });
  assert.equal(
    (await fetch(base + '/api/preview/ayu/speech/synthesize', { method: 'POST', headers, body }))
      .status,
    403,
  );
  const response = await fetch(base + '/api/preview/ayu/speech/synthesize', {
    method: 'POST',
    headers: { ...headers, 'X-Ayu-Speech-Consent': '1' },
    body,
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.equal(calls, 1);
});

test('authorized loopback Sarvam playback accepts explicit speech consent without a synthetic claim', async (t) => {
  const { createSpeechApi } = await import('../src/speech/speech-test-api.js');
  let calls = 0;
  const handler = createSpeechApi({
    enabled: true,
    env: { ...env, SPEECH_TEST_MODE: 'true' },
    authorize: () => true,
    sarvamTts: async () => {
      calls++;
      return wav();
    },
  });
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const response = await fetch(
    'http://127.0.0.1:' + server.address().port + '/api/dev/speech/synthesize',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Ayu-Speech-Consent': '1' },
      body: JSON.stringify({ text: 'Synthetic reply.', locale: 'od-IN', voice: 'masculine' }),
    },
  );
  assert.equal(response.status, 200);
  assert.equal(calls, 1);
});

test('native speech and its language hint reach Gemini while RAG receives English concepts', async () => {
  const { createConversations } = await import('../src/conversations/conversation-manager.js');
  const { languageFor, buildMessages } = await import('../src/conversations/model-messages.js');
  for (const [text, code, reply] of [
    ['aaji sakalu tanti poduchi', 'od-IN', 'ଗଳାରେ ଅସୁବିଧା ହେଉଛି।'],
    ['गले में दर्द है', 'hi-IN', 'गले में तकलीफ है।'],
    ['gale mein dard hai', 'hi-IN', 'गले में तकलीफ है।'],
  ]) {
    let searched, messages;
    const service = createConversations({
      store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
      retrieve: async (_module, query) => {
        searched = query;
        return { sources: [] };
      },
      generate: async (request) => {
        messages = request.messages;
        return { text: reply, status: 'complete' };
      },
    });
    const session = await service.start('fixture', {
      module: 'tann',
      mode: 'temporary',
      profileId: 'p',
      language: 'en',
    });
    const result = await service.send('fixture', session.id, { text }, { language: code });
    assert.match(searched, /sore throat/);
    assert.ok(searched.includes(text));
    const user = JSON.parse(messages.at(-1).content);
    assert.equal(user.message, text);
    assert.equal(user.context.detectedLanguageCode, code);
    const { prepareHostedMessages } = await import('../src/ai/hosted-input-policy.js');
    const outgoing = prepareHostedMessages('tann', messages);
    assert.ok(outgoing.at(-1).content.endsWith(text));
    assert.match(outgoing.at(-1).content, /Reply/);
    assert.ok(outgoing[0].content.includes('Detected speech language for this turn: ' + code));
    assert.match(outgoing[0].content, /native script, never Romanized transliteration/);
    assert.equal(result.language, code.slice(0, -3));
  }
  assert.equal(languageFor('mujhe thoda stress hai', 'en-IN'), 'hi');
  assert.equal(languageFor('Hello', 'en-IN', 'hinglish'), 'en');
  for (const [text, language] of [
    ['বাংলা কথা', 'bn'],
    ['தமிழ்', 'ta'],
    ['తెలుగు', 'te'],
    ['ગુજરાતી', 'gu'],
    ['ಕನ್ನಡ', 'kn'],
    ['മലയാളം', 'ml'],
    ['ਪੰਜਾਬੀ', 'pa'],
  ])
    assert.equal(languageFor(text, 'auto'), language);
  for (const module of ['tann', 'mann']) {
    const messages = buildMessages({
      module,
      language: 'od',
      history: [],
      text: 'କୁହ',
      context: {},
      maxBytes: 5000,
    });
    assert.match(messages[0].content, /never canned catchphrases/);
    assert.match(messages[0].content, /unexplained medical jargon/);
  }
});

test('Bulbul personas and pacing distinguish the assistants without changing spoken limits', async () => {
  const sent = [];
  const tts = createSarvamTts({
    env,
    fetcher: async (_url, options) => {
      sent.push(JSON.parse(options.body));
      return Response.json({ audios: [Buffer.from('ID3synthetic-mp3').toString('base64')] });
    },
  });
  for (const module of ['tann', 'mann'])
    await tts({ module, text: 'Hello.', locale: 'en-IN', voice: 'masculine' });
  assert.notEqual(sent[0].speaker, sent[1].speaker);
  assert.equal(sent[0].pace, 0.98);
  assert.equal(sent[1].pace, 1.03);
  assert.deepEqual(
    sent.map((body) => body.pitch),
    [0, 0],
  );
});

test('Bulbul routes native catalog personas, preserves v4 on fallback and strips spoken markup', async () => {
  const sent = [];
  const tts = createSarvamTts({
    env,
    fetcher: async (_url, options) => {
      sent.push(JSON.parse(options.body));
      return Response.json({
        audios: ['data:audio/mpeg;base64,' + Buffer.from('ID3test').toString('base64')],
      });
    },
  });
  const expected = {
    'bn-IN': 'roopa_bn_conversational',
    'ta-IN': 'gokul_ta_narration',
    'te-IN': 'kavitha_te_conversation',
    'mr-IN': 'ishita_mr_conversational',
    'gu-IN': 'pooja_gu_customer',
    'kn-IN': 'chaitra_kn_conversation',
    'pa-IN': 'anand_pa_customer',
    'od-IN': 'subhashree_or_customer',
    'ml-IN': 'priya',
    'en-IN': 'simran_en_customer',
    'hi-IN': 'ritu_hi_customer',
  };
  for (const [locale, speaker] of Object.entries(expected)) {
    await tts({ text: '**Rest** [1].', locale, voice: 'female' });
    const body = sent.at(-1);
    assert.equal(body.speaker, speaker);
    assert.equal(body.language_code, locale);
    assert.equal(body.output_audio_codec, 'mp3');
    assert.equal(body.model, locale === 'ml-IN' ? 'bulbul:v3' : 'bulbul:v4-flash');
    assert.ok(body.text.length > 0);
    assert.equal(body.target_language_code, undefined);
  }
  await tts({ text: 'Rest. https://example.com', locale: 'fr-FR' });
  assert.equal(sent.at(-1).text, 'Rest.');
  assert.equal(sent.at(-1).language_code, 'en-IN');
  assert.equal(
    trimSpokenText('# Rest\n- **Drink water** [2] https://example.com'),
    'Rest Drink water',
  );
});

test('Sarvam preserves an audio Blob MIME type and rejects invalid compressed containers', async () => {
  const stt = createSarvamStt({
    env,
    fetcher: async (_url, options) => {
      const file = options.body.get('file');
      assert.equal(file.name, 'recording.wav');
      assert.equal(file.type, 'audio/wav');
      return Response.json({ transcript: 'Hello', language_code: 'en-IN' });
    },
  });
  await stt({ audio: wav() });
  for (const mimeType of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'])
    await assert.rejects(stt({ audio: Buffer.from('not audio'), mimeType }), {
      code: 'invalid_audio',
    });
});

test('Romanized Odia and Hindi are transliterated before bounded native-script synthesis', async () => {
  for (const [locale, input, native] of [
    ['od-IN', 'Namaskara! Tuma gala kemiti achhi?', 'ନମସ୍କାର! ତୁମ ଗଳା କେମିତି ଅଛି?'],
    ['hi-IN', 'Subah se gale mein dard hai.', 'सुबह से गले में दर्द है।'],
  ]) {
    const calls = [];
    const tts = createSarvamTts({
      env,
      fetcher: async (url, options) => {
        const body = JSON.parse(options.body);
        calls.push({ url, body });
        if (url.endsWith('/transliterate')) {
          assert.equal(options.headers['api-subscription-key'], 'synthetic');
          assert.deepEqual(body, {
            input,
            source_language_code: 'en-IN',
            target_language_code: locale,
            spoken_form: false,
          });
          return Response.json({ transliterated_text: native });
        }
        assert.equal(body.text, native);
        assert.ok(body.text.length <= 600);
        return Response.json({ audios: [Buffer.from('ID3test').toString('base64')] });
      },
    });
    await tts({ text: input, locale });
    assert.equal(calls.length, 2);
    calls.length = 0;
    await tts({ text: native, locale });
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.endsWith('/text-to-speech'));
  }
});

test('transliteration failures preserve validated text; Malayalam and rejected Odia v4 use v3 gender voices', async () => {
  for (const locale of ['od-IN', 'ml-IN'])
    for (const voice of ['female', 'male'])
      for (const configured of [undefined, 'bulbul:v3', 'bulbul:v4-flash']) {
        let sent;
        const tts = createSarvamTts({
          env: { ...env, SARVAM_TTS_MODEL: configured },
          fetcher: async (url, options) => {
            if (url.endsWith('/transliterate')) return Response.json({}, { status: 503 });
            sent = JSON.parse(options.body);
            // Odia tries v4-flash first; a rejection falls back to the v3 voices.
            if (locale === 'od-IN' && sent.model === 'bulbul:v4-flash')
              return Response.json({}, { status: 400 });
            return Response.json({ audios: [Buffer.from('ID3test').toString('base64')] });
          },
        });
        await tts({ text: 'Namaskara.', locale, voice });
        assert.ok(sent.text.length > 0);
        assert.equal(sent.model, 'bulbul:v3');
        assert.equal(sent.speaker, voice === 'female' ? 'priya' : 'shubh');
      }
  for (const result of [
    { transliterated_text: '' },
    { transliterated_text: 'Take 2 tablets. दवा' },
    { transliterated_text: 'Latin only' },
  ]) {
    let spoken;
    const tts = createSarvamTts({
      env,
      fetcher: async (url, options) => {
        if (url.endsWith('/transliterate')) return Response.json(result);
        spoken = JSON.parse(options.body).text;
        return Response.json({ audios: [Buffer.from('ID3test').toString('base64')] });
      },
    });
    await tts({ text: 'Namaste.', locale: 'hi-IN' });
    assert.equal(spoken, 'Namaste.');
  }
});

test('Indic speech tags remove conflicting Latin-script instructions for both assistants', async () => {
  const { languageFor, buildMessages } = await import('../src/conversations/model-messages.js');
  for (const module of ['tann', 'mann'])
    for (const [code, legacy, text, expected] of [
      ['od-IN', 'od-Latn', 'aaji sakalu tanti poduchi', 'od'],
      ['hi-IN', 'hinglish', 'mujhe thoda stress hai', 'hi'],
    ]) {
      assert.equal(languageFor(text, code, legacy), expected);
      const messages = buildMessages({
        module,
        language: legacy,
        text,
        history: [],
        context: { detectedLanguageCode: code },
        maxBytes: 5000,
      });
      assert.equal(JSON.parse(messages.at(-1).content).language, expected);
      assert.match(messages[0].content, /native script, never Romanized transliteration/);
      assert.doesNotMatch(
        messages[0].content,
        /Use natural Hinglish in Latin script|Write conversational (?:Hindi|Odia) using Latin letters/,
      );
    }
});

test('typed Romanized Odia replies in English letters; spoken Odia replies in native script', async () => {
  const { languageFor, buildMessages } = await import('../src/conversations/model-messages.js');
  const { createConversations } = await import('../src/conversations/conversation-manager.js');
  const text = 'Hi Ayutan, aji antare tike pain heuchi au munda bi bindhuchi, kana karibi?';
  assert.equal(languageFor(text, 'auto'), 'od-Latn');
  assert.equal(languageFor(text, 'en-IN'), 'od');
  assert.equal(languageFor('Odia in English letters please', 'auto'), 'od-Latn');
  assert.equal(languageFor('Please use Romanized Odia', 'od-IN'), 'od-Latn');
  for (const module of ['tann', 'mann'])
    for (const hint of ['auto', 'en-IN']) {
      let sent;
      const service = createConversations({
        store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
        retrieve: async () => ({ sources: [] }),
        generate: async (request) => {
          sent = request.messages;
          return { text: 'ଅସୁବିଧା ହେଉଛି। ଟିକେ ବିଶ୍ରାମ ନିଅ।', status: 'complete' };
        },
      });
      const session = await service.start('fixture', {
        module,
        mode: 'temporary',
        profileId: 'p',
        language: 'auto',
      });
      const reply = await service.send('fixture', session.id, { text }, { language: hint });
      if (hint === 'auto') {
        assert.equal(reply.language, 'od-Latn');
        assert.equal(JSON.parse(sent.at(-1).content).context.detectedLanguageCode, undefined);
        assert.match(sent[0].content, /Odia written only in Latin letters/);
        assert.doesNotMatch(sent[0].content, /Reply in Odia using native Odia script/);
      } else {
        assert.equal(reply.language, 'od');
        assert.equal(JSON.parse(sent.at(-1).content).context.detectedLanguageCode, 'od-IN');
        assert.match(sent[0].content, /Reply in Odia using native Odia script/);
        assert.doesNotMatch(sent[0].content, /Odia written only in Latin letters/);
      }
    }
  const explicit = buildMessages({
    module: 'mann',
    language: 'od-Latn',
    text: 'Please use Romanized Odia',
    context: { detectedLanguageCode: 'od-IN' },
    history: [],
    maxBytes: 12000,
  });
  assert.match(explicit[0].content, /Odia written only in Latin letters/);
  assert.doesNotMatch(explicit[0].content, /Detected speech language for this turn/);
});

test('Odia uses voices made for Odia, chosen per assistant, and Hindi keeps its own', async () => {
  let sent;
  const tts = createSarvamTts({
    env,
    fetcher: async (_url, options) => {
      sent = JSON.parse(options.body);
      return Response.json({ audios: [Buffer.from('ID3test').toString('base64')] });
    },
  });
  for (const [module, voice, locale, speaker] of [
    ['tann', 'female', 'od-IN', 'subhashree_or_customer'],
    ['mann', 'female', 'od-IN', 'rashmita_or_companion'],
    ['tann', 'male', 'od-IN', 'manas_or_customer'],
    ['mann', 'male', 'od-IN', 'manas_or_customer'],
    ['tann', 'female', 'hi-IN', 'ritu_hi_customer'],
    ['mann', 'male', 'hi-IN', 'aditya_hi_conversational'],
  ]) {
    const text = locale === 'od-IN' ? 'ଆପଣ କେମିତି ଅଛନ୍ତି?' : 'आप कैसे हैं?';
    await tts({ text, locale, voice, module });
    assert.equal(sent.speaker, speaker);
    assert.equal(sent.language_code, locale);
    assert.equal(sent.model, 'bulbul:v4-flash');
  }
});

test('synthesis recovers the detected speech language when reply locale is auto', async () => {
  const calls = [];
  const tts = createSarvamTts({
    env,
    fetcher: async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url, body });
      if (url.endsWith('/transliterate'))
        return Response.json({ transliterated_text: 'ଓଡ଼ିଆରେ କଥା ହେବା।' });
      return Response.json({ audios: [Buffer.from('ID3test').toString('base64')] });
    },
  });
  await tts({
    text: 'Odia re katha heba tebe!',
    locale: 'auto',
    languageCode: 'od-IN',
    voice: 'female',
  });
  assert.ok(calls[0].url.endsWith('/transliterate'));
  assert.equal(calls[0].body.target_language_code, 'od-IN');
  assert.equal(calls[1].body.language_code, 'od-IN');
  assert.equal(calls[1].body.model, 'bulbul:v4-flash');
  assert.equal(calls[1].body.speaker, 'subhashree_or_customer');
  assert.match(calls[1].body.text, /\p{Script=Oriya}/u);
});

test('Odia markers avoid ambiguous Hindi words and Hindi speech uses native-script prompts', async () => {
  const { languageFor, buildMessages } = await import('../src/conversations/model-messages.js');
  assert.equal(languageFor('jara batao', 'auto'), 'hi-Latn');
  for (const text of ['unrelated']) assert.notEqual(languageFor(text, 'auto'), 'od');
  for (const text of [
    'mora',
    'heuchi',
    'mundabindha',
    'jhadapada',
    'parisra',
    'tanti',
    'poduchi',
    'bindhuchi',
    'karibi',
    'petare',
    'kasta',
    'aaji',
    'tike',
    'asubidha',
    'bujhiparuni',
  ])
    assert.equal(languageFor(text, 'auto'), 'od-Latn');
  const messages = buildMessages({
    module: 'mann',
    language: 'hinglish',
    text: 'jara batao',
    history: [],
    context: { detectedLanguageCode: 'hi-IN' },
    maxBytes: 5000,
  });
  assert.match(messages[0].content, /Devanagari/);
  assert.match(messages[0].content, /retain English words in a code-mixed utterance/);
  assert.doesNotMatch(messages[0].content, /Use natural Hinglish in Latin script/);
});

test('mislabelled Odia and Hindi speech keeps native script through synthesis', async () => {
  const { buildMessages, languageFor } = await import('../src/conversations/model-messages.js');
  for (const [input, code, native, model, female, male] of [
    [
      'Aji petare bahuta poda poda feel heuchi...',
      'od-IN',
      'ଓଡ଼ିଆ କଥା।',
      'bulbul:v4-flash',
      'rashmita_or_companion',
      'manas_or_customer',
    ],
    [
      'Nahi, aisa main kuch toh khaya nahi tha ajeeb...',
      'hi-IN',
      'हिन्दी में बात करें।',
      'bulbul:v4-flash',
      'ritu_hi_customer',
      'aditya_hi_conversational',
    ],
  ]) {
    const stt = createSarvamStt({
      env,
      fetcher: async (url) =>
        url.endsWith('/transliterate')
          ? Response.json({ transliterated_text: native })
          : Response.json({ transcript: input, language_code: 'en-IN' }),
    });
    const { transcript, languageCode } = await stt({ audio: wav() });
    assert.equal(languageCode, code);
    const [system] = buildMessages({
      module: 'mann',
      language: languageFor(transcript, languageCode),
      history: [],
      text: transcript,
      context: { detectedLanguageCode: languageCode },
      maxBytes: 5000,
    });
    assert.ok(system.content.split('CRITICAL SCRIPT RULE:').at(-1).includes(native.split(' ')[0]));
    for (const [voice, speaker] of [
      ['female', female],
      ['male', male],
    ]) {
      const tts = createSarvamTts({
        env,
        fetcher: async (url, options) => {
          const body = JSON.parse(options.body);
          if (url.endsWith('/transliterate')) return Response.json({ transliterated_text: native });
          assert.deepEqual(
            [body.language_code, body.model, body.speaker, body.text],
            [code, model, speaker, native],
          );
          return Response.json({ audios: [Buffer.from('ID3test').toString('base64')] });
        },
      });
      await tts({ text: transcript, locale: 'en-IN', voice, module: 'mann' });
    }
  }
});

test('consecutive Romanized Odia turns normalize STT to native script', async () => {
  const { indicativeSpeechCode } = await import('../src/conversations/regional-languages.js');
  assert.equal(indicativeSpeechCode('jara mujhe batao kya hai'), 'hi-IN');
  for (const word of [
    'kichi',
    'ebe',
    'emiti',
    'peta',
    'sangare',
    'katuchi',
    'hata',
    'tuma',
    'apana',
    'jara',
    'thanda',
  ])
    assert.equal(indicativeSpeechCode(word), 'od-IN');
  for (const input of ['Kichi asthma ebe ta emiti...', 'Tuma sangare ebe peta katuchi']) {
    let conversions = 0;
    const stt = createSarvamStt({
      env,
      fetcher: async (url, options) => {
        if (url.endsWith('/speech-to-text'))
          return Response.json({ transcript: input, language_code: 'en-IN' });
        conversions++;
        assert.deepEqual(JSON.parse(options.body), {
          input,
          source_language_code: 'en-IN',
          target_language_code: 'od-IN',
          spoken_form: false,
        });
        return Response.json({ transliterated_text: 'ଏବେ ପେଟ କାଟୁଛି।' });
      },
    });
    const result = await stt({ audio: wav() });
    assert.equal(result.languageCode, 'od-IN');
    assert.equal(result.transcript, 'ଏବେ ପେଟ କାଟୁଛି।');
    assert.equal(result.text, result.transcript);
    assert.equal(conversions, 1);
  }
  const fallback = createSarvamStt({
    env,
    fetcher: async (url) => {
      if (url.endsWith('/speech-to-text'))
        return Response.json({ transcript: 'Kichi ebe emiti', language_code: 'unknown' });
      throw new Error('Synthetic outage');
    },
  });
  assert.equal((await fallback({ audio: wav() })).transcript, 'Kichi ebe emiti');
});

test('regional follow-up markers and offline conversion retain native scripts', async () => {
  const { languageFor } = await import('../src/conversations/model-messages.js');

  for (const text of ['mujhe thoda sardi hai', 'sakahaari bol do', 'han thoda']) {
    assert.equal(languageFor(text, 'auto', 'en'), 'hi-Latn');
  }
  for (const text of [
    'Aji khaila bele banti bi laguchi',
    'ebe sei dui roomamates asileni... fucking bitches',
  ]) {
    assert.equal(languageFor(text, 'auto'), 'od-Latn');
  }
  assert.equal(languageFor('a little', 'auto', 'od'), 'od');
});
