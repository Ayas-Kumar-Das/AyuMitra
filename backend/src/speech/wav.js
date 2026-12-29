// Checks that a recording uses the expected WAV audio format and is within the allowed length.
// The transcription routes for both assistants use the cleaned recording before calling a
// speech provider.

/** Checks WAV audio format and duration and extracts the audio required by speech providers. */

import { ApiError } from '../routes/api-error.js';

export const maxAudioBytes = 3_000_000;
export const maxSeconds = 60;

// Wrap mono 16-bit samples in a plain WAV container.
function wavFile(data, rate) {
  const audio = Buffer.allocUnsafe(44 + data.length);
  audio.write('RIFF', 0);
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write('WAVEfmt ', 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(rate, 24);
  audio.writeUInt32LE(rate * 2, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write('data', 36);
  audio.writeUInt32LE(data.length, 40);
  data.copy(audio, 44);
  return audio;
}

// Cut a normalized recording into parts a provider accepts, each at the quietest moment near
// the end of the part so words stay whole.
export function splitWav(audio, partSeconds) {
  const rate = audio.readUInt32LE(24);
  const total = (audio.length - 44) / 2;
  const step = Math.round(rate / 50);
  const parts = [];
  let start = 0;
  while (total - start > partSeconds * rate) {
    const last = Math.min(start + partSeconds * rate, total - rate) - step * 10;
    let cut = last;
    let quietest = Infinity;
    for (let from = last; from >= start + (partSeconds * rate) / 2; from -= step) {
      let energy = 0;
      for (let at = from; at < from + step * 10; at += 4)
        energy += audio.readInt16LE(44 + at * 2) ** 2;
      if (energy < quietest) {
        quietest = energy;
        cut = from + step * 5;
      }
    }
    parts.push(wavFile(audio.subarray(44 + start * 2, 44 + cut * 2), rate));
    start = cut;
  }
  parts.push(start ? wavFile(audio.subarray(44 + start * 2), rate) : audio);
  return parts;
}

// Accept the canonical PCM WAV we produce in the browser or an equivalent WAV
// with bounded metadata chunks. Duration comes from validated sample data.
// Check the recording structure and compute duration from its samples instead of trusting client
// metadata.
export function inspectWav(buffer) {
  const reject = () => {
    throw new ApiError(
      400,
      'invalid_audio',
      'Use a mono 16-bit PCM WAV between 0.25 and 60 seconds.',
    );
  };
  if (
    buffer.length < 44 ||
    buffer.length > maxAudioBytes ||
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.toString('ascii', 8, 12) !== 'WAVE' ||
    buffer.readUInt32LE(4) !== buffer.length - 8
  )
    reject();
  let rate;
  let data;
  let position = 12;
  while (position <= buffer.length - 8) {
    const kind = buffer.toString('ascii', position, position + 4);
    const size = buffer.readUInt32LE(position + 4);
    const start = position + 8;
    position = start + size + (size % 2);
    if (position > buffer.length) reject();
    if (kind === 'fmt ') {
      if (rate || (size !== 16 && !(size === 18 && buffer.readUInt16LE(start + 16) === 0)))
        reject();
      rate = buffer.readUInt32LE(start + 4);
      if (
        buffer.readUInt16LE(start) !== 1 ||
        buffer.readUInt16LE(start + 2) !== 1 ||
        rate < 8000 ||
        rate > 96000 ||
        buffer.readUInt32LE(start + 8) !== rate * 2 ||
        buffer.readUInt16LE(start + 12) !== 2 ||
        buffer.readUInt16LE(start + 14) !== 16
      )
        reject();
    }
    if (kind === 'data') {
      if (!rate || data || !size || size % 2) reject();
      data = buffer.subarray(start, start + size);
    }
  }
  const durationSeconds = data?.length / (2 * rate);
  if (position !== buffer.length || !(durationSeconds >= 0.25 && durationSeconds <= maxSeconds))
    reject();
  // Forward a normalized container with no file metadata or extra chunks.
  const audio = wavFile(data, rate);
  return { durationSeconds, audio };
}
