// Uses the browser to turn speech into text and read replies aloud.
// The microphone starts only after a user action. The browser may process speech online.
import { defaultAudioInput, watchAudioDevices } from './audio-devices';

type RecognitionResult = { isFinal: boolean; [index: number]: { transcript: string } };
type RecognitionEvent = {
  resultIndex: number;
  results: { length: number; [index: number]: RecognitionResult };
};
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const recognitionConstructor = () =>
  typeof window === 'undefined'
    ? undefined
    : ((window as SpeechWindow).SpeechRecognition ??
      (window as SpeechWindow).webkitSpeechRecognition);
export const isBrowserSttSupported = () => Boolean(recognitionConstructor());
export const isBrowserTtsSupported = () =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  typeof SpeechSynthesisUtterance !== 'undefined';
export function browserSpeechLanguage(language = 'en') {
  const value = language.toLowerCase();
  if (['hi', 'hindi', 'hi-in', 'hi-latn'].includes(value)) return 'hi-IN';
  if (['od', 'odia', 'or', 'or-in', 'od-in', 'od-latn'].includes(value)) return 'or-IN';
  const regional = /^(bn|ta|te|mr|gu|kn|ml|pa)(?:-in)?$/.exec(value);
  if (regional) return regional[1] + '-IN';
  return 'en-IN';
}
/** Owns one recognition session. stop requests its final result; dispose aborts
 * and detaches callbacks so an old session cannot modify a new chat's draft. */
export function createBrowserDictation() {
  let current: Recognition | null = null;
  let stopping = false;
  let unwatch: (() => void) | undefined;
  let deviceSession = 0;
  const dispose = () => {
    deviceSession++;
    unwatch?.();
    unwatch = undefined;
    const previous = current;
    current = null;
    if (previous) {
      previous.onresult = null;
      previous.onerror = null;
      previous.onend = null;
      try {
        previous.abort();
      } catch {
        /* Already stopped. */
      }
    }
  };
  return {
    start({
      lang,
      continuous = false,
      onInterim,
      onFinal,
      onError,
      onEnd,
    }: {
      lang?: string;
      continuous?: boolean;
      onInterim?: (text: string) => void;
      onFinal: (text: string) => void;
      onError: (message: string, code?: string) => void;
      onEnd?: () => void;
    }) {
      dispose();
      const RecognitionClass = recognitionConstructor();
      if (!RecognitionClass) {
        onError(
          'Speech recognition is unavailable in this browser. You can type your message.',
        );
        onEnd?.();
        return;
      }
      const Constructor = RecognitionClass;
      stopping = false;
      let switching = false;
      let selectedInput: string | undefined;
      const currentDeviceSession = deviceSession;
      if (continuous) {
        void defaultAudioInput().then((input) => {
          if (currentDeviceSession === deviceSession && selectedInput === undefined)
            selectedInput = input;
        });
        unwatch = watchAudioDevices(() => {
          void defaultAudioInput().then((input) => {
            if (currentDeviceSession !== deviceSession || stopping || !current || !input)
              return;
            const moved = selectedInput !== undefined && selectedInput !== input;
            selectedInput = input;
            if (!moved || switching) return;
            switching = true;
            // Recognition owns its microphone. Finalize available words before opening the new default.
            try {
              current.stop();
            } catch {
              switching = false;
            }
          });
        });
      }
      function begin(tag: string) {
        let recognition: Recognition;
        try {
          recognition = new Constructor();
        } catch {
          onError('The microphone could not start. Try again or type your message.');
          onEnd?.();
          return;
        }
        current = recognition;
        let retry = false;
        recognition.lang = tag;
        recognition.interimResults = true;
        recognition.continuous = continuous;
        recognition.onresult = (event) => {
          if (current !== recognition) return;
          const final: string[] = [],
            interim: string[] = [];
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            (result.isFinal ? final : interim).push(result[0].transcript.trim());
          }
          if (final.some(Boolean)) onFinal(final.filter(Boolean).join(' '));
          onInterim?.(interim.filter(Boolean).join(' '));
        };
        recognition.onerror = (event) => {
          if (current !== recognition || event.error === 'aborted') return;
          if (switching && ['audio-capture', 'no-speech'].includes(event.error)) return;
          if (
            continuous &&
            !stopping &&
            tag === 'or-IN' &&
            event.error === 'language-not-supported'
          ) {
            retry = true;
            return;
          }
          onError(
            event.error === 'not-allowed' || event.error === 'service-not-allowed'
              ? 'Microphone permission was not granted. Allow it in your browser or type instead.'
              : event.error === 'no-speech'
                ? 'No speech was heard. Try the microphone again when you are ready.'
                : event.error === 'language-not-supported'
                  ? 'This recognition language is unavailable in your browser. Try another language or type instead.'
                  : 'Speech recognition could not connect. Try again or type your message.',
            event.error,
          );
          dispose();
          onEnd?.();
        };
        recognition.onend = () => {
          if (current !== recognition) return;
          current = null;
          recognition.onresult = null;
          recognition.onerror = null;
          recognition.onend = null;
          // End the first recognizer before starting the fallback to avoid a mic lock.
          if ((retry || switching) && !stopping) {
            switching = false;
            begin(retry ? 'en-IN' : tag);
          } else {
            dispose();
            onEnd?.();
          }
        };
        try {
          recognition.start();
        } catch {
          dispose();
          onError('The microphone could not start. Try again or type your message.');
          onEnd?.();
        }
      }
      begin(browserSpeechLanguage(lang));
    },
    stop() {
      stopping = true;
      try {
        current?.stop();
      } catch {
        current?.onend?.();
        dispose();
      }
    },
    dispose,
  };
}
export function browserSpeechText(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[[^\]\n]+\]/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>~]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();
}
let cancelPending: (() => void) | undefined;
export function stopBrowserTts() {
  const pending = cancelPending;
  cancelPending = undefined;
  pending?.();
  if (isBrowserTtsSupported()) window.speechSynthesis.cancel();
}
/** Speaks cleaned text and settles even when cancel() emits no browser event.
 * Playback events, not estimated durations, drive the voice stage's lifecycle. */
