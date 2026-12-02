import { expect, test } from '@playwright/test';

const panel = '/?speech-test=1';
const token = 'synthetic_fixture_token_1234567890';
test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

function testAudio(seconds = 4) {
  const samples = Buffer.alloc(44 + 32000 * seconds);
  samples.write('RIFF', 0);
  samples.writeUInt32LE(samples.length - 8, 4);
  samples.write('WAVEfmt ', 8);
  samples.writeUInt32LE(16, 16);
  samples.writeUInt16LE(1, 20);
  samples.writeUInt16LE(1, 22);
  samples.writeUInt32LE(16000, 24);
  samples.writeUInt32LE(32000, 28);
  samples.writeUInt16LE(2, 32);
  samples.writeUInt16LE(16, 34);
  samples.write('data', 36);
  samples.writeUInt32LE(samples.length - 44, 40);
  return samples;
}

test('mic denial is recoverable and closing the panel preserves the landing scene', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let calls = 0;
    Object.defineProperty(window, 'testMicCalls', { get: () => calls });
    navigator.mediaDevices.getUserMedia = async () => {
      calls++;
      throw new DOMException('denied', 'NotAllowedError');
    };
  });
  await page.goto(panel);
  const dialog = page.getByRole('dialog', { name: 'Speech test' });
  await expect(dialog).toBeVisible();
  const status = await page.evaluate(async (testToken) => {
    const response = await fetch('/api/dev/speech/status', {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + testToken },
    });
    return { status: response.status, result: await response.json() };
  }, token);
  expect(status).toMatchObject({ status: 200, result: { stt: { configured: false } } });
  const provider = await page.evaluate(async (testToken) => {
    const response = await fetch('/api/dev/speech/synthesize', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + testToken,
        'Content-Type': 'application/json',
        'X-Ayu-Synthetic': 'true',
      },
      body: JSON.stringify({ text: 'The blue kite', locale: 'en-IN', voice: 'feminine' }),
    });
    return { status: response.status, result: await response.json() };
  }, token);
  expect(provider).toMatchObject({ status: 503, result: { error: { code: 'tts_unavailable' } } });
  expect(await page.evaluate(() => Reflect.get(window, 'testMicCalls'))).toBe(0);
  await dialog.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Microphone permission was denied');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tap to Speak' })).toBeDisabled();
});

