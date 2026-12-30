import { expect, test } from '@playwright/test';
// @ts-expect-error The backend is plain JavaScript without type files.
import { inspectSafety } from '../../backend/src/conversations/safety-checks.js';
import {
  earlierTopic,
  generalQuestions,
  starterQuestions,
  topics,
} from '../src/features/chat/starter-questions';

const chat = (...said: string[]) => ({ messages: said.map((text) => ({ role: 'user', text })) });
const asked = (module: 'tann' | 'mann', ...said: string[]) => {
  const found = earlierTopic(module, [chat(...said)]);
  return found < 0 ? '' : topics[module][found].questions[0];
};

test('an earlier chat decides the subject of one question', () => {
  for (const [text, words] of [
    ['mujhe kal se bukhar hai', /fever/],
    ['मुझे बुखार है', /fever/],
    ['ମୋତେ ଜ୍ୱର ହେଉଛି', /fever/],
    ['sar dard ho raha hai', /headache/],
    ['I have a cold', /cough/],
    ['khansi aur zukam', /cough/],
    ['seene mein jalan ho rahi hai', /acidity/],
    ['ମୋ ପେଟ କାଟୁଛି', /stomach/],
    ['my mother is diabetic', /sugar/],
    ['papa ka bp high hai', /blood pressure/],
    ['neend nahi aati', /sleep/],
    ['ghutno mein dard hai', /pain/],
    ['hemoglobin is 9', /iron/],
  ] as const)
    expect(asked('tann', text), text).toMatch(words);
  for (const [text, words] of [
    ['mera exam hai kal', /exam/],
    ['my boss shouted at me', /work/],
    ['I fought with my sister', /conversation/],
    ['bahut akela lagta hai', /friends/],
    ['bahut tension hai', /breathing/],
  ] as const)
    expect(asked('mann', text), text).toMatch(words);
});

test('everyday words and private subjects suggest nothing', () => {
  for (const text of [
    'hi',
    'just timepass',
    'can I have a cold drink?',
    'how much sugar in tea',
    'my period is late',
    'I have fever and I am pregnant',
    'white discharge and itching',
    'मासिक में पेट दर्द',
  ])
    expect(asked('tann', text), text).toBe('');
  for (const text of [
    'I am sad and want to die',
    'my father died, I cry daily',
    'he hits me, I am stressed',
  ])
    expect(asked('mann', text), text).toBe('');
  // The newest usable chat wins, and the last subject in it.
  const newestFirst = [chat('hello'), chat('I have fever', 'also my knee pain'), chat('thyroid')];
  expect(topics.tann[earlierTopic('tann', newestFirst)].questions.join()).toMatch(/back/);
});

test('questions change every time and none sets off an emergency reply', () => {
  for (const module of ['tann', 'mann'] as const) {
    for (const question of [
      ...generalQuestions[module],
      ...topics[module].flatMap(({ questions }) => questions),
    ])
      expect(inspectSafety(question).flags ?? [], question).toEqual([]);
    for (const topic of [-1, ...topics[module].keys()]) {
      let last: string[] = [];
      for (let visit = 0; visit < 40; visit++) {
        const now = starterQuestions(module, topic, last);
        expect(new Set([...now, ...last]).size).toBe(now.length + last.length);
        expect(generalQuestions[module]).toContain(now[0]);
        expect(topics[module][topic]?.questions ?? generalQuestions[module]).toContain(now[1]);
        last = now;
      }
    }
  }
});
