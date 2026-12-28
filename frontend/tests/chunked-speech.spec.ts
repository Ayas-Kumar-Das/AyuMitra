import { expect, test } from '@playwright/test';

test('a long reply plays its opening sentence first and then the rest', async ({ page }) => {
  await page.goto('http://localhost:5178/');
  const result = await page.evaluate(async () => {
    const path = '/src/features/speech/chunked-playback.ts';
    const { splitSpeech, chunkedPlayback } = await import(path);
    const long =
      'Drink plenty of fluids and rest well today. ' + 'This is more detail for you. '.repeat(12);
    const parts = splitSpeech(long);
    const log: string[] = [];
    let finish = () => {};
    const playback = await chunkedPlayback(
      parts,
      async (part: string) => new Blob([part]),
      (audio: Blob, notify: (state: string) => void) => ({
        play: async () => void log.push('play ' + audio.size),
        pause: () => {},
        resume: async () => {},
        stop: () => {},
        ...((finish = () => notify('Finished')), {}),
      }),
      (state: string) => log.push(state),
    );
    await playback.play();
    finish();
    await new Promise((resolve) => setTimeout(resolve, 20));
    finish();
    // A reply with a closing reminder keeps its last sentence, in parts the voice accepts.
    const reminder = splitSpeech(
      'Your signs fit high sugar, so a test helps. ' +
        'This is more detail for you. '.repeat(22) +
        'Show me the report.',
    );
    return { short: splitSpeech('Hello there.').length, parts, log, reminder };
  });
  expect(result.short).toBe(1);
  expect(result.reminder.at(-1)).toMatch(/Show me the report\.$/);
  expect(result.reminder.every((part: string) => part.length <= 600)).toBe(true);
  expect(result.parts[0]).toBe('Drink plenty of fluids and rest well today.');
  expect(result.log).toEqual([
    'play ' + result.parts[0].length,
    'play ' + result.parts[1].length,
    'Finished',
  ]);
});
