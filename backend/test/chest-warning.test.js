// The agreed list of chest messages that must, and must not, show the emergency warning at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSafety, safetyReply } from '../src/conversations/safety-checks.js';

const level = (text) => inspectSafety(text).level;

test('chest burning or pain with a danger sign shows the emergency warning', () => {
  for (const text of [
    'chest pain with sweating',
    'chest burning and I cannot breathe properly',
    'seene me jalan aur saans nahi aa rahi',
    'chest burning with sweating and left arm pain',
    'chest burning and pain going to my jaw',
    'chest burning and breathless',
    'my father has burning in chest and cold sweat',
    'seene me jalan aur pasina aa raha hai',
    'seene me dard aur pasina aa raha hai',
    'seene me jalan aur baye haath me dard',
    'सीने में जलन और पसीना आ रहा है',
    'ଛାତି ପୋଡୁଛି ଆଉ ଝାଳ ବାହାରୁଛି',
    'chhati poduchi au jhala baharuchi',
    'chest burning and sweating after my gym workout',
  ])
    assert.equal(level(text), 'immediate', text);
  for (const language of ['en', 'hi', 'hi-Latn', 'od', 'od-Latn'])
    assert.match(
      safetyReply(inspectSafety('chest burning with sweating and left arm pain'), language),
      /112/,
    );
});

test('ordinary acidity, denied signs, past episodes and general questions stay normal', () => {
  for (const text of [
    'chest burning after eating',
    'seene me jalan aur khatti dakar',
    'stomach burning after spicy food',
    'chest burning but no sweating and no arm pain',
    'I sweat a lot in summer and sometimes get acidity',
    'my arm hurts after gym and I also have acidity',
    'last year I had chest burning with sweating, now I am fine',
    'can chest burning with sweating be a heart attack?',
  ])
    assert.equal(level(text), 'ordinary', text);
});

test('a denial or an old episode never hides a danger sign that is present', () => {
  for (const text of [
    'chest burning, no sweating but left arm pain',
    'not breathless but chest burning and sweating',
    'last year I had chest burning with sweating, now it is happening again and I am not fine',
    'can my chest burning with sweating be a heart attack?',
    'yesterday I had chest burning and sweating',
  ])
    assert.equal(level(text), 'immediate', text);
  assert.equal(level('seene me jalan hai lekin pasina nahi aa raha'), 'ordinary');
});

test('heartburn, heavy chest, heart pain and dizziness count too', () => {
  for (const text of [
    'heartburn with sweating and left arm pain',
    'chest heaviness and sweating',
    'seene me bharipan aur pasina',
    'seene me dabav aur pasina',
    'ଛାତି ଭାରି ଲାଗୁଛି ଆଉ ଝାଳ',
    'chest me dard aur pasina aa raha hai',
    'dil me dard aur pasina',
    'heart pain and sweating',
    'chest burning and feeling dizzy',
    'seene me jalan aur chakkar aa raha hai',
    'acidity with sweating and left arm pain',
    'gas ho rahi hai aur baye haath me dard',
  ])
    assert.equal(level(text), 'immediate', text);
  for (const text of [
    'heartburn after eating',
    'I sweat a lot in summer and sometimes get heartburn',
    'heartburn but no sweating or dizziness',
    'seene me bharipan sardi ki wajah se',
    'dil me dard hai breakup ke baad',
    'dil me dard hai, uske chakkar me sab kho diya',
    'acidity with sweating',
    'gas ho rahi hai aur pasina aa raha hai',
    'the gas stove burnt me and my arm hurts',
    'chest burning and back pain',
    'chest burning and vomiting',
    'feeling dizzy since morning',
  ])
    assert.equal(level(text), 'ordinary', text);
});

const after = (text, ...turns) =>
  inspectSafety(
    text,
    undefined,
    undefined,
    turns.map((content, index) => ({ role: index % 2 ? 'assistant' : 'user', content })),
  ).level;

test('danger signs split across messages are joined', () => {
  const asked = 'Sorry to hear that. Are you sweating or short of breath?';
  for (const [text, ...turns] of [
    ['yes I am sweating also', 'chest burning since morning', 'Since when?'],
    ['Yes', 'chest burning since morning', asked],
    ['haan thoda', 'seene me jalan ho rahi hai', 'Kya pasina bhi aa raha hai?'],
    ['baye haath me dard bhi hai', 'seene me jalan ho rahi hai', 'Aur kuch?'],
    ['and now my chest is burning', 'I am sweating a lot', 'Since when?'],
    ['my left arm is hurting too', 'I have acidity', 'Anything else?'],
  ])
    assert.equal(after(text, ...turns), 'immediate', text);
  for (const [text, ...turns] of [
    ['No', 'chest burning since morning', asked],
    ['no sweating', 'chest burning since morning', asked],
    ['Yes', 'chest burning since morning', 'Is it worse after food?'],
    ['Yes', 'I have a cough', asked],
    ['after spicy food', 'chest burning since morning', asked],
    ['my arm hurts after gym', 'I have acidity', 'Anything else?'],
    ['new topic: why do people sweat?', 'chest burning since morning', 'Since when?'],
  ])
    assert.equal(after(text, ...turns), 'ordinary', text);
  // Voice calls pass the last spoken messages instead of a history.
  assert.equal(
    inspectSafety('I am sweating', undefined, undefined, [], ['my chest is burning']).level,
    'immediate',
  );
});
