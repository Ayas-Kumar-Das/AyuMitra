// Uses microphone loudness and a slowly changing noise floor to keep steady room
// noise out of speech turns while preserving soft syllables around louder speech.
export function createVoiceSilenceGate(minimumRms = 0.007) {
  const initialFloor = Math.min(0.003, minimumRms / 2.2);
  let floor = initialFloor;
  let hangoverMs = 0;
  let previous = 0;
  let steadyMs = 0;
  return {
    sample(rms: number, durationMs: number) {
      steadyMs =
        Math.abs(rms - previous) < Math.max(0.001, rms * 0.12)
          ? steadyMs + durationMs
          : 0;
      previous = rms;
      const speech = rms > Math.max(minimumRms, floor * 2.2);
      if (speech) hangoverMs = 140;
      else hangoverMs = Math.max(0, hangoverMs - durationMs);
      if (!speech || (steadyMs > 350 && rms < 0.03)) {
        const weight = Math.min(1, durationMs / 300);
        floor += (Math.min(rms, 0.02) - floor) * weight;
      }
      return { speech, pass: speech || hangoverMs > 0 };
    },
    reset() {
      floor = initialFloor;
      hangoverMs = 0;
      previous = steadyMs = 0;
    },
  };
}
