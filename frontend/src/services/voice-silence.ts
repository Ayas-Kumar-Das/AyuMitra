// Learns ambient sound before confirming speech and reports each end-of-speech once.
export function createVoiceSilenceGate(endAfterMs: number) {
  const calibration: { rms: number; durationMs: number }[] = [];
  let calibratedMs = 0;
  let ambientRms = 0;
  let consecutive = 0;
  let silenceMs = 0;
  let wasSpeaking = false;

  function resetTurn() {
    consecutive = silenceMs = 0;
    wasSpeaking = false;
  }

  return {
    sample(rms: number, durationMs: number) {
      if (calibratedMs < 400) {
        calibration.push({ rms, durationMs });
        calibratedMs += durationMs;
        if (calibratedMs >= 400) {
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

      const above = rms > Math.max(0.015, ambientRms * 2.5);
      consecutive = above ? Math.min(2, consecutive + 1) : 0;
      if (consecutive === 2) {
        wasSpeaking = true;
        silenceMs = 0;
        return { pass: true, onset: false, ended: false };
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
