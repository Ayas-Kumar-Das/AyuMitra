// Marathi typed in its own script, and letters of another script slipping into a reply.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages, languageFor } from '../src/conversations/model-messages.js';
import { inspectSafety, safetyReply } from '../src/conversations/safety-checks.js';
import { cleanStrayLetters, hasStrayLetters } from '../src/conversations/stray-letters.js';

test('Marathi and Hindi in Devanagari are told apart', () => {
  const marathi = [
    'मला ताप आला आहे',
    'माझं डोकं दुखतंय',
    'माझ्या पोटात दुखत आहे',
    'मला दोन दिवसांपासून खोकला आहे',
    'ताप आला का',
    'मला खूप एकटं वाटतंय',
    'आईला चक्कर येतेय, काय करू',
    'मला झोप येत नाही',
    'घसा दुखतोय आणि सर्दी झाली आहे',
    'माझा उद्या पेपर आहे, खूप टेन्शन आलंय',
  ];
  const hindi = [
    'मुझे बुखार है',
    'मेरे सिर में दर्द हो रहा है',
    'पेट में जलन हो रही है',
    'दो दिन से खांसी है',
    'माँ को चक्कर आ रहे हैं, क्या करूँ',
    'मुझे नींद नहीं आती',
    'कल मेरा पेपर है, बहुत टेंशन है',
    'बुखार',
    'पेशाब में जलन',
    'गले में खराश और जुकाम',
    'डॉक्टर को कब दिखाना चाहिए',
    'हाँ',
    'पता नहीं',
    'कल रात से उल्टी और दस्त',
    'रात को पसीना आता',
    'सीने में जलन',
    'पीरियड्स लेट',
  ];
  for (const text of marathi) assert.equal(languageFor(text, 'auto'), 'mr', text);
  for (const text of hindi) assert.equal(languageFor(text, 'auto'), 'hi', text);
  // Short follow-ups keep Marathi, while a clear Hindi sentence switches back.
  assert.equal(languageFor('हो', 'auto', 'mr'), 'mr');
  assert.equal(languageFor('ताप', 'auto', 'mr'), 'mr');
  assert.equal(languageFor('मुझे अब ठीक लग रहा है', 'auto', 'mr'), 'hi');
  assert.equal(languageFor('ताप', 'auto', 'hi'), 'hi');
});

test('Marathi gets Marathi instructions and readable emergency guidance', () => {
  const system = buildMessages({
    module: 'tann',
    language: 'mr',
    history: [],
    text: 'मला ताप आला आहे',
    context: {},
    maxBytes: 20000,
  })[0].content;
  assert.match(system, /everyday Marathi using Devanagari/);
  assert.match(system, /native Unicode script for Marathi/);
  const emergency = inspectSafety('chest pain and sweating', 30);
  assert.equal(safetyReply(emergency, 'mr'), safetyReply(emergency, 'hi'));
});

test('stray letters are respelled or removed without losing the sentence', () => {
  assert.equal(
    cleanStrayLetters('ನಮ್ಮ身体 ಕಷ್ಟವಾದಾಗ ಜ್ವರ ಬರುವುದು ಸಾಮಾನ್ಯ.', 'kn'),
    'ನಮ್ಮ ಕಷ್ಟವಾದಾಗ ಜ್ವರ ಬರುವುದು ಸಾಮಾನ್ಯ.',
  );
  assert.equal(
    cleanStrayLetters('Ha taap sadharanપણે viral infection mule asu shakto.', 'mr-Latn'),
    'Ha taap sadharanpane viral infection mule asu shakto.',
  );
  assert.equal(
    cleanStrayLetters('हा ताप साधारणપણે व्हायरल infection मुळे असू शकतो.', 'mr'),
    'हा ताप साधारणपणे व्हायरल infection मुळे असू शकतो.',
  );
  assert.equal(
    cleanStrayLetters('Rest karein aur paani piyein 水 (休息).', 'hi-Latn'),
    'Rest karein aur paani piyein.',
  );
});

test('ordinary replies are never changed', () => {
  const unchanged = [
    ['आपको viral infection हो सकता है। 112 पर कॉल करें।', 'hi'],
    ['ଆପଣଙ୍କୁ ଜ୍ୱର (viral fever) ହୋଇଥାଇପାରେ। ORS ପିଅନ୍ତୁ।', 'od'],
    ['மருத்துவரை பார்க்கவும். BP 120/80 – normal.', 'ta'],
    ['A β-blocker slows the heart; 5 µg is tiny. 37 °C 🙂', 'en'],
    ['In Hindi, fever is called बुखार.', 'en'],
    ['Bukhar ko बुखार likhte hain.', 'hi-Latn'],
    ['[urgency:home] ಜ್ವರ [ref:bulk-icmr-1] [choices: ಹೌದು | ಇಲ್ಲ]', 'kn'],
  ];
  for (const [text, language] of unchanged) {
    assert.equal(cleanStrayLetters(text, language), text);
    assert.equal(hasStrayLetters(text, language), false, text);
  }
  // Letters the user wrote, or asked about, may be repeated back.
  assert.equal(
    cleanStrayLetters('身体 means body.', 'en', 'What does 身体 mean?'),
    '身体 means body.',
  );
  assert.equal(
    cleanStrayLetters(
      'Gujarati mein તાવ kehte hain.',
      'hi-Latn',
      'gujarati mein bukhar ko kya kehte hain',
    ),
    'Gujarati mein તાવ kehte hain.',
  );
  // A reply mostly in another script is a different problem and is not chopped up.
  assert.equal(cleanStrayLetters('तुम्हाला ताप आहे', 'kn'), 'तुम्हाला ताप आहे');
});