test.describe('synthetic microphone', () => {
  test('captures a short WAV, transcribes only on request, and releases microphone tracks', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['microphone']);
    await page.addInitScript(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      const tracks: MediaStreamTrack[] = [];
      Object.defineProperty(window, 'testTrackStates', {
        get: () => tracks.map((track) => track.readyState),
      });
      navigator.mediaDevices.getUserMedia = async (...args) => {
        const stream = await original(...args);
        tracks.push(...stream.getTracks());
        return stream;
      };
    });
    let sent = 0;
    await page.route('**/api/dev/speech/transcribe?*', async (route) => {
      sent++;
      const request = route.request();
      const audio = request.postDataBuffer();
      expect(audio?.subarray(0, 4).toString()).toBe('RIFF');
      expect(audio?.length).toBeGreaterThan(8044);
      expect(request.headers()['x-ayu-synthetic']).toBe('true');
      if (sent === 1) {
        expect(request.url()).toContain('language=hi');
        await route.fulfill({
          json: { text: 'नीली पतंग', language: 'hi', model: 'fixture-whisper', latencyMs: 7 },
        });
      } else if (sent === 2) {
        expect(request.url()).toContain('language=en');
        await route.fulfill({
          json: { text: 'Blue kite', language: 'en', model: 'fixture-whisper', latencyMs: 7 },
        });
      } else if (sent === 3) {
        expect(request.url()).toContain('language=auto');
        await route.fulfill({
          json: {
            text: 'मैंने a blue kite उड़ाई।',
            language: 'hi',
            model: 'fixture-whisper',
            latencyMs: 7,
          },
        });
      } else {
        expect(request.url()).toContain('language=auto');
        await route.fulfill({
          status: 429,
          json: { error: { message: 'Groq speech quota is exhausted.' } },
        });
      }
    });
    await page.goto(panel);
    const dialog = page.getByRole('dialog', { name: 'Speech test' });
    await dialog.getByLabel('Local speech test token').fill(token);
    await dialog.getByLabel('I’m using only synthetic test material.').check();
    await dialog.getByLabel('Recording language').selectOption('hi');
    await dialog.getByRole('button', { name: 'Record', exact: true }).click();
    await expect(dialog.getByText('Recording', { exact: true })).toBeVisible();
    // Wait for enough Web Audio render frames to pass the minimum capture duration.
    await page.waitForTimeout(1200);
    await dialog.getByRole('button', { name: 'Stop recording' }).click();
    await expect(dialog.getByText('Recording ready')).toBeVisible();
    expect(sent).toBe(0);
    expect(await page.evaluate(() => Reflect.get(window, 'testTrackStates'))).toEqual(['ended']);
    await dialog.getByRole('button', { name: 'Transcribe' }).click();
    await expect(dialog.getByLabel('Editable transcript')).toHaveValue('नीली पतंग');
    await dialog.getByLabel('Editable transcript').fill('Edited fixture');
    await expect(dialog.getByLabel('Editable transcript')).toHaveValue('Edited fixture');
    await dialog.getByLabel('Recording language').selectOption('en');
    await dialog.getByRole('button', { name: 'Transcribe' }).click();
    await expect(dialog.getByLabel('Editable transcript')).toHaveValue('Blue kite');
    await dialog.getByLabel('Recording language').selectOption('auto');
    await dialog.getByRole('button', { name: 'Transcribe' }).click();
    await expect(dialog.getByLabel('Editable transcript')).toHaveValue('मैंने a blue kite उड़ाई।');
    await dialog.getByRole('button', { name: 'Transcribe' }).click();
    await expect(dialog.getByRole('alert')).toContainText('quota is exhausted');
    await dialog.getByRole('button', { name: 'Record', exact: true }).click();
    await expect(dialog.getByText('Recording', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => Reflect.get(window, 'testTrackStates')))
      .toEqual(['ended', 'ended']);
  });
});