export function speakWithBrowserTts(
  text: string,
  {
    lang = 'en',
    persona = 'feminine',
    onStart,
    onLevel,
  }: {
    lang?: string;
    persona?: 'feminine' | 'masculine';
    onStart?: () => void;
    onLevel?: (level: number) => void;
  } = {},
): Promise<'ended' | 'cancelled'> {
  stopBrowserTts();
  if (!isBrowserTtsSupported())
    return Promise.reject(
      new Error(
        'Speech playback is unavailable in this browser. Your reply is available as text.',
      ),
    );
  const clean = browserSpeechText(text);
  if (!clean) return Promise.resolve('ended');
  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(clean),
      tag = browserSpeechLanguage(lang);
    utterance.lang = tag;
    const voices = window.speechSynthesis.getVoices(),
      sameLanguage = voices.filter(
        (voice) => voice.lang.split('-')[0].toLowerCase() === tag.split('-')[0],
      );
    const exact = sameLanguage.filter(
        (voice) => voice.lang.toLowerCase() === tag.toLowerCase(),
      ),
      candidates = exact.length ? exact : sameLanguage;
    // Web Speech has no standard gender field; installed voice names are best-effort hints.
    const hint =
      persona === 'masculine'
        ? /ravi|madhur|david|mark|\bmale\b/i
        : /heera|swara|zira|hazel|female|samantha/i;
    const voice = candidates.find((item) => hint.test(item.name)) ?? candidates[0];
    if (voice) utterance.voice = voice;
    let settled = false,
      cadenceTimer: number | undefined;
    const cadence = () => {
      onLevel?.(0.75);
      window.clearTimeout(cadenceTimer);
      cadenceTimer = window.setTimeout(() => onLevel?.(0), 150);
    };
    const finish = (result: 'ended' | 'cancelled', error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(cadenceTimer);
      onLevel?.(0);
      utterance.onboundary = null;
      if (cancelPending === cancel) cancelPending = undefined;
      utterance.onstart = null;
      utterance.onend = null;
      utterance.onerror = null;
      if (error) reject(error);
      else resolve(result);
    };
    const cancel = () => finish('cancelled');
    cancelPending = cancel;
    utterance.onstart = () => {
      onStart?.();
      cadence();
    };
    utterance.onboundary = cadence;
    utterance.onend = () => finish('ended');
    utterance.onerror = (event) =>
      event.error === 'canceled' || event.error === 'interrupted'
        ? finish('cancelled')
        : finish(
            'cancelled',
            new Error(
              'This browser voice could not play the reply. You can read it in chat.',
            ),
          );
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(
        'cancelled',
        new Error('Speech playback could not start. Your reply is available as text.'),
      );
    }
  });
}
