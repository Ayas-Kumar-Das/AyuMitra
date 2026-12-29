// The agreed list of messages that skip, and never skip, the medical library search.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversations } from '../src/conversations/conversation-manager.js';
import { isSmallTalk } from '../src/conversations/small-talk.js';

const statement = 'Drink water and rest.';
const question = 'Is the pain on the right side?';

test('greetings, thanks, goodbyes and chit-chat never need the library', () => {
  for (const text of [
    'hi',
    'hii',
    'hiiii',
    'hello',
    'hey',
    'namaste',
    'namaskar',
    'नमस्ते',
    'ନମସ୍କାର',
    'good morning',
    'good afternoon',
    'good evening',
    'goood night',
    'shubh ratri',
    'thanks',
    'THANKS!!',
    'thank you',
    'thank u so much',
    'thx',
    'ok thanks',
    'dhanyavaad',
    'shukriya',
    'धन्यवाद',
    'ଧନ୍ୟବାଦ',
    'bye',
    'ok bye',
    'see you',
    'take care',
    'alvida',
    'how are you?',
    'kaise ho',
    'aap kaise hain?',
    'kemiti achha',
    'hello ayu',
    'hi doctor',
    'Hello, good morning!',
    'thanks 🙏',
  ]) {
    assert.equal(isSmallTalk(text, statement), true, text);
    assert.equal(isSmallTalk(text, question), true, text);
  }
});

test('ok, praise and friendly emojis count only when the last reply asked nothing', () => {
  for (const text of [
    'ok',
    'okay',
    'theek hai',
    'thik hai',
    'accha',
    'hmm',
    'ठीक है',
    'nice',
    'great',
    'very good',
    'bahut badhiya',
    '👍',
    '🙏',
    '😊',
    '👍🏽',
  ]) {
    assert.equal(isSmallTalk(text, statement), true, text);
    assert.equal(isSmallTalk(text, ''), true, text);
    assert.equal(isSmallTalk(text, question), false, text);
  }
  assert.equal(isSmallTalk('theek hai?', statement), false);
});

test('anything with health details, an answer or doubt is still searched', () => {
  for (const text of [
    'hi, I have fever',
    'good morning, sugar 250 aaya',
    'thanks, but can I eat eggs?',
    'yes',
    'no',
    'haan',
    'nahi',
    'since Monday',
    '2 days',
    'left side',
    "good night but I can't sleep",
    'not good',
    'theek nahi hai',
    'better now',
    'ab theek hoon',
    'no thanks',
    'doctor',
    'hi 101',
    'hello 🤒',
    'bp',
    'what is a normal BP?',
    'thanks fever',
    'ok fever',
    '...',
    '😭',
  ])
    assert.equal(isSmallTalk(text, statement), false, text);
});

test('AyuTann replies to small talk without a search and searches again for health', async () => {
  const searched = [];
  let reply = statement;
  const conversations = createConversations({
    store: {
      profile: async () => ({ id: 'self', kind: 'self', details: { age: 35 } }),
      memories: async () => [],
    },
    generate: async () => ({ text: reply, status: 'complete' }),
    retrieve: async (module, text) => {
      searched.push(text);
      return { status: 'ready', sources: [] };
    },
  });
  const { id } = await conversations.start('account', {
    module: 'tann',
    mode: 'temporary',
    profileId: 'self',
  });
  const send = (text) => conversations.send('account', id, { text }, { externalConsent: true });
  assert.equal((await send('hi')).text, statement);
  await send('ok');
  assert.equal(searched.length, 0);
  await send('what is a normal BP?');
  const afterHealth = searched.length;
  assert.ok(afterHealth > 0);
  reply = question;
  await send('ok thanks');
  assert.equal(searched.length, afterHealth);
  await send('hmm');
  assert.ok(searched.length > afterHealth);
});