test('selects Edge voices, plays fixture audio, resumes the same audio and handles unavailability', async ({
  page,
}) => {
  let calls = 0;
  await page.route('**/api/dev/speech/synthesize', async (route) => {
    calls++;
    expect(route.request().postDataJSON()).toMatchObject({
      locale: 'hi-IN',
      voice: calls === 1 ? 'masculine' : 'feminine',
    });
    if (calls === 1) {
      await route.fulfill({
        body: testAudio(),
        contentType: 'audio/wav',
        headers: { 'X-Speech-Latency-Ms': '9' },
      });
    } else {
      await route.fulfill({
        status: 503,
        json: { error: { message: 'Edge TTS is unavailable. Try browser playback.' } },
      });
    }
  });
  await page.addInitScript(() => {
    window.Audio = new Proxy(window.Audio, {
      construct(Audio, args) {
        const audio = new Audio(args[0]);
        Object.defineProperty(window, 'testAudioPosition', {
          configurable: true,
          get: () => audio.currentTime,
        });
        return audio;
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(panel);
  const dialog = page.getByRole('dialog', { name: 'Speech test' });
  await dialog.getByLabel('Local speech test token').fill(token);
  await dialog.getByLabel('I’m using only synthetic test material.').check();
  await dialog.getByLabel('Speech engine').selectOption('edge');
  await dialog.getByLabel('Voice language').selectOption('hi-IN');
  await dialog.getByLabel('Voice style').selectOption('masculine');
  await dialog.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(dialog.getByText(/Playing · \d+ ms to playback · 9 ms synthesis/)).toBeVisible();
  console.log('Fixture playback timing', await dialog.getByText(/^Playing ·/).textContent());
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, 'testAudioPosition')))
    .toBeGreaterThan(0.15);
  await dialog.getByRole('button', { name: 'Pause', exact: true }).click();
  const paused = await page.evaluate(() => Reflect.get(window, 'testAudioPosition'));
  await expect(dialog.getByText(/^Paused/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, 'testAudioPosition')))
    .toBeGreaterThan(paused);
  await dialog.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(dialog.getByText(/^Stopped/)).toBeVisible();
  expect(calls).toBe(1);
  await dialog.getByLabel('Voice style').selectOption('feminine');
  await dialog.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Edge TTS is unavailable');
});

test('Sarvam reply playback uses the cloud endpoint and falls back to a browser voice', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/api/dev/ayu/speech/synthesize', async (route) => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body.module).toBe('mann');
    expect(body.voice).toBe('masculine');
    expect(route.request().headers()['x-ayu-speech-consent']).toBe('1');
    await route.fulfill({
      status: requests === 1 ? 200 : 503,
      contentType: requests === 1 ? 'audio/wav' : 'application/json',
      body:
        requests === 1
          ? testAudio(1)
          : JSON.stringify({ error: { code: 'tts_unavailable', message: 'Synthetic outage' } }),
    });
  });
  await page.goto('/');
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const rm = await load('/node_modules/.vite/deps/react.js'),
      R = rm.default ?? rm;
    const cm = await load('/node_modules/.vite/deps/react-dom_client.js'),
      { createRoot } = cm.default ?? cm;
    const { ConversationVoice } = await load('/src/features/speech/ConversationVoice.tsx');
    (window as any).cloudAudioPlays = 0;
    (window as any).browserAudioPlays = 0;
    HTMLMediaElement.prototype.play = async function () {
      (window as any).cloudAudioPlays++;
      if ((window as any).cloudAudioPlays === 1)
        throw new DOMException('Autoplay blocked', 'NotAllowedError');
      this.dispatchEvent(new Event('playing'));
    };
    HTMLMediaElement.prototype.pause = function () {};
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ name: 'Synthetic voice', lang: 'en-IN', localService: true }],
        speak: (utterance: any) => {
          (window as any).browserAudioPlays++;
          utterance.onstart?.();
        },
        cancel() {},
        paused: false,
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: class {
        constructor(public text: string) {}
      },
    });
    // The full voice view draws into a stage element that the chat normally provides.
    const host = document.createElement('div'),
      stage = document.createElement('div');
    document.body.replaceChildren(host, stage);
    const root = createRoot(host);
    (window as any).renderSarvamReply = (id: number) =>
      root.render(
        R.createElement(ConversationVoice, {
          stage,
          capability: {
            enabled: true,
            stt: false,
            sarvam: true,
            edge: false,
            browserPlayback: true,
          },
          module: 'mann',
          persona: 'masculine',
          consent: true,
          setDraft() {},
          pending: false,
          turn: {
            id,
            reply: { text: 'Synthetic complete reply.', language: 'en', status: 'complete' },
          },
        }),
      );
    (window as any).renderSarvamReply(0);
  });
  await expect(page.getByRole('region', { name: 'Voice controls' })).toBeVisible();
  await page.evaluate(() => (window as any).renderSarvamReply(1));
  await expect(page.getByRole('button', { name: 'Play Reply', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play Reply', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).cloudAudioPlays)).toBe(2);
  await page.evaluate(() => (window as any).renderSarvamReply(2));
  await expect.poll(() => page.evaluate(() => (window as any).browserAudioPlays)).toBe(1);
  expect(requests).toBe(2);
});

test('regional dictation fills the draft with no automatic chat send or TTS', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['microphone']);
  let transcripts = 0,
    synthesis = 0;
  await page.route('**/api/dev/ayu/speech/transcribe?*', async (route) => {
    transcripts++;
    await route.fulfill({
      json: {
        transcript: 'ଆଜି ସକାଳୁ ତଣ୍ଟି ପୋଡ଼ୁଛି',
        text: 'ଆଜି ସକାଳୁ ତଣ୍ଟି ପୋଡ଼ୁଛି',
        languageCode: 'od-IN',
      },
    });
  });
  await page.route('**/api/dev/ayu/speech/synthesize', async (route) => {
    synthesis++;
    await route.fulfill({ status: 503 });
  });
  await page.goto('/');
  await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const rm = await load('/node_modules/.vite/deps/react.js'),
      R = rm.default ?? rm;
    const cm = await load('/node_modules/.vite/deps/react-dom_client.js'),
      { createRoot } = cm.default ?? cm;
    const { ConversationVoice } = await load('/src/features/speech/ConversationVoice.tsx');
    (window as any).chatSends = 0;
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    createRoot(host).render(
      R.createElement(
        'div',
        null,
        R.createElement('input', { id: 'chat-draft', defaultValue: '' }),
        R.createElement(ConversationVoice, {
          compact: true,
          capability: { enabled: true, stt: true, sarvam: true, edge: false },
          module: 'tann',
          persona: 'masculine',
          consent: true,
          pending: false,
          language: 'auto',
          setDraft(text: string) {
            (document.querySelector('#chat-draft') as HTMLInputElement).value = text;
          },
          onDetectedLanguage(code: string) {
            (window as any).detectedLanguage = code;
          },
          onTranscript: async () => {
            (window as any).chatSends++;
            return true;
          },
        }),
      ),
    );
  });
  await expect(page.getByRole('button', { name: 'Pause dictation', exact: true })).toBeEnabled();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Stop and transcribe', exact: true }).click();
  await expect(page.locator('#chat-draft')).toHaveValue('ଆଜି ସକାଳୁ ତଣ୍ଟି ପୋଡ଼ୁଛି');
  expect(transcripts).toBe(1);
  expect(synthesis).toBe(0);
  expect(await page.evaluate(() => (window as any).chatSends)).toBe(0);
  expect(await page.evaluate(() => (window as any).detectedLanguage)).toBe('od-IN');
});

