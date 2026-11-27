// Follows system audio devices while a recording or playback is active. A microphone
// replacement keeps the same processing node, so the caller keeps its frames and connection.

export const voiceCaptureConstraints: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
};

export function createLiveAudioOutput(context: AudioContext, source: AudioNode) {
  const destination = context.createMediaStreamDestination();
  const element = document.createElement('audio');
  element.hidden = true;
  element.autoplay = true;
  element.setAttribute('playsinline', '');
  element.srcObject = destination.stream;
  document.body.append(element);
  source.connect(destination);
  let closed = false;
  let direct = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let playbackAttempt = 0;

  async function play() {
    const attempt = ++playbackAttempt;
    try {
      await element.play();
      if (!closed && direct && attempt === playbackAttempt) {
        source.disconnect(context.destination);
        source.connect(destination);
        direct = false;
      }
    } catch {
      // If autoplay is blocked, keep the already unlocked Web Audio path audible.
      if (!closed && !direct && attempt === playbackAttempt) {
        source.disconnect(destination);
        source.connect(context.destination);
        direct = true;
      }
    }
  }
  async function resume() {
    if (closed) return;
    void play();
    await context.resume().catch(() => {});
  }
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void element.setSinkId?.('').catch(() => {});
      void resume();
    }, 350);
  }
  const unwatch = watchAudioDevices(refresh, 0);
  const stopWatchingContext = followDefaultAudioOutput(context);
  // Attempt to unlock playback immediately, before requesting the microphone.
  void play();
  return {
    resume,
    refresh,
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      unwatch();
      stopWatchingContext();
      element.pause();
      element.srcObject = null;
      destination.stream.getTracks().forEach((track) => track.stop());
      source.disconnect();
      element.remove();
    },
  };
}

function openLiveAudio() {
  const context = new AudioContext();
  try {
    const meter = context.createAnalyser();
    const output = createLiveAudioOutput(context, meter);
    return { context, meter, output };
  } catch (error) {
    void context.close().catch(() => {});
    throw error;
  }
}

let prepared:
  | {
      module: string;
      audio: ReturnType<typeof openLiveAudio>;
      timer: ReturnType<typeof setTimeout>;
    }
  | undefined;

function discardPreparedLiveAudio() {
  if (!prepared) return;
  clearTimeout(prepared.timer);
  prepared.audio.output.close();
  void prepared.audio.context.close().catch(() => {});
  prepared = undefined;
}

// Prime the element in the click handler because opening a chat can require a network round trip.
export function primeLiveAudio(module: string) {
  discardPreparedLiveAudio();
  try {
    const audio = openLiveAudio();
    prepared = { module, audio, timer: setTimeout(discardPreparedLiveAudio, 15000) };
    void audio.context.resume().catch(() => {});
  } catch {
    // Live startup reports audio errors if it also cannot create the output.
  }
}

export function takeLiveAudio(module: string) {
  if (prepared?.module !== module) return openLiveAudio();
  const { audio, timer } = prepared;
  clearTimeout(timer);
  prepared = undefined;
  return audio;
}

export function watchAudioDevices(update: () => void, delay = 300) {
  const devices = navigator.mediaDevices;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(update, delay);
  };
  devices?.addEventListener?.('devicechange', changed);
  return () => {
    clearTimeout(timer);
    devices?.removeEventListener?.('devicechange', changed);
  };
}

export function followDefaultAudioOutput(
  context?: AudioContext,
  audio?: HTMLAudioElement,
) {
  function resumeContext() {
    if (context && context.state !== 'running' && context.state !== 'closed') {
      void context.resume().catch(() => {});
    }
  }
  let hasPlayed = context?.state === 'running';
  const stateChanged = () => {
    if (context?.state === 'running') hasPlayed = true;
    else if (hasPlayed) resumeContext();
  };
  context?.addEventListener?.('statechange', stateChanged);
  const stopWatching = watchAudioDevices(() => {
    // Web Audio is already connected to the default destination. Media elements
    // can reset an explicit output selection on browsers that expose this method.
    void audio?.setSinkId?.('').catch(() => {});
    resumeContext();
  });
  return () => {
    stopWatching();
    context?.removeEventListener?.('statechange', stateChanged);
  };
}

