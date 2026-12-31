// Plays a reply while its voice is still arriving, so speaking starts seconds earlier. The server
// sends plain 24 kHz sound in pieces; each piece is queued right behind the one before it.
import { watchAudioDevices } from '../../services/audio-devices';
import { voiceOutput, type Playback, type PlaybackState } from './playback';

const RATE = 24000;

/** Plays the sound in `body`. Throws if this browser cannot, so the caller can use another way. */
export function streamPlayback(
  body: ReadableStream<Uint8Array>,
  notify: (state: PlaybackState) => void,
  onLevel?: (level: number) => void,
): Playback {
  const output = voiceOutput();
  if (!output) throw new Error('Streamed playback is unavailable.');
  const { context, analyser } = output;
  const reader = body.getReader();
  const playing = new Set<AudioBufferSourceNode>();
  let nextStart = 0,
    arrived = false,
    stopped = false,
    paused = false,
    started = false,
    frame = 0,
    level = 0;

  function end() {
    if (stopped || !arrived || playing.size) return;
    release();
    notify('Finished');
  }
  function queue(samples: Int16Array) {
    const buffer = context.createBuffer(1, samples.length, RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);
    source.onended = () => {
      playing.delete(source);
      source.disconnect();
      end();
    };
    // A short lead at the start, or after a slow connection, keeps the pieces joined smoothly.
    nextStart = Math.max(nextStart, context.currentTime + (playing.size ? 0.02 : 0.2));
    source.start(nextStart);
    nextStart += buffer.duration;
    playing.add(source);
  }
  async function receive() {
    let held = new Uint8Array(0);
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (stopped) return;
        if (value) {
          const joined = new Uint8Array(held.length + value.length);
          joined.set(held);
          joined.set(value, held.length);
          held = joined;
        }
        // Tenth-of-a-second pieces, always whole 16-bit samples.
        const ready = done
          ? held.length - (held.length % 2)
          : held.length >= 4800
            ? held.length & ~1
            : 0;
        if (ready) {
          queue(new Int16Array(held.slice(0, ready).buffer));
          held = held.slice(ready);
        }
        if (done) break;
      }
    } catch {
      // The connection dropped: finish what has arrived. The full reply is on screen.
    }
    arrived = true;
    end();
  }

  const samples = new Uint8Array(256);
  const measure = () => {
    if (stopped || paused) return;
    analyser.getByteTimeDomainData(samples);
    const rms = Math.sqrt(
      samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length,
    );
    level += (Math.min(1, rms * 5) - level) * 0.25;
    onLevel?.(level);
    frame = requestAnimationFrame(measure);
  };
  // A call or a changed headset can halt the sound; carry on unless the person paused it.
  const keepRunning = () => {
    if (started && !paused && !stopped && context.state !== 'running')
      void context.resume().catch(() => {});
  };
  context.addEventListener('statechange', keepRunning);
  const unwatch = watchAudioDevices(keepRunning);
  function release() {
    stopped = true;
    cancelAnimationFrame(frame);
    level = 0;
    onLevel?.(0);
    unwatch();
    context.removeEventListener('statechange', keepRunning);
  }
  const play = async () => {
    if (stopped) return;
    paused = false;
    // Without a recent tap, some browsers leave this waiting instead of refusing.
    await Promise.race([
      context.resume().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 400)),
    ]);
    if (stopped || paused) return;
    if (context.state !== 'running') return notify('Ready to play');
    if (!started) {
      started = true;
      void receive();
    }
    notify('Playing');
    cancelAnimationFrame(frame);
    measure();
  };
  return {
    play,
    resume: play,
    pause: () => {
      if (stopped) return;
      paused = true;
      cancelAnimationFrame(frame);
      onLevel?.(0);
      void context.suspend().catch(() => {});
      notify('Paused');
    },
    stop: () => {
      if (!stopped) release();
      void reader.cancel().catch(() => {});
      for (const source of playing) {
        source.onended = null;
        try {
          source.stop();
        } catch {
          // Not started yet.
        }
        source.disconnect();
      }
      playing.clear();
    },
  };
}
