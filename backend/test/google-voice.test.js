// Checks the expressive voice: hidden sound marks, the Google request, both backups and the switch.
// Uses made-up responses only, so no voice quota is spent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  createGoogleVoice,
  googleVoiceEnabled,
  levelled,
  readCorrectly,
  spokenLines,
  spokenMatch,
} from '../src/speech/google-voice.js';
import {
  seriousFeeling,
  plainMarks,
  spokenReply,
  takeVoiceFeeling,
  withoutVoiceMarks,
} from '../src/conversations/voice-marks.js';
import { createConversations } from '../src/conversations/conversation-manager.js';
import { createPreviewApi } from '../src/preview/preview-api.js';

const env = {
  GOOGLE_VOICE_ENABLED: 'true',
  GEMINI_VOICE_API_KEY: 'voice-fixture',
  GEMINI_API_KEY_MANN: 'mann-fixture',
  GEMINI_API_KEY_TANN: 'tann-fixture',
};
const tone = (seconds, height = 6000) => {
  const audio = Buffer.alloc(48000 * seconds);
  for (let i = 0; i < audio.length / 2; i++)
    audio.writeInt16LE(Math.round(Math.sin(i / 20) * height), i * 2);
  return audio;
};
const events = (...clips) =>
  new Response(
    clips
      .map(
        (clip) =>
          'event: step.delta\ndata: ' +
          JSON.stringify({ delta: { mime_type: 'audio/l16', data: clip.toString('base64') } }) +
          '\n\n',
      )
      .join('') + 'event: done\ndata: [DONE]\n\n',
  );
const all = async (stream) => {
  const parts = [];
  for await (const part of stream) parts.push(part);
  return Buffer.concat(parts);
};
/** A pretend Gemini 4 Live connection; `answer(line, attempt)` decides what it says. */
function liveFixture(answer) {
  const seen = [];
  const connect = (url) => {
    const socket = {
      close() {},
      send(raw) {
        const message = JSON.parse(raw);
        const reply = (value) =>
          queueMicrotask(() => socket.onmessage({ data: JSON.stringify(value) }));
        if (message.setup) {
          socket.setup = message.setup;
          return reply({ setupComplete: {} });
        }
        const line = message.clientContent.turns[0].parts[0].text.split('\nLine: ')[1];
        seen.push({ url, line, setup: socket.setup });
        const attempt = seen.filter((item) => item.line === line).length;
        reply({
          serverContent: {
            outputTranscription: { text: answer(line, attempt) },
            modelTurn: { parts: [{ inlineData: { data: tone(1, 900).toString('base64') } }] },
          },
        });
        reply({ serverContent: { turnComplete: true } });
      },
    };
    queueMicrotask(() => socket.onopen());
    return socket;
  };
  return { connect, seen };
}
const quotaGone = async () => new Response('{"error":{"message":"per day"}}', { status: 429 });
/** Google's voice is out of quota, while the model that checks a clip hears `said`. */
const heard = (said) => async (url, options) =>
  JSON.parse(options.body).model === 'gemini-transcribe-1'
    ? Response.json({ steps: [{ content: [{ text: said }] }] })
    : quotaGone();

test('sound marks reach only the voice', () => {
  const { text, feeling } = takeVoiceFeeling(
    'अरे यार... [giggle] what?! [pause] Tell me more. [voice: teasing, laughing]',
  );
  assert.equal(feeling, 'teasing, laughing');
  assert.equal(withoutVoiceMarks(text), 'अरे यार... what?! Tell me more.');
  assert.equal(
    spokenReply(text, { module: 'mann', feeling }).text,
    'अरे यार... [giggle] what?! [pause] Tell me more.',
  );
  assert.equal(
    spokenReply('No way [laugh]! Tell me. [pause]', { module: 'mann', feeling: 'joy' }).text,
    'No way! [laugh] Tell me.',
  );
  // A mark at the start leaves no stray space, and a tag cut off by the length limit is dropped.
  assert.equal(withoutVoiceMarks('[laugh] Heyyy!\n\n<sigh> Okay.'), 'Heyyy!\n\nOkay.');
  assert.equal(takeVoiceFeeling('Hello. [voice: warm and').text, 'Hello.');
});

