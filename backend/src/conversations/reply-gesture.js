// Reads the hidden body-language tag AyuMann adds to each reply for the 3D figure.
// The tag never reaches the user: it is removed before the text is shown, stored or spoken.

/** Gesture labels a reply can carry. Keep in sync with frontend/src/features/avatar/avatar-signal.ts. */
export const replyGestures = ['explain', 'reassure', 'open', 'greet', 'calm', 'think', 'nod'];

const gestureTag = /\s*\[gesture:\s*([a-z]+)\s*\]\s*/gi;

/**
 * Removes every gesture tag from the reply text and returns the last valid label.
 * Unknown labels are dropped, so the figure falls back to its normal speaking motion.
 */
export function takeReplyGesture(text) {
  let gesture;
  const cleaned = String(text ?? '').replace(gestureTag, (_, label) => {
    const name = label.toLowerCase();
    if (replyGestures.includes(name)) gesture = name;
    return ' ';
  });
  return { text: cleaned, gesture };
}

const dangerTag = /\s*\[danger:\s*([^\]]*)(?:\]\s*|$)/gi;

/** Removes the hidden danger tag either assistant may add, and returns which danger it named. */
export function takeDangerTag(text) {
  let danger;
  const cleaned = String(text ?? '').replace(dangerTag, (_, label) => {
    const name = label.trim().toLowerCase();
    if (['emergency', 'selfharm', 'home'].includes(name)) danger ??= name;
    return ' ';
  });
  return { text: cleaned, danger };
}