export async function defaultAudioInput() {
  try {
    const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
      ({ kind }) => kind === 'audioinput',
    );
    const device = inputs.find(({ deviceId }) => deviceId === 'default') ?? inputs[0];
    return device
      ? JSON.stringify([device.deviceId, device.groupId, device.label])
      : undefined;
  } catch {
    return undefined;
  }
}

export function createMicrophoneInput(
  context: AudioContext,
  constraints: MediaTrackConstraints,
  signal: AbortSignal,
  onNotice?: (message: string) => void,
) {
  const devices = navigator.mediaDevices;
  let current: { stream: MediaStream; source: MediaStreamAudioSourceNode } | undefined;
  let destination: AudioNode | undefined;
  let defaultInput: string | undefined;
  let enabled = true;
  let closed = false;
  let changing = false;
  let checkAgain = false;
  let unwatch: (() => void) | undefined;

  function release(input: NonNullable<typeof current>) {
    input.source.disconnect();
    for (const track of input.stream.getTracks()) {
      track.removeEventListener('ended', ended);
      track.stop();
    }
  }

  async function replace() {
    const stream = await devices.getUserMedia({ audio: constraints });
    let source: MediaStreamAudioSourceNode | undefined;
    try {
      if (closed) return false;
      signal.throwIfAborted();
      const tracks = stream.getAudioTracks();
      if (!tracks.some((track) => track.readyState === 'live')) {
        throw new DOMException('No active microphone track.', 'NotReadableError');
      }
      source = context.createMediaStreamSource(stream);
      for (const track of tracks) {
        track.enabled = enabled;
        track.addEventListener('ended', ended);
      }
      if (destination) source.connect(destination);
      const previous = current;
      current = { stream, source };
      if (previous) release(previous);
      return true;
    } finally {
      if (current?.stream !== stream) {
        source?.disconnect();
        for (const track of stream.getTracks()) {
          track.removeEventListener('ended', ended);
          track.stop();
        }
      }
    }
  }

  async function update() {
    if (closed) return;
    if (changing) {
      checkAgain = true;
      return;
    }
    changing = true;
    try {
      const live = current?.stream
        .getAudioTracks()
        .some((track) => track.readyState === 'live');
      const selected = live ? await defaultAudioInput() : undefined;
      if (closed) return;
      if (
        current?.stream.getAudioTracks().some((track) => track.readyState === 'live') &&
        (selected === undefined ||
          defaultInput === undefined ||
          selected === defaultInput)
      ) {
        defaultInput = selected ?? defaultInput;
        return;
      }
      if (await replace()) {
        defaultInput = selected ?? defaultInput;
        onNotice?.('Switched microphone');
        if (!selected) {
          const replacement = current;
          void defaultAudioInput().then((input) => {
            if (current === replacement && input) defaultInput = input;
          });
        }
      }
    } catch {
      if (!closed) onNotice?.('Could not switch microphones. Check your audio device.');
    } finally {
      changing = false;
      if (checkAgain) {
        checkAgain = false;
        void update();
      }
    }
  }

  function ended() {
    void update();
  }

  function close() {
    if (closed) return;
    closed = true;
    unwatch?.();
    if (current) release(current);
    current = undefined;
    destination = undefined;
    signal.removeEventListener('abort', close);
  }

  return {
    async start() {
      signal.throwIfAborted();
      signal.addEventListener('abort', close, { once: true });
      await replace();
      defaultInput = await defaultAudioInput();
      if (!closed) unwatch = watchAudioDevices(() => void update());
    },
    connect(node: AudioNode) {
      current?.source.disconnect();
      destination = node;
      current?.source.connect(node);
    },
    setEnabled(value: boolean) {
      enabled = value;
      for (const track of current?.stream.getAudioTracks() ?? []) track.enabled = value;
    },
    close,
  };
}