test('a mark written in another script is never shown or read aloud', () => {
  const text = plainMarks('ଜ୍ବର କମାଏ। [ପଜ୍] ପାଣି ପିଅନ୍ତୁ। [ref:who-1] [ଭଏସ୍: ଶାନ୍ତ]');
  assert.equal(text, 'ଜ୍ବର କମାଏ। [pause] ପାଣି ପିଅନ୍ତୁ। [ref:who-1]');
});

test('serious, sad and AyuTann replies never giggle', () => {
  const marked = 'Listen. [giggle] Call 112 now. [pause] I am here. [laugh]';
  const serious = spokenReply(marked, { module: 'mann', feeling: 'playful', serious: true });
  assert.equal(serious.text, 'Listen. Call 112 now. [pause] I am here.');
  assert.equal(serious.feeling, seriousFeeling);
  assert.doesNotMatch(
    spokenReply(marked, { module: 'mann', feeling: 'hushed and sad' }).text,
    /giggle|laugh/,
  );
  assert.doesNotMatch(
    spokenReply(marked, { module: 'tann', feeling: 'warm' }).text,
    /giggle|laugh/,
  );
});

test('the voice is off unless the switch and its own key are both set', async () => {
  assert.equal(googleVoiceEnabled(env), true);
  assert.equal(googleVoiceEnabled({ ...env, GOOGLE_VOICE_ENABLED: undefined }), false);
  assert.equal(googleVoiceEnabled({ ...env, GEMINI_VOICE_API_KEY: ' ' }), false);
  const speak = createGoogleVoice({
    env: { GEMINI_VOICE_API_KEY: 'x' },
    fetcher: () => assert.fail('must not call Google'),
  });
  await assert.rejects(speak({ text: 'Hello', module: 'mann' }), { status: 503 });
});

test('each assistant uses its chosen model and voice, with marks turned into sounds', async () => {
  const sent = [];
  const speak = createGoogleVoice({
    env,
    fetcher: async (url, options) => {
      assert.match(url, /\/interactions\?alt=sse$/);
      assert.equal(options.headers['x-goog-api-key'], 'voice-fixture');
      sent.push(JSON.parse(options.body));
      return events(tone(1), tone(1));
    },
    connect: () => assert.fail('the backup must stay unused'),
  });
  const audio = await all(
    await speak({
      text: 'Arre! [giggle] Wait... [pause] what? 😂',
      feeling: 'teasing <b>',
      module: 'mann',
      voice: 'feminine',
    }),
  );
  assert.equal(audio.length, 96000);
  await all(await speak({ text: 'Rest well.', module: 'mann', voice: 'masculine' }));
  await all(await speak({ text: 'Rest well.', feeling: 'gentle', module: 'tann' }));
  await all(await speak({ text: 'Rest well.', module: 'tann', voice: 'masculine' }));
  assert.deepEqual(
    sent.map((body) => [body.model, body.generation_config.speech_config[0].voice]),
    [
      ['gemini-3.8-flash-tts', 'en-in-commercial-2'],
      ['gemini-3.8-flash-tts', 'en-in-commercial-1'],
      ['gemini-3.8-flash-lite-tts', 'en-in-tutor-2'],
      ['gemini-3.8-flash-lite-tts', 'en-in-training-2'],
    ],
  );
  const [content] = sent[0].input[0].content;
  assert.equal(content.text, 'Arre! <giggle> Wait... <short pause> what?');
  assert.equal(content.annotations[0].style, 'teasing b');
  assert.match(sent[2].input[0].content[0].annotations[0].style, /family doctor; gentle$/);
});

