/** AyuMann's hidden body-language tag drives the 3D figure and never reaches the user. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { replyGestures, takeReplyGesture } from '../src/conversations/reply-gesture.js';
import { createConversations } from '../src/conversations/conversation-manager.js';
import { ayuMannPersona } from '../src/conversations/prompts/ayumann.js';
import { trimSpokenText } from '../src/speech/sarvam-tts.js';
import { readFileSync } from 'node:fs';

test('gesture tags are removed and only known labels are kept', () => {
  assert.deepEqual(takeReplyGesture('That sounds heavy. [gesture:Reassure]'), {
    text: 'That sounds heavy. ',
    gesture: 'reassure',
  });
  const unknown = takeReplyGesture('Hey there [gesture:dance]');
  assert.equal(unknown.gesture, undefined);
  assert.doesNotMatch(unknown.text, /gesture/);
  assert.equal(takeReplyGesture('No tag here.').gesture, undefined);
  assert.match(ayuMannPersona, /\[gesture:X\]/);
  for (const label of replyGestures) assert.match(ayuMannPersona, new RegExp(`\\b${label}\\b`));
});

test('the 3D figure knows exactly the gesture labels the backend accepts', () => {
  const source = readFileSync(
    new URL('../../frontend/src/features/avatar/avatar-signal.ts', import.meta.url),
    'utf8',
  );
  const list = source.match(/avatarGestures = \[([^\]]*)\]/);
  assert.ok(list, 'avatarGestures list not found');
  const labels = [...list[1].matchAll(/'([a-z]+)'/g)].map((match) => match[1]);
  assert.deepEqual(labels, replyGestures);
});

test('spoken text never reads a hidden tag aloud', () => {
  assert.doesNotMatch(trimSpokenText('I am here with you. [gesture:calm]'), /gesture|\[/);
});

function service(text) {
  return createConversations({
    store: { profile: async () => ({ kind: 'self', details: { age: 30 } }) },
    medicationLookup: async () => [],
    generate: async () => ({ status: 'complete', text }),
  });
}

async function reply(module, text, message = 'I had a long day at work') {
  const conversations = service(text);
  const session = await conversations.start('fixture', {
    module,
    mode: 'temporary',
    profileId: 'profile',
  });
  return conversations.send('fixture', session.id, { text: message }, {}, {});
}

test('AyuMann replies carry the gesture label without the tag in the text', async () => {
  const result = await reply(
    'mann',
    'Long days can really drain you. What made today so heavy? [gesture:think]',
  );
  assert.equal(result.gesture, 'think');
  assert.doesNotMatch(result.text, /gesture/);
});

test('AyuTann replies drop a stray gesture tag and carry no label', async () => {
  const result = await reply(
    'tann',
    'Rest and fluids usually help a mild cold. [gesture:explain]',
    'I have a mild cold with a runny nose since yesterday and want to know how to rest well',
  );
  assert.equal(result.gesture, undefined);
  assert.doesNotMatch(result.text, /gesture/);
});

test('AyuMann safety replies always hold the calm pose', async () => {
  const result = await reply('mann', 'unused [gesture:open]', 'I want to kill myself tonight');
  assert.equal(result.status, 'safety_response');
  assert.equal(result.gesture, 'calm');
});
