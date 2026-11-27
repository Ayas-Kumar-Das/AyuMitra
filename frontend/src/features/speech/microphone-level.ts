// Measures microphone loudness for voice interfaces that need a live level indicator. A voice
// component can turn the meter on while active and release it when finished.

/** Samples local microphone amplitude for meters and releases the stream when disabled. */
import { useEffect, useState } from 'react';
import { voiceCaptureConstraints } from '../../services/audio-devices';

export function useMicrophoneLevel(enabled: boolean) {
  const [inputLevel, setInputLevel] = useState(0);
  useEffect(() => {
    if (!enabled || !navigator.mediaDevices?.getUserMedia || !window.AudioContext) return;
    let disposed = false,
      stream: MediaStream | undefined,
      context: AudioContext | undefined,
      timer: number | undefined;
    void navigator.mediaDevices
      .getUserMedia({ audio: voiceCaptureConstraints })
      .then(async (media) => {
        if (disposed) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        context = new AudioContext();
        const analyser = context.createAnalyser();
        context.createMediaStreamSource(media).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        await context.resume();
        if (disposed) return;
        timer = window.setInterval(() => {
          analyser.getFloatTimeDomainData(samples);
          setInputLevel(
            Math.min(
              1,
              Math.sqrt(
                samples.reduce((sum, sample) => sum + sample * sample, 0) /
                  samples.length,
              ) * 8,
            ),
          );
        }, 50);
      })
      .catch(() => {});
    return () => {
      disposed = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close().catch(() => {});
      setInputLevel(0);
    };
  }, [enabled]);
  return inputLevel;
}