test('Gemini 4 Live takes over when Google is out of quota, without asking Google again', async () => {
  let asked = 0;
  const live = liveFixture((line) => line);
  const speak = createGoogleVoice({
    env,
    fetcher: async (url, options) => {
      if (JSON.parse(options.body).model !== 'gemini-transcribe-1') asked++;
      return quotaGone();
    },
    connect: live.connect,
  });
  const request = {
    text: 'ଆରେ, ଏମିତି କେମିତି ହେଲା କୁହ ନା! [laugh] ତୁମେ ଏବେ କେମିତି ଅଛ? [pause] ମତେ ସବୁ କଥା ଖୋଲିକି କୁହ।',
    module: 'mann',
    languageCode: 'od-IN',
  };
  const audio = await all(await speak(request));
  assert.ok(audio.length > 3 * 48000);
  // The laugh could not be checked here, so that line was read again without it.
  assert.deepEqual(
    live.seen.map((item) => item.line).sort(),
    [
      '<laugh> ତୁମେ ଏବେ କେମିତି ଅଛ?',
      'ଆରେ, ଏମିତି କେମିତି ହେଲା କୁହ ନା!',
      'ତୁମେ ଏବେ କେମିତି ଅଛ?',
      'ମତେ ସବୁ କଥା ଖୋଲିକି କୁହ।',
    ].sort(),
  );
  const { speechConfig } = live.seen[0].setup.generationConfig;
  assert.equal(speechConfig.languageCode, 'or-IN');
  assert.equal(speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'en-in-commercial-2');
  assert.match(live.seen[0].url, /key=mann-fixture$/);
  await all(await speak(request));
  assert.equal(asked, 1);
});

test('a backup clip is played only if another model hears the right words', async () => {
  const request = { text: 'I am right here, tell me what happened.', module: 'mann' };
  const speak = (said) =>
    // Live's own transcript comes back empty, as it often does.
    createGoogleVoice({ env, fetcher: heard(said), connect: liveFixture(() => '').connect })(
      request,
    );
  assert.ok((await all(await speak('I am right here, tell me what happened'))).length);
  for (const said of [
    'I am right here, tell me what happened. Tell me what happened.',
    'Sounding warm and gentle. I am right here, tell me what happened.',
    'I am so sorry to hear that.',
    '',
  ])
    await assert.rejects(speak(said), { status: 503, code: 'expressive_voice_unavailable' });
  // English words written in another script are still the same reply.
  assert.ok(
    readCorrectly(
      'ସାଙ୍ଗମାନେ ଏମିତି ସରପ୍ରାଇଜ ଦେଲେ ମନ ଖୁସି ହୋଇଯାଏ',
      'ସାଙ୍ଗମାନେ ଏମିତି surprise ଦେଲେ ମନ ଖୁସି ହୋଇଯାଏ',
    ),
  );
});

test('the backup check accepts mixed languages in either script, but nothing added', () => {
  const pairs = [
    [
      'Office meeting में boss ने presentation cancel कर दिया',
      'ऑफिस मीटिंग में बॉस ने प्रेजेंटेशन कैंसल कर दिया',
    ],
    ['Manager meeting-ல presentation பத்தி கேட்டாரா', 'மேனேஜர் மீட்டிங்ல பிரசன்டேஷன் பத்தி கேட்டாரா'],
    ['Office-এ boss এর সাথে problem হয়েছে', 'অফিসে বসের সাথে প্রবলেম হয়েছে'],
    ['Office ରେ boss ଙ୍କ ସହ tension ହେଲା', 'ଅଫିସରେ ବସଙ୍କ ସହ ଟେନସନ ହେଲା'],
  ];
  for (const [latin, native] of pairs) {
    assert.ok(readCorrectly(native, latin), latin);
    assert.ok(readCorrectly(latin, native), native);
    // Said twice, with the direction read aloud, or a different sentence.
    assert.ok(!readCorrectly(native + ' ' + native, latin));
    assert.ok(!readCorrectly('Feeling sad quiet and gentle ' + native, latin));
    assert.ok(!readCorrectly('Sure, here is what I would say to your friend', latin));
  }
  assert.ok(!readCorrectly(pairs[0][1], 'कल presentation है, आराम से सो जाओ'));
});

