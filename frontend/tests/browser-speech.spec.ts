/** Browser-speech lifecycle checks use deterministic API mocks, never real microphones or providers. */
import { test, expect, type Page } from '@playwright/test';
test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});
async function speechMock(page: Page) {
  await page.addInitScript(() => {
    const state: any = {
      instances: [],
      utterances: [],
      cancelled: 0,
      started: 0,
      aborted: 0,
      stopped: 0,
      paused: 0,
      resumed: 0,
    };
    class Recognition {
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: any;
      onerror: any;
      onend: any;
      active = false;
      constructor() {
        state.instances.push(this);
      }
      start() {
        this.active = true;
        state.started++;
      }
      stop() {
        state.stopped++;
        this.active = false;
        this.onend?.();
      }
      abort() {
        state.aborted++;
        this.active = false;
      }
      emit(text: string, final = true) {
        this.onresult?.({
          resultIndex: 0,
          results: [Object.assign([{ transcript: text }], { isFinal: final })],
        });
        if (final) {
          this.active = false;
          this.onend?.();
        }
      }
      fail(error: string) {
        this.onerror?.({ error });
      }
    }
    class Utterance {
      onstart: any;
      onend: any;
      onerror: any;
      lang = '';
      voice: any;
      constructor(public text: string) {}
    }
    const synthesis = {
      getVoices: () => [
        { name: 'Synthetic Zira', lang: 'en-IN' },
        { name: 'Synthetic Ravi', lang: 'en-IN' },
        { name: 'Synthetic Swara', lang: 'hi-IN' },
        { name: 'Synthetic Madhur', lang: 'hi-IN' },
      ],
      cancel() {
        state.cancelled++;
        state.current = null;
      },
      speak(utterance: any) {
        state.utterances.push(utterance);
        state.current = utterance;
        utterance.onstart?.();
      },
      pause() {
        state.paused++;
      },
      resume() {
        state.resumed++;
      },
    };
    Object.defineProperty(window, 'SpeechRecognition', { value: Recognition, configurable: true });
    Object.defineProperty(window, 'webkitSpeechRecognition', {
      value: Recognition,
      configurable: true,
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: Utterance,
      configurable: true,
    });
    Object.defineProperty(window, 'speechSynthesis', { value: synthesis, configurable: true });
    (window as any).__speech = state;
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
}
async function mockUnavailableCloud(page: Page) {
  await page.route('**/api/preview/ayu/status', async (route) => {
    const response = await route.fetch(),
      status = await response.json();
    await route.fulfill({
      response,
      json: {
        ...status,
        voice: { ...status.voice, stt: false, sttByModule: { tann: false, mann: false } },
      },
    });
  });
}
// Reports cloud transcription as available, so these tests do not depend on a speech key
// being configured on the machine that runs them.
async function mockAvailableCloud(page: Page) {
  await page.route('**/api/preview/ayu/status', async (route) => {
    const response = await route.fetch(),
      status = await response.json();
    await route.fulfill({
      response,
      json: {
        ...status,
        voice: {
          ...status.voice,
          enabled: true,
          stt: true,
          sttByModule: { tann: true, mann: true },
        },
      },
    });
  });
}
async function openChat(page: Page, module = 'tann') {
  await page.goto('http://localhost:5178/' + (module === 'mann' ? 'ayumann' : ''));

  await page.getByRole('button', { name: 'Open text chat', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dictate message', exact: true })).toBeVisible();
}
test('fallback dictation is explicit, editable, handles denial/no-speech and releases recognition', async ({
  page,
}) => {
  await speechMock(page);
  await mockUnavailableCloud(page);
  await openChat(page);
  expect(await page.evaluate(() => (window as any).__speech.started)).toBe(0);
  let messages = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/messages')) messages++;
  });
  await page.getByPlaceholder('Write a message…').fill('Existing draft');
  await page.getByRole('button', { name: 'Dictate message', exact: true }).click();
  expect(await page.evaluate(() => (window as any).__speech.instances.at(-1).continuous)).toBe(
    true,
  );
  await page.evaluate(() =>
    (window as any).__speech.instances.at(-1).emit('interim speech', false),
  );
  await expect(page.getByRole('region', { name: 'Dictation' }).getByRole('button')).toHaveCount(2);
  await page.evaluate(() => (window as any).__speech.instances.at(-1).emit('final speech'));
  await expect(page.getByPlaceholder('Write a message…')).toHaveValue(
    'Existing draft final speech',
  );
  expect(messages).toBe(0);
  for (const [code, copy] of [
    ['not-allowed', 'Microphone permission was not granted.'],
    ['no-speech', 'No speech was heard.'],
  ]) {
    await page.getByRole('button', { name: 'Dictate message', exact: true }).click();
    await page.evaluate((code) => (window as any).__speech.instances.at(-1).fail(code), code);
    await expect(page.getByRole('status').filter({ hasText: copy })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Dictate message', exact: true }).click();
  await page.getByRole('button', { name: 'Stop dictation', exact: true }).click();
  expect(await page.evaluate(() => (window as any).__speech.stopped)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Dictate message', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  expect(
    await page.evaluate(() => (window as any).__speech.instances.some((x: any) => x.active)),
  ).toBe(false);
});
test('continuous Odia dictation retries in English after unsupported language without acquiring another stream', async ({
  page,
}) => {
  await speechMock(page);
  await page.goto('http://localhost:5178/');
  const result = await page.evaluate(async () => {
    const path = '/src/services/browserSpeech.ts';
    const { createBrowserDictation } = await import(path);
    const speech = (window as any).__speech,
      capture = createBrowserDictation(),
      final: string[] = [],
      errors: string[] = [];
    let ended = 0;
    capture.start({
      lang: 'od',
      continuous: true,
      onFinal: (text: string) => final.push(text),
      onError: (message: string) => errors.push(message),
      onEnd: () => {
        ended++;
      },
    });
    const first = speech.instances.at(-1);
    first.fail('language-not-supported');
    first.active = false;
    first.onend();
    const second = speech.instances.at(-1);
    second.onresult({
      resultIndex: 0,
      results: [Object.assign([{ transcript: 'synthetic' }], { isFinal: true })],
    });
    capture.stop();
    return {
      tags: speech.instances.map((item: any) => item.lang),
      continuous: second.continuous,
      final,
      errors,
      ended,
      stopped: speech.stopped,
    };
  });
  expect(result).toEqual({
    tags: ['or-IN', 'en-IN'],
    continuous: true,
    final: ['synthetic'],
    errors: [],
    ended: 1,
    stopped: 1,
  });
});
test.describe('cloud dictation', () => {
  test.beforeEach(async ({ page }) => mockAvailableCloud(page));
  test('prefers a WAV recording to browser recognition and returns an editable draft', async ({
    page,
  }) => {
    await speechMock(page);
    let uploads = 0;
    await page.route('**/api/preview/ayu/speech/transcribe?*', async (route) => {
      const request = route.request(),
        url = new URL(request.url());
      expect(url.searchParams.get('module')).toBe('mann');
      expect(url.searchParams.get('language')).toBe('auto');
      expect(request.headers()['x-ayu-speech-consent']).toBe('1');
      expect(request.headers()['content-type']).toBe('audio/wav');
      expect(request.postDataBuffer()?.subarray(0, 4).toString()).toBe('RIFF');
      uploads++;
      await route.fulfill({ json: { text: 'Synthetic cloud transcript' } });
    });
    await openChat(page, 'mann');
    const draft = page.locator('#chat-draft');
    await draft.fill('Existing draft');
    await page.getByRole('button', { name: 'Dictate message', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause dictation', exact: true })).toBeEnabled();
    await page.waitForTimeout(1200); // A valid WAV needs at least a quarter-second of captured samples.
    await page.getByRole('button', { name: 'Stop and transcribe', exact: true }).click();
    await expect(draft).toHaveValue('Existing draft Synthetic cloud transcript');
    expect(uploads).toBe(1);
    expect(
      await page.evaluate(() => ({
        started: (window as any).__speech.started,
        spoken: (window as any).__speech.utterances.length,
      })),
    ).toEqual({ started: 0, spoken: 0 });
  });

  test('keeps the same WAV recording across input changes and releases replacement tracks', async ({
    page,
  }) => {
    await speechMock(page);
    await page.addInitScript(() => {
      const devices = navigator.mediaDevices;
      const get = devices.getUserMedia.bind(devices);
      const tracks: MediaStreamTrack[] = [];
      let groupId = 'built-in';
      devices.getUserMedia = async (constraints) => {
        const media = await get(constraints);
        tracks.push(...media.getAudioTracks());
        return media;
      };
      devices.enumerateDevices = async () => [
        {
          kind: 'audioinput',
          deviceId: 'default',
          groupId,
          label: groupId,
          toJSON() {
            return {};
          },
        },
      ];
      Object.assign(window, {
        audioTrackStates: () => tracks.map((track) => track.readyState),
        changeDefaultMic: (label: string) => {
          groupId = label;
          devices.dispatchEvent(new Event('devicechange'));
        },
        unplugMic: () => {
          tracks.at(-1)?.stop();
          tracks.at(-1)?.dispatchEvent(new Event('ended'));
        },
      });
    });
    let clips = 0;
    await page.route('**/api/preview/ayu/speech/transcribe?*', async (route) => {
      const wav = route.request().postDataBuffer();
      expect(wav?.subarray(0, 4).toString()).toBe('RIFF');
      expect(wav?.length).toBeGreaterThan(16044);
      clips++;
      await route.fulfill({ json: { text: 'Switched device transcript' } });
    });
    await openChat(page);
    await page.getByRole('button', { name: 'Dictate message', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause dictation', exact: true })).toBeEnabled();
    const states = () => page.evaluate(() => (window as any).audioTrackStates());
    await expect.poll(states).toEqual(['live']);
    await page.evaluate(() => {
      (window as any).changeDefaultMic('Bluetooth profile A');
      (window as any).changeDefaultMic('Bluetooth profile B');
    });
    await expect.poll(states).toEqual(['ended', 'live']);
    await page.evaluate(() => (window as any).unplugMic());
    await expect.poll(states).toEqual(['ended', 'ended', 'live']);
    // Stopping before the new microphone hears anything correctly says "No speech detected",
    // so wait for the wave to move. This also proves the replacement feeds the recording.
    await page.waitForFunction(() =>
      [...document.querySelectorAll<HTMLElement>('.audio-wave i')].some(
        (bar) => Number(/scaleY\(([\d.]+)\)/.exec(bar.style.transform)?.[1]) > 0.121,
      ),
    );
    await page.waitForTimeout(400);
    expect(clips).toBe(0);
    await page.getByRole('button', { name: 'Stop and transcribe', exact: true }).click();
    await expect(page.locator('#chat-draft')).toHaveValue('Switched device transcript');
    expect(clips).toBe(1);
    await page.evaluate(() => (window as any).changeDefaultMic('USB headset'));
    await page.waitForTimeout(350);
    expect(await states()).toEqual(['ended', 'ended', 'ended']);
  });

  test('keeps the Live socket open when a microphone track ends', async ({ page }) => {
    await page.route(/\/node_modules\/\.vite\/deps\/@google_genai\.js(?:\?|$)/, (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: `export class GoogleGenAI {
    live = {connect: ({callbacks}) => new Promise((resolve, reject) => {
     const ws = new WebSocket('wss://generativelanguage.googleapis.com/device-test');
     ws.onerror = reject;
     ws.onclose = callbacks.onclose;
     ws.onmessage = (event) => callbacks.onmessage(JSON.parse(event.data));
     ws.onopen = () => {
      ws.send(JSON.stringify({setup: {}}));
      resolve({sendRealtimeInput: (audio) => ws.send(JSON.stringify({realtimeInput: audio})), close: () => ws.close()});
     };
    })};
   }`,
      }),
    );
    let sockets = 0,
      frames = 0,
      ends = 0;
    const packetBytes: number[] = [];
    let serverMessage: (message: object) => void = () => {};
    await page.routeWebSocket(/generativelanguage\.googleapis\.com/, (socket) => {
      sockets++;
      serverMessage = (message) => socket.send(JSON.stringify(message));
      socket.onMessage((message) => {
        const value = JSON.parse(message.toString());
        if (value.setup) socket.send(JSON.stringify({ setupComplete: {} }));
        if (value.realtimeInput?.audio) {
          frames++;
          packetBytes.push(Buffer.from(value.realtimeInput.audio.data, 'base64').length);
        }
        if (value.realtimeInput?.audioStreamEnd) ends++;
      });
    });
    await page.route('**/api/voice/live-token', (route) => {
      expect(route.request().postDataJSON().language).toBe('auto');
      return route.fulfill({
        json: {
          token: 'auth_tokens/device-fixture',
          session: 'fixture',
          model: 'models/gemini-fixture',
          config: { responseModalities: ['AUDIO'] },
        },
      });
    });
    await page.route('**/api/voice/live-end', (route) => route.fulfill({ json: { ended: true } }));
    await page.goto('http://localhost:5178/');
    await page.evaluate(async () => {
      const devices = navigator.mediaDevices;
      let emit: (rms: number) => void = () => {};
      const Worklet = AudioWorkletNode;
      window.AudioWorkletNode = class extends Worklet {
        constructor(context: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
          super(context, name, options);
          if (name !== 'ayu-pcm-capture') return;
          let handler: ((event: { data: ArrayBuffer }) => void) | null = null;
          Object.defineProperty(this.port, 'onmessage', {
            get: () => handler,
            set: (value) => {
              handler = value;
            },
          });
          emit = (rms) =>
            handler?.({ data: new Int16Array(320).fill(Math.round(rms * 32768)).buffer });
          this.port.addEventListener('message', () => emit(0), { once: true });
          this.port.start();
        }
      };
      const get = devices.getUserMedia.bind(devices),
        tracks: MediaStreamTrack[] = [];
      devices.getUserMedia = async (constraints) => {
        const stream = await get(constraints);
        tracks.push(...stream.getAudioTracks());
        return stream;
      };
      const path = '/src/features/voice/gemini-live-client.ts';
      const { createGeminiLive } = await import(path);
      const audioPath = '/src/services/audio-devices.ts';
      const { primeLiveAudio } = await import(audioPath);
      const connect = AnalyserNode.prototype.connect;
      Reflect.set(window, 'liveUsesDirectOutput', false);
      AnalyserNode.prototype.connect = function (...args: any[]) {
        if (args[0] === this.context.destination) Reflect.set(window, 'liveUsesDirectOutput', true);
        return Reflect.apply(connect, this, args);
      };
      primeLiveAudio('tann');
      const notices: string[] = [],
        states: string[] = [];
      const live = createGeminiLive({
        module: 'tann',
        gender: 'male',
        consent: true,
        onState: (state: string) => states.push(state),
        onProgress: () => {},
        onTurn: () => {},
        onDeviceNotice: (notice: string) => notices.push(notice),
      });
      Object.assign(window, {
        live,
        notices,
        states,
        emitFrames: (rms: number, count: number) => {
          for (let i = 0; i < count; i++) emit(rms);
        },
        trackStates: () => tracks.map((track) => track.readyState),
        unplugLive: () => {
          tracks[0].stop();
          tracks[0].dispatchEvent(new Event('ended'));
        },
      });
      await live.start();
    });
    await expect.poll(() => page.evaluate(() => (window as any).states)).toContain('Listening');
    await expect(page.locator('audio[hidden][autoplay][playsinline]')).toHaveCount(1);
    expect(await page.evaluate(() => Reflect.get(window, 'liveUsesDirectOutput'))).toBe(true);
    await page.evaluate(() => {
      const emit = Reflect.get(window, 'emitFrames');
      emit(0.5, 1);
      emit(0.012, 35);
      emit(0.08, 1);
      emit(0.012, 65);
    });
    await expect.poll(() => ({ frames, ends })).toEqual({ frames: 2, ends: 0 });
    expect(packetBytes).toEqual([9600, 640]);
    await page.evaluate(() => Reflect.get(window, 'emitFrames')(0.012, 120));
    await expect.poll(() => ends).toBe(1);
    const state = () => page.evaluate(() => (window as any).states.at(-1));
    await expect.poll(state).toBe('Thinking');
    await page.evaluate(() => Reflect.get(window, 'emitFrames')(0.08, 1));
    await expect.poll(() => frames).toBe(4);
    await expect.poll(state).toBe('Listening');
    await page.evaluate(() => Reflect.get(window, 'emitFrames')(0.012, 135));
    await expect.poll(() => ends).toBe(2);
    await expect.poll(state).toBe('Thinking');
    await expect.poll(state, { timeout: 8500 }).toBe('Listening');
    serverMessage({
      serverContent: {
        modelTurn: {
          parts: [
            {
              inlineData: {
                mimeType: 'audio/pcm;rate=24000',
                data: Buffer.alloc(48000 * 3).toString('base64'),
              },
            },
          ],
        },
      },
    });
    await expect.poll(state).toBe('Speaking');
    await page.evaluate(() => Reflect.get(window, 'emitFrames')(0.08, 1));
    await expect.poll(() => frames).toBe(6);
    await expect.poll(state).toBe('Listening');
    serverMessage({ serverContent: { interrupted: true } });
    await page.evaluate(() => (window as any).unplugLive());
    await expect
      .poll(() => page.evaluate(() => (window as any).trackStates()))
      .toEqual(['ended', 'live']);
    await expect
      .poll(() => page.evaluate(() => (window as any).notices))
      .toContain('Switched microphone');
    await page.evaluate(() => {
      const emit = Reflect.get(window, 'emitFrames');
      emit(0.012, 20);
      emit(0.08, 1);
    });
    await expect.poll(() => frames).toBe(8);
    await page.evaluate(() => Reflect.get(window, 'emitFrames')(0.012, 120));
    await expect.poll(state).toBe('Thinking');
    serverMessage({ serverContent: { turnComplete: true } });
    await expect.poll(state).toBe('Listening');
    expect(sockets).toBe(1);
    expect(await page.evaluate(() => (window as any).notices)).toContain('Switched microphone');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await expect.poll(state).toBe('Call paused — tap to resume');
    expect(await page.evaluate(() => (window as any).trackStates())).toEqual(['ended', 'ended']);
    await expect(page.locator('audio[hidden][autoplay][playsinline]')).toHaveCount(0);
  });
});

test('the voice gate calibrates noise and ends each speech turn once at its configured delay', async ({
  page,
}) => {
  await page.goto('http://localhost:5178/');
  const result = await page.evaluate(async () => {
    const path = '/src/services/voice-silence.ts';
    const { createVoiceSilenceGate } = await import(path);
    return [2400, 1300].map((delay) => {
      const gate = createVoiceSilenceGate(delay);
      for (let frame = 0; frame < 20; frame++) gate.sample(frame === 4 ? 0.2 : 0.02, 20);
      const noise = gate.sample(0.035, 20).pass;
      const click = gate.sample(0.2, 20).pass;
      gate.sample(0.02, 20);
      const first = gate.sample(0.065, 20).pass;
      const second = gate.sample(0.07, 20).pass;
      // A 40 ms blip alone must not end a turn; real speech lasts at least 350 ms.
      for (let time = 20; time < delay; time += 20) {
        if (gate.sample(0.02, 20).ended) throw new Error('blip ended a turn');
      }
      for (let time = 0; time < 400; time += 20) gate.sample(0.07, 20);
      for (let time = 20; time < delay; time += 20) {
        if (gate.sample(0.02, 20).ended) throw new Error('ended early');
      }
      return {
        noise,
        click,
        first,
        second,
        end: gate.sample(0.02, 20).ended,
        again: gate.sample(0.02, 20).ended,
      };
    });
  });
  const expected = {
    noise: false,
    click: false,
    first: false,
    second: true,
    end: true,
    again: false,
  };
  expect(result).toEqual([expected, expected]);
});

test('recorded turns allow thinking pauses, instant talking, room noise and clicks', async ({
  page,
}) => {
  await page.goto('http://localhost:5178/');
  const ended = await page.evaluate(async () => {
    const { createTurnGate } = await import('/src/services/voice-silence.ts' as string);
    // Returns the second at which the turn ends, for syllable-like speech in a steady room.
    const run = (
      spans: number[][],
      room: (t: number) => number = () => 0.004,
      click: (t: number) => number = () => 0,
    ) => {
      const gate = createTurnGate();
      for (let t = 0; t < 60000; t += 8) {
        const span = spans.find(([from, to]) => t >= from && t < to);
        const voice = span
          ? 0.01 + 0.11 * Math.abs(Math.sin((Math.PI * 4 * (t - span[0])) / 1000))
          : 0;
        const wobble = 1 + 0.12 * Math.sin(t * 1.7);
        if (gate.sample(Math.hypot(voice, room(t), click(t)) * wobble, 8).ended) return t / 1000;
      }
      return null;
    };
    const story = Array.from({ length: 10 }, (_, i) => [1000 + i * 4000, 4300 + i * 4000]);
    return {
      question: run([[1000, 3000]]),
      thinking: run([
        [1000, 3000],
        [5000, 8000],
      ]),
      instant: run([[0, 2500]]),
      instantWithFan: run([[0, 3000]], () => 0.03),
      fanSwitchedOn: run([[1000, 5000]], (t) => (t > 3000 ? 0.04 : 0.004)),
      clicks: run([[1000, 4000]], undefined, (t) => (t > 4000 && t % 1000 < 40 ? 0.1 : 0)),
      story: run(story),
      quiet: run([]),
      fanOnly: run([], () => 0.03),
    };
  });
  const near = (value: number | null, finished: number, extra = 0.4) => {
    expect(value).toBeGreaterThan(finished + 2.3);
    expect(value).toBeLessThan(finished + 2.5 + extra);
  };
  near(ended.question, 3);
  near(ended.thinking, 8);
  near(ended.instant, 2.5);
  near(ended.instantWithFan, 3);
  near(ended.fanSwitchedOn, 5);
  near(ended.clicks, 4, 2.6);
  near(ended.story, 40.3);
  expect(ended.quiet).toBeNull();
  expect(ended.fanOnly).toBeNull();
});

test('resumes Web Audio and resets media playback to the system output after a device change', async ({
  page,
}) => {
  await page.goto('http://localhost:5178/');
  const result = await page.evaluate(async () => {
    const path = '/src/services/audio-devices.ts';
    const { followDefaultAudioOutput } = await import(path);
    const sinks: string[] = [];
    let resumes = 0;
    const stop = followDefaultAudioOutput(
      {
        state: 'suspended',
        resume: async () => {
          resumes++;
        },
      },
      {
        setSinkId: async (id: string) => {
          sinks.push(id);
        },
      },
    );
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    stop();
    navigator.mediaDevices.dispatchEvent(new Event('devicechange'));
    await new Promise((resolve) => setTimeout(resolve, 350));
    return { sinks, resumes };
  });
  expect(result).toEqual({ sinks: [''], resumes: 1 });
});
test('browser call sends normal text, speaks, pauses/resumes, listens again and cancels on close', async ({
  page,
}, info) => {
  await speechMock(page);
  await mockUnavailableCloud(page);
  let sent: any,
    calls = 0;
  await page.route('**/api/preview/ayu/sessions/*/messages', async (route) => {
    calls++;
    sent = route.request().postDataJSON();
    await new Promise((resolve) => setTimeout(resolve, 150));
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        JSON.stringify({
          reply: {
            text: '**Synthetic** reply [ref:fixture].',
            status: 'complete',
            language: 'en',
            evidence: { sources: [], citedIds: [] },
          },
        }) + '\n',
    });
  });
  await openChat(page, 'mann');
  await page.getByRole('button', { name: 'Voice chat', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Listening…' })).toBeVisible();
  await page.evaluate(() =>
    (window as any).__speech.instances.at(-1).emit('A synthetic spoken greeting'),
  );
  await expect.poll(() => sent?.text).toBe('A synthetic spoken greeting');
  expect(sent.externalConsent).toBe(true);
  await expect(page.getByRole('status').filter({ hasText: 'Speaking…' })).toBeVisible();
  expect(calls).toBe(1);
  expect(await page.evaluate(() => (window as any).__speech.utterances.at(-1).text)).toBe(
    'Synthetic reply.',
  );
  await page.getByRole('button', { name: 'Pause playback', exact: true }).click();
  await page.getByRole('button', { name: 'Resume playback', exact: true }).click();
  expect(await page.evaluate(() => (window as any).__speech.resumed)).toBe(1);
  await page.screenshot({ path: info.outputPath('browser-voice-speaking.png') });
  const started = await page.evaluate(() => (window as any).__speech.started);
  await page.evaluate(() => (window as any).__speech.current.onend());
  await expect.poll(() => page.evaluate(() => (window as any).__speech.started)).toBe(started + 1);
  await page.getByRole('button', { name: 'Pause microphone', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Microphone paused' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume microphone', exact: true }).click();
  await page.evaluate(() =>
    (window as any).__speech.instances.at(-1).emit('Another synthetic greeting'),
  );
  await expect(
    page
      .getByRole('region', { name: 'Voice controls' })
      .getByRole('button', { name: 'End voice call' }),
  ).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Speaking…' })).toBeVisible();
  await page.getByRole('button', { name: 'End voice call', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Another synthetic greeting');
  expect(await page.evaluate(() => (window as any).__speech.current)).toBeNull();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  expect(
    await page.evaluate(() => (window as any).__speech.instances.some((x: any) => x.active)),
  ).toBe(false);
  expect(await page.evaluate(() => (window as any).__speech.current)).toBeNull();
});
test('helpers map languages, select voice hints, strip references and settle cancelled playback', async ({
  page,
}) => {
  await speechMock(page);
  await page.goto('http://localhost:5178/');
  const result = await page.evaluate(async () => {
    const path = '/src/services/browserSpeech.ts';
    const speech = await import(path);
    const playback = speech.speakWithBrowserTts('**Hello** [ref:abc]', {
      lang: 'Hindi',
      persona: 'masculine',
    });
    const utterance = (window as any).__speech.current;
    const selected = { lang: utterance.lang, voice: utterance.voice.name, text: utterance.text };
    speech.stopBrowserTts();
    const cancelled = await playback;
    const failed = speech
      .speakWithBrowserTts('Synthetic failed playback')
      .catch((error: Error) => error.message);
    (window as any).__speech.current.onerror({ error: 'synthesis-failed' });
    const error = await failed;
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
    const webkit = speech.isBrowserSttSupported();
    Object.defineProperty(window, 'webkitSpeechRecognition', {
      value: undefined,
      configurable: true,
    });
    return {
      selected,
      result: cancelled,
      languages: ['English', 'Hinglish', 'Hindi', 'Odia'].map(speech.browserSpeechLanguage),
      error,
      webkit,
      unsupported: speech.isBrowserSttSupported(),
    };
  });
  expect(result).toMatchObject({
    selected: { lang: 'hi-IN', voice: 'Synthetic Madhur', text: 'Hello' },
    result: 'cancelled',
    languages: ['en-IN', 'en-IN', 'hi-IN', 'or-IN'],
    webkit: true,
    unsupported: false,
  });
  expect(result.error).toContain('could not play');
});
test('voice ignores silence and reconnects interrupted streams with the same turn ID', async ({
  page,
}) => {
  await speechMock(page);
  await mockUnavailableCloud(page);
  const turnIds: string[] = [];
  await page.route('**/api/preview/ayu/sessions/*/messages', async (route) => {
    turnIds.push(route.request().postDataJSON().turnId);
    await route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        turnIds.length < 3
          ? '{"delta":"Interrupted"}\n'
          : '{"reply":{"text":"Recovered reply.","status":"complete","language":"en"}}\n',
    });
  });
  await openChat(page, 'mann');
  await page.getByRole('button', { name: 'Voice chat', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__speech.started)).toBe(1);
  await page.evaluate(() => (window as any).__speech.instances.at(-1).emit('   '));
  await expect.poll(() => page.evaluate(() => (window as any).__speech.started)).toBe(2);
  await page.evaluate(() => (window as any).__speech.instances.at(-1).fail('network'));
  await expect.poll(() => page.evaluate(() => (window as any).__speech.started)).toBe(3);
  expect(turnIds).toEqual([]);
  await page.evaluate(() =>
    (window as any).__speech.instances.at(-1).emit('Reconnect this spoken turn'),
  );
  await expect(page.getByRole('status').filter({ hasText: 'Speaking…' })).toBeVisible();
  expect(turnIds).toHaveLength(3);
  expect(turnIds[0]).toBeTruthy();
  expect(new Set(turnIds).size).toBe(1);
});
