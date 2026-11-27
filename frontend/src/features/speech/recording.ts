// Captures a short microphone recording and packages it as a WAV file. Dictation and testing
// tools for both assistants use it to get audio for transcription.

/** Records microphone audio after a user action and converts it to WAV for transcription.
 * Stops capture and releases microphone tracks when recording ends.
 */

import processorUrl from './pcm-worklet.js?url';
import {
  createMicrophoneInput,
  followDefaultAudioOutput,
  voiceCaptureConstraints,
} from '../../services/audio-devices';
import { createVoiceSilenceGate } from '../../services/voice-silence';

export const maxRecordingSeconds = 15;

// Request the microphone, collect samples until stopped, and release recording resources on cancellation.
export async function startRecording(
  signal: AbortSignal,
  onLimit: () => void,
  onLevel?: (level: number) => void,
  finishAfterSilence = false,
  onDeviceNotice?: (message: string) => void,
) {
  if (
    !navigator.mediaDevices?.getUserMedia ||
    !window.AudioContext ||
    !window.AudioWorkletNode
  ) {
    throw new Error('Microphone recording requires a supported browser on localhost.');
  }
  const context = new AudioContext({ sampleRate: 16000 });
  const gate = createVoiceSilenceGate();
  const microphone = createMicrophoneInput(
    context,
    voiceCaptureConstraints,
    signal,
    (message) => {
      quietSamples = 0;
      gate.reset();
      onDeviceNotice?.(message);
    },
  );
  const stopWatchingOutput = followDefaultAudioOutput(context);
  let worklet: AudioWorkletNode | undefined;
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
    microphone.close();
    stopWatchingOutput();
    if (worklet) {
      worklet.port.onmessage = null;
      worklet.port.close();
      worklet.disconnect();
    }
    chunks.length = 0;
    void context.close().catch(() => {});
    signal.removeEventListener('abort', cleanup);
  };
  signal.addEventListener('abort', cleanup, { once: true });
  try {
    signal.throwIfAborted();
    await microphone.start();
    signal.throwIfAborted();
    await context.audioWorklet.addModule(processorUrl);
    signal.throwIfAborted();
    worklet = new AudioWorkletNode(context, 'speech-pcm', {
      outputChannelCount: [1],
      channelCount: 1,
    });
    worklet.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (closed || paused || length >= limit) return;
      const samples = data.subarray(0, limit - length);
      const rms = Math.sqrt(
        samples.reduce((total, value) => total + value * value, 0) / samples.length,
      );
      const speech = gate.sample(rms, (samples.length * 1000) / context.sampleRate);
      onLevel?.(speech.pass ? Math.min(1, rms * 8) : 0);
      if (speech.speech) {
        voicedSamples += samples.length;
        quietSamples = 0;
      } else if (!speech.pass && voicedSamples > context.sampleRate * 0.3) {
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
    microphone.connect(worklet);
    worklet.connect(context.destination);
    await context.resume();
    signal.throwIfAborted();
    timer = window.setTimeout(onLimit, maxRecordingSeconds * 1000);
    return {
      pause: () => {
        paused = true;
        window.clearTimeout(timer);
        microphone.setEnabled(false);
      },
      resume: () => {
        if (!paused) return;
        paused = false;
        quietSamples = 0;
        gate.reset();
        microphone.setEnabled(true);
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
