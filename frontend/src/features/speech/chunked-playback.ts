// Speaks a long reply in two parts, so sound starts after the opening sentence is synthesized
// instead of after the whole reply.
import type { Playback, PlaybackState } from './playback';

const SPOKEN_LIMIT = 600;
const sentenceEnd = /[.!?।॥](?=\s)/gu;

/** The opening sentence and the remainder; short replies stay whole. */
export function splitSpeech(text: string): string[] {
  const spoken = text.trim();
  if (spoken.length <= 240) return [spoken];
  const cut = [...spoken.matchAll(sentenceEnd)]
    .map((match) => match.index + 1)
    .find((end) => end >= 40 && end <= 240);
  if (!cut) return [spoken];
  const first = spoken.slice(0, cut);
  let rest = spoken.slice(cut).trim();
  // Keep the two parts within what one spoken reply used to read.
  const room = SPOKEN_LIMIT - first.length;
  if (rest.length > room) {
    const end = [...rest.slice(0, room).matchAll(sentenceEnd)].at(-1)?.index;
    if (end !== undefined) rest = rest.slice(0, end + 1);
  }
  return rest ? [first, rest] : [first];
}

/**
 * Requests every part at once and plays them in order. Rejects only if the first part cannot be
 * fetched; if a later part fails, playback finishes and the full reply stays on screen.
 */
export async function chunkedPlayback(
  parts: string[],
  synthesize: (part: string) => Promise<Blob>,
  player: (audio: Blob, notify: (state: PlaybackState) => void) => Playback,
  notify: (state: string) => void,
): Promise<Playback> {
  const audio = parts.map((part) => {
    const request = synthesize(part);
    request.catch(() => {});
    return request;
  });
  let index = 0,
    paused = false,
    waiting = false,
    stopped = false;
  const listen = (state: PlaybackState) => {
    if (state === 'Finished' && index < parts.length - 1) void next();
    else notify(state);
  };
  let current = player(await audio[0], listen);
  async function next() {
    waiting = true;
    try {
      const blob = await audio[++index];
      if (stopped) return;
      current.stop();
      current = player(blob, listen);
      waiting = false;
      if (!paused) await current.play();
    } catch {
      if (!stopped) notify('Finished');
    }
  }
  return {
    play: () => current.play(),
    pause: () => {
      paused = true;
      if (waiting) notify('Paused');
      else current.pause();
    },
    resume: async () => {
      paused = false;
      if (waiting) notify('Preparing playback');
      // The next part may have arrived while paused and not started yet.
      else await current.resume();
    },
    stop: () => {
      stopped = true;
      current.stop();
    },
  };
}