test('a later line that goes wrong is never heard; the ordinary voice says the rest', async () => {
  const rest = [];
  const live = liveFixture((line) => (line.startsWith('Tell') ? 'Sure, here is your line' : line));
  const speak = createGoogleVoice({
    env,
    fetcher: heard('Sure, here is your line'),
    connect: live.connect,
    finishWith: async (request) => {
      rest.push([request.text, request.voice, request.module]);
      return tone(2);
    },
  });
  const audio = await all(
    await speak({ text: 'I am right here with you. Tell me what happened today.', module: 'mann' }),
  );
  assert.deepEqual(rest, [['Tell me what happened today.', 'feminine', 'mann']]);
  assert.equal(audio.length, 48000 + 12000 + 96000);
});

test('the backup is asked to be quiet only for a sad AyuMann reply', async () => {
  for (const [module, feeling, sad] of [
    ['mann', 'soft and empathetic', true],
    ['mann', 'soft, playful teasing', false],
    ['mann', 'steady, calm, clear and serious', false],
    ['tann', 'gentle reassurance', false],
  ]) {
    const live = liveFixture((line) => line);
    const speak = createGoogleVoice({ env, fetcher: quotaGone, connect: live.connect });
    await all(await speak({ text: 'I am right here with you.', module, feeling }));
    assert.equal(JSON.stringify(live.seen).includes('late at night'), sad, module + ' ' + feeling);
  }
});

test('the backup laughs, and never says the word for it', async () => {
  const [first, last] = spokenLines(
    'He fell in front of everyone! [giggle] Tell me what you said to him. [sigh] [laugh]',
  );
  assert.equal(first.read, 'He fell in front of everyone!');
  assert.equal(last.read, '<giggle> Tell me what you said to him. <laugh>');
  assert.equal(last.line, 'Tell me what you said to him.');
  assert.ok(!readCorrectly('Giggle. He fell in front of everyone', 'He fell in front of everyone'));
  assert.ok(readCorrectly('We laughed so much', 'We laughed so much'));

  // A take that speaks the word is read again without the laugh.
  const live = liveFixture((line) => line);
  const speak = createGoogleVoice({
    env,
    fetcher: heard('Giggle, he fell in front of everyone'),
    connect: live.connect,
  });
  const audio = await all(
    await speak({ text: '[giggle] He fell in front of everyone!', module: 'mann', feeling: 'fun' }),
  );
  assert.equal(audio.length, 48000);
});

test('a silent Google or a silent backup never leaves someone waiting', async () => {
  const speak = createGoogleVoice({
    env,
    fetcher: () => new Promise(() => {}),
    connect: () => ({ close() {}, send() {} }),
    firstSoundMs: 30,
    liveMs: 30,
  });
  await assert.rejects(speak({ text: 'Hello there.', module: 'tann' }), { status: 503 });
});

test('dosing instructions are never spoken', async () => {
  const speak = createGoogleVoice({ env, fetcher: () => assert.fail('must not call Google') });
  await assert.rejects(speak({ text: 'Take 500 mg paracetamol twice daily.', module: 'tann' }), {
    status: 400,
  });
});

test('long replies become at most five lines and quiet clips are raised', () => {
  const text = Array.from({ length: 7 }, (_, i) => `This is spoken line number ${i}.`).join(' ');
  const lines = spokenLines('Hey! ' + text);
  assert.equal(lines.length, 5);
  assert.equal(lines.map((item) => item.line).join(' '), 'Hey! ' + text);
  assert.equal(spokenLines('Oh no. [pause] I am right here with you.').length, 1);
  assert.equal(
    spokenLines('I am right here with you. [pause] Tell me what happened.')[0].pause,
    0.7,
  );
  assert.ok(spokenMatch('Heyyy, tell me!', 'heyyy tell me') === 1);
  assert.ok(spokenMatch('Sure, here is your line', 'Tell me everything') < 0.5);
  const quiet = tone(1, 600);
  assert.ok(Math.abs(levelled(quiet).readInt16LE(60)) > Math.abs(quiet.readInt16LE(60)) * 3);
});

async function turn(module, text, { message, language = 'en-IN', expressiveVoice = true } = {}) {
  let instructions = '';
  const conversations = createConversations({
    expressiveVoice,
    store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
    medicationLookup: async () => [],
    generate: async ({ messages }) => {
      instructions = JSON.stringify(messages);
      return { status: 'complete', text };
    },
  });
  const session = await conversations.start('fixture', {
    module,
    mode: 'temporary',
    profileId: 'profile',
  });
  const reply = await conversations.send(
    'fixture',
    session.id,
    { text: message ?? 'Rohit made fun of me and then fell over himself' },
    { language },
    {},
  );
  return { reply, instructions };
}

