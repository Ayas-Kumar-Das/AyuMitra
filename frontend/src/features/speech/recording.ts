// Captures a short microphone recording and packages it as a WAV file. Dictation and testing
// tools for both assistants use it to get audio for transcription.

/** Records microphone audio after a user action and converts it to WAV for transcription.
 * Stops capture and releases microphone tracks when recording ends.
 */

import processorUrl from './pcm-worklet.js?url';

export const maxRecordingSeconds = 15;

// Request the microphone, collect samples until stopped, and release recording resources on cancellation.
export async function startRecording(
  signal: AbortSignal,
  onLimit: () => void,
  onLevel?: (level: number) => void,
  finishAfterSilence = false,
) {
  if (
    !navigator.mediaDevices?.getUserMedia ||
    !window.AudioContext ||
    !window.AudioWorkletNode
  ) {
    throw new Error('Microphone recording requires a supported browser on localhost.');
  }
  const context = new AudioContext({ sampleRate: 16000 });
  let stream: MediaStream | undefined;
  let worklet: AudioWorkletNode | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  const chunks: Float32Array[] = [];
  let timer: number | undefined;
  let length = 0;
  let closed = false;
  let paused = false;
  let voicedSamples = 0,
    quietSamples = 0,
    finishing = false;
  const limit = context.sampleRate * maxRecordingSeconds;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    window.clearTimeout(timer);
    source?.disconnect();
    if (worklet) {
      worklet.port.onmessage = null;
      worklet.port.close();
      worklet.disconnect();
    }
    stream?.getTracks().forEach((track) => track.stop());
    chunks.length = 0;
    void context.close().catch(() => {});
    signal.removeEventListener('abort', cleanup);
  };
  signal.addEventListener('abort', cleanup, { once: true });
  try {
    signal.throwIfAborted();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    if (signal.aborted) {
      stream.getTracks().forEach((track) => track.stop());
      signal.throwIfAborted();
    }
    await context.audioWorklet.addModule(processorUrl);
    signal.throwIfAborted();
    worklet = new AudioWorkletNode(context, 'speech-pcm', {
      outputChannelCount: [1],
      channelCount: 1,
    });
    source = context.createMediaStreamSource(stream);
    worklet.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (closed || paused || length >= limit) return;
      const samples = data.subarray(0, limit - length);
      const level = Math.min(
        1,
        Math.sqrt(
          samples.reduce((total, value) => total + value * value, 0) / samples.length,
        ) * 8,
      );
      onLevel?.(level);
      if (level > 0.035) {
        voicedSamples += samples.length;
        quietSamples = 0;
      } else if (voicedSamples > context.sampleRate * 0.3) {
        quietSamples += samples.length;
      }
      chunks.push(samples);
      length += samples.length;
      if (
        !finishing &&
        (length >= limit ||
          (finishAfterSilence && quietSamples > context.sampleRate * 1.25))
      ) {
        finishing = true;
        onLimit();
      }
    };
    // The processor writes silence to its output. Connecting it keeps capture active.
    source.connect(worklet).connect(context.destination);
    await context.resume();
    signal.throwIfAborted();
    timer = window.setTimeout(onLimit, maxRecordingSeconds * 1000);
    return {
      pause: () => {
        paused = true;
        window.clearTimeout(timer);
        stream?.getAudioTracks().forEach((track) => {
          track.enabled = false;
        });
      },
      resume: () => {
        if (!paused) return;
        paused = false;
        quietSamples = 0;
        stream?.getAudioTracks().forEach((track) => {
          track.enabled = true;
        });
        timer = window.setTimeout(
          onLimit,
          ((limit - length) / context.sampleRate) * 1000,
        );
      },
      stop: () => {
        try {
          return encodeWav(chunks, length, context.sampleRate);
        } finally {
          cleanup();
        }
      },
    };
  } catch (error) {
    cleanup();
    if (
      error instanceof DOMException &&
      ['NotAllowedError', 'SecurityError'].includes(error.name)
    ) {
      throw new Error(
        'Microphone permission was denied. Allow it in your browser or choose a WAV file.',
      );
    }
    if (error instanceof DOMException && error.name === 'NotFoundError') {
      throw new Error('No microphone was found. Connect one or choose a WAV file.');
    }
    throw error;
  }
}

function encodeWav(chunks: Float32Array[], length: number, rate: number) {
  if (length < rate / 4) throw new Error('Record at least a quarter of a second.');
  const output = new DataView(new ArrayBuffer(44 + length * 2));
  const tag = (at: number, value: string) =>
    Array.from(value).forEach((letter, index) =>
      output.setUint8(at + index, letter.charCodeAt(0)),
    );
  tag(0, 'RIFF');
  output.setUint32(4, output.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  output.setUint32(16, 16, true);
  output.setUint16(20, 1, true);
  output.setUint16(22, 1, true);
  output.setUint32(24, rate, true);
  output.setUint32(28, rate * 2, true);
  output.setUint16(32, 2, true);
  output.setUint16(34, 16, true);
  tag(36, 'data');
  output.setUint32(40, length * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (const sample of chunk) {
      output.setInt16(
        offset,
        Math.round(Math.max(-1, Math.min(1, sample)) * 32767),
        true,
      );
      offset += 2;
    }
  }
  return new Blob([output.buffer], { type: 'audio/wav' });
}
