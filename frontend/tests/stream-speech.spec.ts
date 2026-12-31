// Checks that a voice still arriving from the server plays, pauses, finishes and stops cleanly.
import { expect, test } from '@playwright/test';

test('a voice plays while it is still arriving and finishes once', async ({ page }) => {
  await page.goto('/');
  await page.mouse.click(5, 5);
  const result = await page.evaluate(async () => {
    const { unlockVoicePlayback } = await import('/src/features/speech/playback.ts' as string);
    const { streamPlayback } = await import('/src/features/speech/stream-playback.ts' as string);
    unlockVoicePlayback();
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // Odd-sized pieces, as a network delivers them.
    const sound = (pieces: number, gap: number) =>
      new ReadableStream<Uint8Array>({
        async start(controller) {
          for (let i = 0; i < pieces; i++) {
            controller.enqueue(new Uint8Array(4801).fill(20));
            await wait(gap);
          }
          controller.close();
        },
      });
    const log: string[] = [];
    let loudest = 0;
    const playback = streamPlayback(
      sound(6, 30),
      (state: string) => log.push(state),
      (level: number) => (loudest = Math.max(loudest, level)),
    );
    await playback.play();
    await wait(200);
    const early = [...log];
    playback.pause();
    await wait(1200);
    const held = [...log];
    await playback.resume();
    await wait(1500);
    const cut: string[] = [];
    const second = streamPlayback(sound(6, 30), (state: string) => cut.push(state));
    await second.play();
    await wait(100);
    second.stop();
    await wait(900);
    return { early, held, log, cut, loudest };
  });
  expect(result.early).toEqual(['Playing']);
  expect(result.held).toEqual(['Playing', 'Paused']);
  expect(result.log).toEqual(['Playing', 'Paused', 'Playing', 'Finished']);
  expect(result.cut).toEqual(['Playing']);
  expect(result.loudest).toBeGreaterThan(0);
});

test('sound marks never show on screen, even half arrived', async ({ page }) => {
  await page.goto('/');
  const shown = await page.evaluate(async () => {
    const { cleanReplyText } = await import('/src/features/chat/reply-references.ts' as string);
    return [
      'Arre wait... [giggle] he fell? [voice: teasing]',
      'Arre wait... [gig',
      'Arre wait... [short pau',
      'Arre wait... [voice: teas',
    ].map(cleanReplyText);
  });
  expect(shown).toEqual(['Arre wait... he fell?', ...Array(3).fill('Arre wait...')]);
});

test('a voice reply uses the expressive voice first and the ordinary voice when it is off', async ({
  page,
}) => {
  const asked: string[] = [];
  await page.route('**/ayu/speech/perform', async (route) => {
    asked.push('perform');
    expect(route.request().postDataJSON()).toEqual({
      module: 'mann',
      text: 'Arre wait... [giggle] he fell?',
      feeling: 'teasing',
      voice: 'feminine',
      languageCode: 'en-IN',
    });
    await route.fulfill(
      asked.length === 1
        ? { contentType: 'audio/l16; rate=24000; channels=1', body: Buffer.alloc(120000, 20) }
        : {
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({ error: { code: 'expressive_voice_unavailable', message: '' } }),
          },
    );
  });
  await page.route('**/ayu/speech/synthesize', async (route) => {
    // The ordinary voice must never be given the marks to read.
    asked.push('synthesize ' + route.request().postDataJSON().text);
    await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/');
  await page.mouse.click(5, 5);
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const rm = await load('/node_modules/.vite/deps/react.js'),
      R = rm.default ?? rm;
    const cm = await load('/node_modules/.vite/deps/react-dom_client.js'),
      { createRoot } = cm.default ?? cm;
    const { ConversationVoice } = await load('/src/features/speech/ConversationVoice.tsx');
    (await load('/src/features/speech/playback.ts')).unlockVoicePlayback();
    const host = document.createElement('div'),
      stage = document.createElement('div');
    document.body.replaceChildren(host, stage);
    const root = createRoot(host);
    (window as any).say = (id: number) =>
      root.render(
        R.createElement(ConversationVoice, {
          stage,
          capability: { enabled: true, stt: true, sarvam: true, edge: false },
          module: 'mann',
          persona: 'feminine',
          consent: true,
          setDraft() {},
          pending: false,
          turn: {
            id,
            reply: {
              text: 'Arre wait... he fell?',
              speech: { text: 'Arre wait... [giggle] he fell?', feeling: 'teasing' },
              language: 'en',
              status: 'complete',
            },
          },
        }),
      );
    (window as any).say(0);
  });
  await expect(page.getByRole('region', { name: 'Voice controls' })).toBeVisible();
  await page.evaluate(() => (window as any).say(1));
  await expect(page.getByText('Speaking…')).toBeVisible();
  await expect(page.getByText('Speaking…')).toBeHidden();
  expect(asked).toEqual(['perform']);
  await page.evaluate(() => (window as any).say(2));
  await expect
    .poll(() => asked)
    .toEqual(['perform', 'perform', 'synthesize Arre wait... he fell?']);
});