test('a voice reply shows plain words and hands the marks to the voice', async () => {
  const marked =
    'Arre wait... [giggle] he fell? Karma, yaar! [gesture:open] [voice: teasing and amused]';
  const { reply, instructions } = await turn('mann', marked);
  assert.equal(reply.text, 'Arre wait... he fell? Karma, yaar!');
  assert.deepEqual(reply.speech, {
    text: 'Arre wait... [giggle] he fell? Karma, yaar!',
    feeling: 'teasing and amused',
  });
  assert.equal(reply.gesture, 'open');
  assert.match(instructions, /\[giggle\]/);
  // Typed chats and a switched-off voice are untouched.
  for (const options of [{ language: 'auto' }, { expressiveVoice: false }]) {
    const other = await turn('mann', 'He fell? Karma, yaar! [gesture:open]', options);
    assert.equal(other.reply.speech, undefined);
    assert.doesNotMatch(other.instructions, /\[giggle\]/);
  }
});

test('danger is always spoken steadily', async () => {
  const { reply } = await turn('mann', 'unused', { message: 'I want to kill myself tonight' });
  assert.equal(reply.status, 'safety_response');
  assert.equal(reply.speech.feeling, seriousFeeling);
  const tagged = await turn('mann', 'Stay with me. [laugh] [danger:emergency] [voice: playful]');
  assert.equal(tagged.reply.speech.feeling, seriousFeeling);
  assert.doesNotMatch(tagged.reply.speech.text, /laugh/);
});

async function server(options) {
  const api = createPreviewApi({
    accounts: null,
    env: { ...env, AYU_PREVIEW_DEMO: 'true', AYU_PREVIEW_SESSION_SECRET: 'a'.repeat(64) },
    ...options,
  });
  const http = createServer(api.handle);
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + http.address().port;
  return {
    perform: (body, consent = '1') =>
      fetch(base + '/api/preview/ayu/speech/perform', {
        method: 'POST',
        headers: {
          Origin: base,
          'Content-Type': 'application/json',
          'X-Ayu-Preview': '1',
          'X-Ayu-Speech-Consent': consent,
        },
        body: JSON.stringify(body),
      }),
    close: () => new Promise((resolve) => (http.closeAllConnections(), http.close(resolve))),
  };
}

test('the route streams sound, needs permission and counts each person per day', async () => {
  const asked = [];
  let count = 0;
  const running = await server({
    sharedLimit: async (bucket, slot) => {
      if (!bucket.startsWith('voice-day:')) return 1;
      assert.ok(slot > Date.now() / 60000);
      return ++count + 19;
    },
    expressiveVoice: async (request) => {
      asked.push(request.allowGoogle);
      return (async function* () {
        yield tone(1);
        yield tone(1);
      })();
    },
  });
  try {
    const body = { module: 'mann', text: 'Hello [giggle] there', feeling: 'warm' };
    const first = await running.perform(body);
    assert.equal(first.status, 200);
    assert.match(first.headers.get('content-type'), /^audio\/l16/);
    assert.equal((await first.arrayBuffer()).byteLength, 96000);
    await (await running.perform(body)).arrayBuffer();
    assert.deepEqual(asked, [true, false]);
    assert.equal((await running.perform(body, '0')).status, 403);
    assert.equal((await running.perform({ ...body, module: 'other' })).status, 400);
  } finally {
    await running.close();
  }
});

test('with the switch off, the route sends the browser to the ordinary voice', async () => {
  const running = await server({
    env: { AYU_PREVIEW_DEMO: 'true', AYU_PREVIEW_SESSION_SECRET: 'a'.repeat(64) },
    sharedLimit: null,
  });
  try {
    assert.equal((await running.perform({ module: 'mann', text: 'Hello' })).status, 503);
  } finally {
    await running.close();
  }
});
