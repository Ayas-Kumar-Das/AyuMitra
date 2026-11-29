// Plays recorded audio or a browser-generated voice, with pause and stop controls. Voice tools
// for AyuTann and AyuMann use it to speak replies or play test samples.

/** Provides a common set of playback controls for browser voices and returned audio.
 * The conversation and speech test controls use it to show playback state.
 */
import { followDefaultAudioOutput } from '../../services/audio-devices';

// Unlock one reusable media element during the user's voice-start gesture.
let voiceAudio: HTMLAudioElement | undefined;
export function unlockVoicePlayback() {
  if (typeof Audio === 'undefined') return;
  voiceAudio ??= new Audio();
  voiceAudio.setAttribute('playsinline', '');
  voiceAudio.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==';
  void voiceAudio.play().then(() => voiceAudio?.pause()).catch(() => {});
}

export type PlaybackState = 'Playing' | 'Paused' | 'Finished' | 'Ready to play';
export type Playback = {
  play: () => Promise<void>;
  pause: () => void;
  resume: () => Promise<void>;
  stop: () => void;
};
type Notify = (state: PlaybackState) => void;

export function installedVoices() {
  return window.speechSynthesis?.getVoices().filter((voice) => voice.localService) ?? [];
}

export function browserPlayback(
  text: string,
  voice: SpeechSynthesisVoice,
  notify: Notify,
  onError: () => void,
  rate = 1,
  onLevel?: (level: number) => void,
): Playback {
  const engine = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = rate;
  let active = true;
  let cadenceTimer: ReturnType<typeof setTimeout> | undefined;
  const cadence = () => {
    if (!active) return;
    onLevel?.(0.8);
    clearTimeout(cadenceTimer);
    cadenceTimer = setTimeout(() => onLevel?.(0), 150);
  };
  utterance.onboundary = cadence;
  utterance.onstart = () => {
    if (active) {
      notify('Playing');
      cadence();
    }
  };
  utterance.onpause = () => {
    if (active) {
      onLevel?.(0);
      notify('Paused');
    }
  };
  utterance.onresume = () => {
    if (active) notify('Playing');
  };
  utterance.onend = () => {
    if (active) {
      onLevel?.(0);
      notify('Finished');
    }
  };
  utterance.onerror = () => {
    if (active) onError();
  };
  return {
    play: async () => {
      engine.speak(utterance);
      if (engine.paused) engine.resume();
    },
    pause: () => {
      onLevel?.(0);
      engine.pause();
      if (engine.paused) notify('Paused');
    },
    resume: async () => {
      engine.resume();
      if (!engine.paused) notify('Playing');
    },
    stop: () => {
      active = false;
      clearTimeout(cadenceTimer);
      onLevel?.(0);
      engine.cancel();
    },
  };
}

// Play a returned audio file through a media element so pause and resume preserve its position.
export function mediaPlayback(
  blob: Blob,
  notify: Notify,
  onError: () => void,
  onLevel?: (level: number) => void,
  reusableAudio?: HTMLAudioElement,
): Playback {
  const url = URL.createObjectURL(blob);
  let audio = reusableAudio ?? new Audio();
  audio.src = url;
  audio.setAttribute('playsinline', '');
  let context: AudioContext | undefined,
    analyser: AnalyserNode | undefined,
    frame = 0;
  // Audio from this local Blob can be measured without uploading it anywhere.
  if (onLevel && window.AudioContext && !reusableAudio) {
    try {
      context = new AudioContext();
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaElementSource(audio).connect(analyser);
      analyser.connect(context.destination);
    } catch {
      void context?.close().catch(() => {});
      context = undefined;
      analyser = undefined;
      audio = new Audio(url);
    }
  }
  const samples = new Uint8Array(256);
  const stopWatchingOutput = followDefaultAudioOutput(context, audio);
  const measure = () => {
    if (!analyser || audio.paused) return;
    analyser.getByteTimeDomainData(samples);
    onLevel?.(
      Math.min(
        1,
        Math.sqrt(
          samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) /
            samples.length,
        ) * 5,
      ),
    );
    frame = requestAnimationFrame(measure);
  };
  const play = async () => {
    try {
      await context?.resume();
      await audio.play();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError')
        notify('Ready to play');
      else if (!(error instanceof DOMException && error.name === 'AbortError')) onError();
    }
  };
  audio.onplaying = () => {
    notify('Playing');
    cancelAnimationFrame(frame);
    measure();
  };
  audio.onpause = () => {
    cancelAnimationFrame(frame);
    onLevel?.(0);
    if (!audio.ended) notify('Paused');
  };
  audio.onended = () => {
    cancelAnimationFrame(frame);
    onLevel?.(0);
    notify('Finished');
  };
  audio.onerror = () => {
    cancelAnimationFrame(frame);
    onLevel?.(0);
    onError();
  };
  return {
    play,
    pause: () => audio.pause(),
    resume: play,
    stop: () => {
      stopWatchingOutput();
      audio.onplaying = audio.onpause = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      cancelAnimationFrame(frame);
      onLevel?.(0);
      void context?.close().catch(() => {});
      URL.revokeObjectURL(url);
    },
  };
}

export function getVoicePlaybackElement() { return voiceAudio; }
