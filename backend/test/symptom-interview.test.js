// Checks AyuTann's question flow: a few easy questions with tap answers, no repeats, and a
// four-part final answer, with the earlier chat always kept ahead of long guideline text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversations } from '../src/conversations/conversation-manager.js';
import {
  interviewInstruction,
  interviewProgress,
  takeChoices,
  tidyFinalAnswer,
} from '../src/conversations/symptom-interview.js';
import { inspectSafety, urgentCareLead } from '../src/conversations/safety-checks.js';

const assistant = (content) => ({ role: 'assistant', content });
const final =
  '**What it looks like:** Most likely acidity.\n\n**What to do now:** Less tea.\n\n**See a doctor if:** It lasts two weeks.\n\n**Test or doctor:** None yet.';

async function chat({ replies, sources = [], language }) {
  const requests = [];
  const service = createConversations({
    store: { profile: async () => ({ id: 'p', kind: 'self', details: { age: 30 } }) },
    medicationLookup: async () => [],
    retrieve: async () => ({ status: 'ready', sources }),
    generate: async (request) => {
      requests.push(request);
      return { text: replies.shift() ?? 'Is it worse at night?', status: 'complete' };
    },
  });
  const session = await service.start('a', { module: 'tann', mode: 'temporary', profileId: 'p' });
  const send = (text) =>
    service.send('a', session.id, { text }, { language }, { externalConsent: true });
  return { send, requests };
}

test('tap answers are cleaned, bounded and offered only beside a question', () => {
  const read = (tag, language = 'en') => takeChoices('What is it like? ' + tag, language);
  assert.deepEqual(read('[choices: Burning | Pricking. | Burning | Not sure]'), {
    text: 'What is it like?',
    choices: ['Burning', 'Pricking', 'Not sure'],
  });
  assert.equal(read('[choices: Jalan | Dard]', 'hinglish').choices.at(-1), 'Pata nahi');
  assert.equal(read('[choices: ଜଳା | ବିନ୍ଧା]', 'od').choices.at(-1), 'ଜାଣିନି');
  // One option is no choice; unsafe or identifying options are dropped.
  assert.equal(read('[choices: Yes]').choices, undefined);
  assert.equal(read('[choices: take 2 tablets | call 9876543210 | Yes]').choices, undefined);
  assert.equal(takeChoices('Rest well. [choices: Yes | No]', 'en').choices, undefined);
  assert.deepEqual(read('[choices: Burn'), { text: 'What is it like?' });
});

test('final answer headings are put on their own bold lines', () => {
  assert.equal(
    tidyFinalAnswer(
      'What it looks like: Acidity. What to do now: Less tea. **See a doctor if**: It stays. Test or doctor: None.',
      'en',
    ),
    '**What it looks like:** Acidity.\n\n**What to do now:** Less tea.\n\n**See a doctor if:** It stays.\n\n**Test or doctor:** None.',
  );
  assert.equal(tidyFinalAnswer(final, 'en'), final);
  assert.equal(tidyFinalAnswer('What to do now: rest.', 'en'), 'What to do now: rest.');
});

test('the interview aims for three or four questions, stops when clear and never traps anyone', () => {
  const asked = (count) => Array.from({ length: count }, (_, i) => 'Question ' + i + '?');
  const turn = (count, options) =>
    interviewInstruction({ asked: asked(count) }, { language: 'en', ...options });
  assert.match(turn(0), /exactly one short question/);
  assert.doesNotMatch(turn(0), /already asked/);
  assert.match(turn(3), /stop asking[\s\S]*\*\*What it looks like:\*\*/);
  assert.match(turn(3), /name both, say which is ahead/);
  assert.match(turn(7), /You have asked enough/);
  assert.match(turn(2), /Never ask about the same sign again/);
  assert.match(turn(1, { language: 'hinglish' }), /\*\*Kya lag raha hai:\*\*/);
  assert.doesNotMatch(turn(3, { spoken: true }), /\*\*/);
  // Someone who needs a hospital is not kept chatting.
  assert.match(turn(2, { serious: true }), /Ask nothing more/);
  assert.doesNotMatch(turn(1, { serious: true }), /Ask nothing more/);

  const progress = interviewProgress([
    assistant('Sounds like acidity. Is it worse after food? [Case notes: causes acidity = likely]'),
    assistant(final),
    assistant('Fever changes this. Do you feel cold too?'),
  ]);
  assert.deepEqual(progress, { asked: ['Do you feel cold too?'], answered: true });
  assert.match(
    interviewInstruction({ asked: [], answered: true }, { language: 'en' }),
    /never write those headings/,
  );
});

test('replies carry choices and earlier questions, and long guidelines never push out the chat', async () => {
  const sources = Array.from({ length: 4 }, (_, i) => ({
    id: 'record-' + i,
    title: 'Guide ' + i,
    excerpt: 'long guideline text '.repeat(250),
  }));
  const { send, requests } = await chat({
    sources,
    replies: [
      'It may be acidity. Have you taken painkillers? [choices: Yes | No]',
      'That fits acidity. Is it worse lying down? [choices: Yes | No]',
      final,
    ],
  });
  const first = await send('I have had burning in my stomach since two days');
  assert.deepEqual(first.choices, ['Yes', 'No', 'Not sure']);
  assert.doesNotMatch(first.text, /choices/);
  await send('no painkillers, lots of tea');
  const last = await send('yes, worse lying down');
  assert.equal(last.choices, undefined);
  const { messages } = requests.at(-1);
  assert.match(messages[0].content, /Have you taken painkillers\?/);
  assert.equal(messages.length, 6, 'both earlier exchanges stay in the request');
  assert.match(messages[0].content, /record-0/);
  assert.ok(Buffer.byteLength(JSON.stringify(messages)) <= 20000);
});

test('fever with a stiff neck is sent to hospital, across turns and languages', () => {
  const check = (text, recent = []) =>
    inspectSafety(
      text,
      30,
      undefined,
      recent.map((content) => ({ role: 'user', content })),
    );
  for (const [text, recent] of [
    ['I also have fever and my neck is stiff'],
    ['my neck feels stiff now', ['I have fever since yesterday']],
    ['bukhar hai aur gardan akad gayi hai'],
    ['बुखार है और गर्दन अकड़ गई है'],
  ]) {
    const safety = check(text, recent);
    assert.ok(safety.flags.includes('fever_stiff_neck'), text);
    assert.match(urgentCareLead(safety, 'en'), /hospital now[\s\S]*112/);
  }
  for (const [text, recent] of [
    ['my neck is stiff after sleeping badly'],
    ['no fever but my neck is stiff'],
    ['fever but no stiff neck'],
    ['thanks', ['fever and stiff neck']],
    ['What does fever with a stiff neck mean?'],
  ])
    assert.ok(!check(text, recent).flags.includes('fever_stiff_neck'), text);
});
