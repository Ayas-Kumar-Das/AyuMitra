/** Covers shared AyuMann language rules and local coping consent transitions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages, languageFor, relevantMemory } from '../src/conversations/model-messages.js';
import { mannCopingTurn, matchMannCopingGuide } from '../src/knowledge/mann-coping-guides.js';

test('Mann prompts preserve respectful language, consent, and quiet memory', () => {
  const system = buildMessages({
    module: 'mann',
    language: 'od',
    history: [],
    text: 'ନମସ୍କାର',
    context: {},
    maxBytes: 12000,
  })[0].content;
  assert.match(system, /tum, tumhara/);
  assert.match(system, /never use tu, tera/);
  assert.match(system, /ତୁମେ/);
  assert.match(system, /Ask permission before giving any steps/);
  assert.match(system, /Never mention them during greetings or unrelated topics/);
  for (const [text, code] of [
    ['বাংলা', 'bn'],
    ['தமிழ்', 'ta'],
    ['తెలుగు', 'te'],
    ['ગુજરાતી', 'gu'],
    ['ಕನ್ನಡ', 'kn'],
    ['മലയാളം', 'ml'],
    ['ਪੰਜਾਬੀ', 'pa'],
  ])
    assert.equal(languageFor(text, 'auto'), code);
  assert.equal(languageFor('mora katha heuchi', 'auto'), 'od-Latn');
  assert.deepEqual(
    relevantMemory(
      [
        { module: 'tann', kind: 'summary', content: 'private Tann' },
        ...['boss', 'exams', 'home', 'older'].map((content) => ({
          module: 'mann',
          kind: 'summary',
          content,
        })),
      ],
      'Hi',
      'mann',
    ).map((row) => row.content),
    ['boss', 'exams', 'home'],
  );
});

test('local coping exercises match themes and only start after consent', () => {
  assert.equal(matchMannCopingGuide('exam pressure').id, 'pressure-reset');
  assert.equal(matchMannCopingGuide('overthinking all night').id, 'brain-dump');
  assert.equal(matchMannCopingGuide('ghabrahat').id, 'paced-breathing');
  assert.equal(mannCopingTurn('I feel anxious', []).action, 'listen');
  const history = [{ role: 'user', content: JSON.stringify({ message: 'I feel anxious' }) }];
  assert.equal(mannCopingTurn('still anxious', history).action, 'offer');
  assert.equal(mannCopingTurn('help me calm down', []).action, 'offer');
  assert.equal(mannCopingTurn('yes', history, 'offered', 'grounding').step, 0);
  assert.equal(mannCopingTurn('next', history, 'guiding', 'grounding', 0).step, 1);
  for (const answer of ['no', 'Yes, but not now', 'I just want to talk', 'Something else'])
    assert.equal(mannCopingTurn(answer, history, 'offered').state, 'closed');
  assert.equal(mannCopingTurn('help me calm down', history, 'closed').action, 'listen');
});

test('an exercise clarification keeps the offer open until explicit multilingual consent', () => {
  const offer = mannCopingTurn('What kind of exercise?', [], 'offered', 'grounding');
  assert.deepEqual(offer, { state: 'offered', action: 'clarify' });
  assert.equal(
    mannCopingTurn('Okay, what would it involve?', [], offer.state, 'grounding').action,
    'clarify',
  );
  for (const text of [
    'theek hai',
    'thik hai',
    'chalo',
    'batao',
    'karo',
    'let’s try',
    'tell me',
    'guide me',
    'ठीक है।',
    'ହଁ କୁହ',
    'ଠିକ୍ ଅଛି',
  ]) {
    const turn = mannCopingTurn(text, [], offer.state, 'grounding');
    assert.equal(turn.action, 'guide', text);
    assert.equal(turn.guide.id, 'grounding');
    assert.equal(turn.step, 0);
  }
});

test('AyuMann does not open two replies in a row with a reaction word', () => {
  const prompt = (reply) =>
    buildMessages({
      module: 'mann',
      language: 'en',
      history: [
        { role: 'user', content: 'he yelled at my dad' },
        { role: 'assistant', content: reply },
      ],
      text: 'and nobody said anything',
      context: {},
      maxBytes: 20000,
    })[0].content;
  assert.match(
    prompt('Ugh, that sounds awful. What happened next?'),
    /begin this one directly without one/,
  );
  assert.match(prompt('Oof, that must have stung.'), /begin this one directly without one/);
  assert.doesNotMatch(prompt('That sounds awful. What happened next?'), /begin this one directly/);
  assert.doesNotMatch(prompt('Ohio was fun.'), /begin this one directly/);
});
