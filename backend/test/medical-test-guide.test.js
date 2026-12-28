// Checks which medical tests AyuTann may name, that big scans stay with a doctor, and that
// spoken answers repeat the names and fasting rule while emergencies never get a test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversations } from '../src/conversations/conversation-manager.js';
import {
  asksAboutTests,
  matchingTests,
  medicalTests,
  testInstruction,
  voiceTestGuide,
} from '../src/knowledge/medical-test-guide.js';
import { hasBlockedReplyContent } from '../src/conversations/reply-validation.js';

const names = (input) =>
  matchingTests(input)
    .map((row) => row.name)
    .join(' | ');

async function ask(turns, { language, age = 30, reply = 'Is it worse at night?' } = {}) {
  const requests = [];
  const service = createConversations({
    store: { profile: async () => ({ id: 'p', kind: 'self', details: { age } }) },
    medicationLookup: async () => [],
    retrieve: async () => ({ status: 'ready', sources: [] }),
    generate: async (request) => {
      requests.push(request);
      return { text: reply, status: 'complete' };
    },
  });
  const session = await service.start('a', { module: 'tann', mode: 'temporary', profileId: 'p' });
  for (const text of turns)
    await service.send('a', session.id, { text }, { language }, { externalConsent: true });
  return requests.at(-1)?.messages[0].content ?? '';
}

test('tests are matched from symptoms, likely causes and names', () => {
  assert.match(names({ text: 'tired all day and my hair is falling, hair fall' }), /CBC.*ferritin/);
  assert.match(names({ text: 'yes', causes: ['iron deficiency anaemia'] }), /CBC.*ferritin/);
  assert.match(names({ text: 'very thirsty and passing urine a lot' }), /fasting.*HbA1c/);
  assert.match(names({ text: 'mujhe bahut thakan rehti hai' }), /CBC/);
  assert.match(names({ text: 'मुझे थकान रहती है' }), /CBC/);
  assert.match(names({ text: 'Should I get an MRI for my headache?' }), /^MRI \|.*BP/);
  assert.doesNotMatch(names({ text: 'no fever, only an itchy patch' }), /temperature|CBC/);
  assert.equal(names({ text: 'itchy patch on my arm' }), '');
  assert.ok(matchingTests({ text: 'fever tired thirst bp thyroid jaundice' }).length <= 5);
});

test('big scans and procedures always go through a doctor', () => {
  for (const name of ['MRI', 'CT scan', 'X-ray', 'endoscopy', 'biopsy', 'treadmill'])
    assert.equal(medicalTests.find((row) => row.name.startsWith(name)).where, 'doctor', name);
  for (const row of medicalTests) {
    assert.ok(row.checks && row.prepare, row.name);
    assert.ok(!hasBlockedReplyContent(row.name + ' ' + row.checks + ' ' + row.prepare), row.name);
  }
});

test('spoken answers repeat the names and the fasting rule; chat invites an upload', () => {
  const tests = matchingTests({ text: 'very thirsty and passing urine a lot' });
  const spoken = testInstruction({ tests, spoken: true });
  assert.match(spoken, /remember the names/);
  assert.match(spoken, /at least 8 hours, plain water is fine/);
  assert.match(spoken, /at most two/);
  // The 8-hour rule belongs to fasting sugar only; other tests keep their own preparation.
  const iron = testInstruction({
    tests: matchingTests({ text: 'hair fall and tired' }),
    spoken: true,
  });
  assert.match(iron, /remember the names/);
  assert.doesNotMatch(iron, /8 hours/);
  assert.match(iron, /never make up fasting hours/);
  assert.match(testInstruction({ tests, asked: true }), /answer that first this turn/);
  const chat = testInstruction({ tests });
  assert.doesNotMatch(chat, /remember the names/);
  assert.match(chat, /upload the report here/);
  assert.match(testInstruction({ tests, child: true }), /never tell them to fast/);
  assert.equal(testInstruction({ tests: [] }), '');
  assert.match(testInstruction({ tests: [], asked: true }), /No checked test matches/);
  assert.match(voiceTestGuide, /HbA1c/);
  assert.ok(asksAboutTests('kaun sa test karwana chahiye'));
  assert.ok(asksAboutTests('कौन सा टेस्ट कराऊं'));
  assert.ok(!asksAboutTests('my stomach hurts'));
});

test('the chat prompt carries matching tests, in voice with a longer limit and recap', async () => {
  const thirsty = 'I have been very thirsty for two weeks and passing urine a lot';
  assert.match(await ask([thirsty]), /HbA1c[\s\S]*upload the report here/);
  const voice = await ask([thirsty], { language: 'en-IN' });
  assert.match(voice, /remember the names/);
  assert.match(voice, /90 when you name a test/);
  assert.match(await ask([thirsty, 'since Monday']), /HbA1c/, 'kept on short follow-ups');
  assert.match(await ask([thirsty], { age: 9 }), /This is for a child/);
});

test('someone who needs a hospital now is never sent for a test first', async () => {
  const urgent = await ask(['I have fever and my neck is stiff, which test should I do?']);
  assert.doesNotMatch(urgent, /Choose only from this checked list|No checked test/);
  const later = await ask(['I feel tired and weak for a week, any test?', 'and more now'], {
    reply: 'Please go to hospital now. [urgency:now]',
  });
  assert.doesNotMatch(later, /Choose only from this checked list/);
});