test('reusable speech audio keeps one metering graph across turns and stops animation cleanly', async ({
  page,
}) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { mediaPlayback } = await load('/src/features/speech/playback.ts');
    let sources = 0,
      closed = 0,
      suspended = 0,
      resumes = 0;
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: class {
        destination = {};
        state = 'running';
        createAnalyser() {
          return {
            fftSize: 256,
            connect() {},
            getByteTimeDomainData(samples: Uint8Array) {
              samples.fill(150);
            },
          };
        }
        createMediaElementSource() {
          sources++;
          return { connect() {} };
        }
        async resume() {
          resumes++;
        }
        async suspend() {
          suspended++;
        }
        async close() {
          closed++;
        }
      },
    });
    const audio = new Audio();
    let paused = false;
    Object.defineProperty(audio, 'paused', { get: () => paused });
    audio.play = async () => {
      paused = false;
      audio.dispatchEvent(new Event('playing'));
    };
    audio.pause = () => {
      paused = true;
      audio.dispatchEvent(new Event('pause'));
    };
    audio.load = () => {};
    const levels: number[] = [];
    const blob = new Blob(['synthetic'], { type: 'audio/mpeg' });
    for (let i = 0; i < 2; i++) {
      const player = mediaPlayback(
        blob,
        () => {},
        () => {},
        (level: number) => levels.push(level),
        audio,
      );
      await player.play();
      await new Promise((resolve) => setTimeout(resolve, 65));
      player.stop();
    }
    const samplesAfterStop = levels.length;
    await new Promise((resolve) => setTimeout(resolve, 50));
    return {
      sources,
      closed,
      suspended,
      resumes,
      peak: Math.max(...levels),
      last: levels.at(-1),
      samplesAfterStop,
      samplesFinally: levels.length,
    };
  });
  expect(result.sources).toBe(1);
  expect(result.closed).toBe(0);
  expect(result.suspended).toBe(2);
  expect(result.resumes).toBeGreaterThanOrEqual(2);
  expect(result.peak).toBeGreaterThan(0);
  expect(result.last).toBe(0);
  expect(result.samplesFinally).toBe(result.samplesAfterStop);
});
