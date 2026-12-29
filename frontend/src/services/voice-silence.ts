// The settings for recorded voice turns: 2.5 seconds of quiet ends a turn, long enough to stop
// and think mid-sentence.
export const createTurnGate = () =>
  createVoiceSilenceGate(2500, { floorWindowMs: 3000, resumeMs: 80 });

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
    // Take the room's noise from the quietest moment in this many milliseconds, not only from
    // the first instant. Someone who talks at once is then not mistaken for background noise,
    // and a fan switched on midway is learnt.
    floorWindowMs = 0,
    // Once someone has spoken, a sound shorter than this (a click, a cough) does not restart
    // the wait for silence.
    resumeMs = 0,
  } = {},
) {
  const calibration: { rms: number; durationMs: number }[] = [];
  let calibratedMs = 0;
  let ambientRms = 0;
  let consecutive = 0;
  let silenceMs = 0;
  let speechMs = 0;
  let wasSpeaking = false;
  let loudMs = 0;
  let heardMs = 0;
  let smoothed = 0;
  // The quietest smoothed loudness in each quarter second of the window, oldest first.
  const quietest: { rms: number; durationMs: number }[] = [];

  function updateFloor(rms: number, durationMs: number) {
    heardMs += durationMs;
    smoothed += (rms - smoothed) * Math.min(1, durationMs / 24);
    // Skip the microphone's start-up fade and digital silence; neither is the room.
    if (heardMs <= 120 || smoothed < 0.0005) return;
    const last = quietest.at(-1);
    if (!last || last.durationMs >= 250) quietest.push({ rms: smoothed, durationMs });
    else {
      last.rms = Math.min(last.rms, smoothed);
      last.durationMs += durationMs;
    }
    if (quietest.length > floorWindowMs / 250) quietest.shift();
    ambientRms = Math.min(...quietest.map((part) => part.rms));
  }

  function resetTurn() {
    consecutive = silenceMs = speechMs = loudMs = 0;
    wasSpeaking = false;
  }

  return {
    sample(rms: number, durationMs: number) {
      if (floorWindowMs) updateFloor(rms, durationMs);
      if (calibratedMs < calibrationMs) {
        calibration.push({ rms, durationMs });
        calibratedMs += durationMs;
        if (calibratedMs >= calibrationMs && !floorWindowMs) {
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
      loudMs = above ? loudMs + durationMs : Math.max(0, loudMs - durationMs);
      if (consecutive === confirmFrames && !(wasSpeaking && silenceMs && loudMs < resumeMs)) {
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
      if (wasSpeaking && (!above || resumeMs)) {
        silenceMs += durationMs;
        if (silenceMs >= endAfterMs) {
          resetTurn();
          return { pass: false, onset: false, ended: true };
        }
      }
      if (!floorWindowMs && !wasSpeaking && !above) {
        ambientRms += (rms - ambientRms) * Math.min(1, durationMs / 8000);
      }
      return { pass: false, onset: above, ended: false };
    },
    resetTurn,
    reset() {
      resetTurn();
      calibratedMs = ambientRms = heardMs = smoothed = 0;
      quietest.length = 0;
      calibration.length = 0;
    },
  };
}
