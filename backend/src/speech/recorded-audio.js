// Checks recorded audio before either assistant sends it to a speech provider.
// Compressed browser containers keep their MIME type; duration and size remain bounded.
import { parseBuffer } from 'music-metadata';
import { inspectWav, maxAudioBytes } from './wav.js';
import { ApiError } from '../routes/api-error.js';

export async function inspectRecordedAudio(audio, mimeType = 'audio/wav') {
  const type = mimeType.split(';')[0].trim().toLowerCase();
  if (type === 'audio/wav') return { ...inspectWav(audio), mimeType, filename: 'recording.wav' };
  const extensions = { 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/ogg': 'ogg' };
  const reject = () =>
    new ApiError(400, 'invalid_audio', 'Use a valid recording between 0.6 and 15 seconds.');
  if (!extensions[type] || !audio?.length || audio.length > maxAudioBytes) throw reject();
  const signature =
    type === 'audio/webm'
      ? audio.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))
      : type === 'audio/ogg'
        ? audio.toString('ascii', 0, 4) === 'OggS'
        : audio.toString('ascii', 4, 8) === 'ftyp';
  if (!signature) throw reject();
  try {
    const { format } = await parseBuffer(audio, { mimeType }, { duration: true, skipCovers: true });
    if (!(format.duration >= 0.6 && format.duration <= 15) || format.numberOfChannels !== 1)
      throw reject();
    return {
      audio,
      mimeType,
      filename: 'recording.' + extensions[type],
      durationSeconds: format.duration,
    };
  } catch {
    throw reject();
  }
}
