// Shares live voice activity, loudness and the reply gesture with the AyuMann 3D figure.
// Voice components publish here; the landing figure subscribes without re-rendering React.

/** Gesture labels a reply can carry. Keep in sync with backend/src/conversations/reply-gesture.js. */
export const avatarGestures = [
  'explain',
  'reassure',
  'open',
  'greet',
  'calm',
  'think',
  'nod',
] as const;
export type AvatarGesture = (typeof avatarGestures)[number];
export type AvatarActivity = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking';

type Snapshot = {
  activity: AvatarActivity;
  /** Increments with each new gesture request so repeats still trigger. */
  gesture: { name: AvatarGesture; id: number } | null;
  voice: boolean;
};

let snapshot: Snapshot = { activity: 'idle', gesture: null, voice: false };
let volume = 0;
let gestureId = 0;
const listeners = new Set<() => void>();

function update(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

export const avatarSignal = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => snapshot,
  /** Current voice loudness from 0 to 1 (microphone while listening, playback while speaking). */
  volume: () => volume,
  setVolume(value: number) {
    volume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  },
  setActivity(activity: AvatarActivity) {
    if (snapshot.activity !== activity) update({ activity });
  },
  setVoice(voice: boolean) {
    if (snapshot.voice !== voice) update(voice ? { voice } : { voice, activity: 'idle' });
    if (!voice) volume = 0;
  },
  gesture(name: AvatarGesture) {
    update({ gesture: { name, id: ++gestureId } });
  },
};

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __ayuAvatar?: typeof avatarSignal }).__ayuAvatar = avatarSignal;
}

export function isAvatarGesture(value: unknown): value is AvatarGesture {
  return typeof value === 'string' && (avatarGestures as readonly string[]).includes(value);
}
