// Learns ambient sound before confirming speech and reports each end-of-speech once.
export function createVoiceSilenceGate(
  endAfterMs: number,
  {
    minimumRms = 0.015,
    ambientMultiplier = 2.5,
    confirmFrames = 2,
    calibrationMs = 400,
    // A click, breath or the tail of Ayu's own voice can pass the loudness check for a few
    // frames. Only this much loud sound counts as the user speaking, so such blips never end
    // a turn and send an empty recording off to be transcribed.
    minimumSpeechMs = 350,
  } = {},
) {
  const calibration: { rms: number; durationMs: number }[] = [];
  let calibratedMs = 0;
  let ambientRms = 0;
  let consecutive = 0;
  let silenceMs = 0;
  let speechMs = 0;
  let wasSpeaking = false;

  function resetTurn() {
    consecutive = silenceMs = speechMs = 0;
    wasSpeaking = false;
  }

  return {
    sample(rms: number, durationMs: number) {
      if (calibratedMs < calibrationMs) {
        calibration.push({ rms, durationMs });
        calibratedMs += durationMs;
        if (calibratedMs >= calibrationMs) {
          // Use the quieter quarter so a brief sound doesn't raise the threshold.
          let remaining = calibratedMs / 4;
          for (const frame of calibration.sort((a, b) => a.rms - b.rms)) {
            remaining -= frame.durationMs;
            if (remaining <= 0) {
              ambientRms = frame.rms;
              break;
            }
          }
          calibration.length = 0;
        }
        return { pass: false, onset: false, ended: false };
      }

      const above = rms > Math.max(minimumRms, ambientRms * ambientMultiplier);
      consecutive = above ? Math.min(confirmFrames, consecutive + 1) : 0;
      if (consecutive === confirmFrames) {
        speechMs += durationMs;
        if (speechMs >= minimumSpeechMs) wasSpeaking = true;
        silenceMs = 0;
        return { pass: true, onset: false, ended: false };
      }
      // A short blip followed by quiet is forgotten rather than treated as a turn. Brief gaps
      // between syllables (under 600 ms) keep counting towards the same utterance.
      if (!wasSpeaking && !above && speechMs) {
        silenceMs += durationMs;
        if (silenceMs >= 600) speechMs = silenceMs = 0;
      }
      if (wasSpeaking && !above) {
        silenceMs += durationMs;
        if (silenceMs >= endAfterMs) {
          resetTurn();
          return { pass: false, onset: false, ended: true };
        }
      }
      if (!wasSpeaking && !above) {
        ambientRms += (rms - ambientRms) * Math.min(1, durationMs / 8000);
      }
      return { pass: false, onset: above, ended: false };
    },
    resetTurn,
    reset() {
      resetTurn();
      calibratedMs = ambientRms = 0;
      calibration.length = 0;
    },
  };
}
