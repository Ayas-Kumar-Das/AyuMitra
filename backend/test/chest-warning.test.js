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
