// Handles voice conversation and microphone dictation for AyuTann and AyuMann. It sends
// recordings through the chat speech route or uses browser voice, and compact dictation
// returns text to the draft.

import { browserSpeechLanguage } from '../../services/browserSpeech';

import { VoiceGenderButton } from '../voice/VoiceGenderButton';
/** Runs hands-free speech turns and reply playback; compact dictation returns an editable draft. */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, MicOff } from 'lucide-react';
import { Pause, Play, Square } from '../../components/animate-ui/icons/AnimatedIcons';
import { ApiError, type Module, type Persona, type Reply } from '../../services/api';
import {
  localSpeech,
  speechLanguageHint,
  type LocalStatus,
} from '../../services/temporaryChatClient';
import {
  browserPlayback,
  installedVoices,
  mediaPlayback,
  getVoicePlaybackElement,
  type Playback,
} from './playback';
import { chunkedPlayback, splitSpeech } from './chunked-playback';
import { streamPlayback } from './stream-playback';
import { startRecording } from './recording';
import { BrowserConversationVoice } from './BrowserConversationVoice';
import { VoiceOrbBoundary } from './VoiceStageBoundary';

const VoiceOrb = lazy(() => import('./VoiceOrb').then((module) => ({ default: module.VoiceOrb })));
type VoiceProps = {
  capability: LocalStatus['voice'];
  module: Module;
  persona: Persona;
  consent: boolean;
  setDraft: (text: string) => void;
  turn?: { id: number; reply: Reply };
  pending: boolean;
  compact?: boolean;
  onDone?: () => void;
  onDetectedLanguage?: (code?: string) => void;
  draft?: string;
  stage?: HTMLElement | null;
  onTranscript?: (text: string, languageCode?: string) => Promise<boolean>;
  language?: string;
  onBrowserFallback?: () => void;
};
export function ConversationVoice(props: VoiceProps) {
  return props.capability.enabled ? (
    <LocalConversationVoice {...props} />
  ) : (
    <BrowserConversationVoice key={props.module} {...props} />
  );
}
function LocalConversationVoice({
  capability,
  module,
  persona,
  consent,
  setDraft,
  turn,
  pending,
  compact = false,
  onDone,
  onDetectedLanguage,
  draft = '',
  stage,
  onTranscript,
  language,
  onBrowserFallback,
}: VoiceProps) {
  const mounted = useRef(true);
  const [outputLevel, setOutputLevel] = useState(0);
  const [paused, setPaused] = useState(false);
  const [meter, setMeter] = useState<number[]>(Array(18).fill(0));
  const [state, setState] = useState('Idle');
  const [error, setError] = useState('');
  const [deviceNotice, setDeviceNotice] = useState('');
  const engine = capability.edge ? 'edge' : 'browser';
  const [voices, setVoices] = useState(installedVoices);
  const rate = module === 'tann' ? 150 : 165;
  const [offerBrowserFallback, setOfferBrowserFallback] = useState(false);
  const active = useRef<AbortController | null>(null);
  const player = useRef<Playback | null>(null);
  const recorder = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null);
  const lastPlayed = useRef(turn?.id);
  const detectedSpeechLanguage = useRef<string | undefined>(undefined);
  function clear() {
    active.current?.abort();
    active.current = null;
    recorder.current = null;
    player.current?.stop();
    player.current = null;
  }
  useEffect(() => {
    mounted.current = true;
    const refresh = () => setVoices(installedVoices());
    if (!compact) {
      window.speechSynthesis?.addEventListener?.('voiceschanged', refresh);
      refresh();
    }
    if (capability.stt && (capability.localStt || consent)) void record();
    return () => {
      mounted.current = false;
      window.speechSynthesis?.removeEventListener?.('voiceschanged', refresh);
      clear();
    };
  }, []);
  useEffect(() => {
    if (
      !consent &&
      (!capability.localStt ||
        (engine === 'edge' && ['Playing', 'Preparing playback'].includes(state)))
    ) {
      clear();
      setState('Idle');
    }
  }, [consent]);
  // Turn the recording into an editable draft or continue the voice conversation.
  async function process(audio: Blob) {
    clear();
    const controller = new AbortController();
    active.current = controller;
    setState('Transcribing');
    setError('');
    try {
      const hint = capability.localStt
        ? 'en'
        : ['en', 'hi', 'od', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa'].includes(
              language || '',
            )
          ? language!
          : /^[a-z]{2}-Latn$/.test(language || '')
            ? language!.slice(0, 2)
            : 'auto';
      const query = new URLSearchParams({ language: hint, module });
      const data = await (
        await localSpeech('transcribe?' + query, audio, 'audio/wav', controller.signal, consent)
      ).json();
      controller.signal.throwIfAborted();
      detectedSpeechLanguage.current = speechLanguageHint(data.languageCode ?? data.language);
      const text = (data.transcript ?? data.text)?.trim();
      if (!text) {
        if (!compact) {
          void record();
          return;
        }
        throw new Error('No speech was recognized. Try another short recording.');
      }
      const transcript = compact ? [draft.trimEnd(), text].filter(Boolean).join(' ') : text;
      if (transcript.length > 2000)
        throw new Error('The transcript is too long for a chat turn. Record a shorter clip.');
      if (compact) {
        setDraft(transcript);
        onDetectedLanguage?.(data.languageCode ?? data.language);
        setState('Review the transcript before sending.');
        onDone?.();
      } else if (onTranscript) {
        setDraft(text);
        setState('Thinking');
        const delivered = await onTranscript(text, data.languageCode ?? data.language);
        if (!delivered && mounted.current) {
          setState('Idle');
          setError('The turn could not be sent. Check the connection or processing permission.');
        }
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError((failure as Error).message);
        setState('Idle');
        setOfferBrowserFallback(
          failure instanceof ApiError &&
            (failure.status === 0 || failure.status === 429 || failure.status >= 500),
        );
      }
    }
  }
  function finish() {
    try {
      const audio = recorder.current?.stop();
      recorder.current = null;
      if (audio && (capability.localStt || consent)) void process(audio);
    } catch (failure) {
      setError((failure as Error).message);
      setState('Idle');
    }
  }
  async function record() {
    clear();
    setError('');
    setDeviceNotice('');
    setOfferBrowserFallback(false);
    const controller = new AbortController();
    active.current = controller;
    setPaused(false);
    setState('Requesting microphone');
    try {
      const recording = await startRecording(
        controller.signal,
        finish,
        (value) => {
          setMeter((previous) => [...previous.slice(1), value]);
        },
        true,
        setDeviceNotice,
        true,
      );
      controller.signal.throwIfAborted();
      recorder.current = recording;
      setState('Listening');
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError((failure as Error).message);
        setState('Idle');
      }
    }
  }
  /** Starts the voice that can laugh, pause and sound sad. Nothing is returned if it cannot. */
  async function perform(
    reply: Reply,
    languageCode: string,
    signal: AbortSignal,
    change: (status: string) => void,
  ) {
    if (!reply.speech) return undefined;
    try {
      const response = await localSpeech(
        'perform',
        JSON.stringify({ module, ...reply.speech, voice: persona, languageCode }),
        'application/json',
        signal,
        true,
      );
      return response.body ? streamPlayback(response.body, change, setOutputLevel) : undefined;
    } catch {
      return undefined;
    }
  }
  async function speak(reply: Reply) {
    clear();
    const controller = new AbortController();
    active.current = controller;
    setError('');
    setPaused(false);
    setState('Preparing playback');
    const change = (status: string) => {
      if (!controller.signal.aborted) {
        setState(status);
        if (status === 'Finished' && !compact)
          queueMicrotask(() => {
            if (mounted.current && !controller.signal.aborted) void record();
          });
      }
    };
    const fail = () => {
      change('Playback unavailable');
      if (!controller.signal.aborted) setError('Playback failed. Try an installed browser voice.');
    };
    const detectedLocale = detectedSpeechLanguage.current;
    const replyLocale =
      (
        {
          en: 'en-IN',
          hi: 'hi-IN',
          hinglish: 'hi-IN',
          od: 'od-IN',
          'od-Latn': 'od-IN',
          bn: 'bn-IN',
          ta: 'ta-IN',
          te: 'te-IN',
          mr: 'mr-IN',
          gu: 'gu-IN',
          kn: 'kn-IN',
          ml: 'ml-IN',
          pa: 'pa-IN',
        } as Record<string, string>
      )[reply.language] ??
      (/^[a-z]{2}-Latn$/.test(reply.language) ? reply.language.slice(0, 2) + '-IN' : undefined);
    const synthesisLocale =
      ['en', 'auto'].includes(reply.language) && detectedLocale
        ? detectedLocale
        : replyLocale || detectedLocale || 'en-IN';
    const hindi = ['hi', 'hinglish', 'hi-Latn'].includes(reply.language);
    const odia = reply.language === 'od';
    try {
      if (reply.language === 'od-Latn' && !capability.sarvam)
        throw new Error(
          'Romanized Odia playback is unavailable. Select Odia script to use an Odia voice.',
        );
      const native = voices.some((voice) =>
        (odia ? /^or(?:-|$)/i : /^hi(?:-|$)/i).test(voice.lang),
      );
      const local = capability.localTts && (odia || hindi) && engine === 'browser' && !native;
      // Edge has no configured Odia voice. Keep Odia playback on the device.
      if (capability.sarvam) {
        if (!consent) throw new Error('Allow external processing before speech playback.');
        // The expressive voice comes first; if it cannot start, the ordinary voice below speaks.
        const performed = await perform(reply, synthesisLocale, controller.signal, change);
        controller.signal.throwIfAborted();
        if (performed) player.current = performed;
        else
          try {
            const playback = await chunkedPlayback(
              splitSpeech(reply.text),
              async (part) => {
                const response = await localSpeech(
                  'synthesize',
                  JSON.stringify({
                    module,
                    text: part,
                    voice: persona,
                    languageCode: detectedSpeechLanguage.current,
                    locale: synthesisLocale,
                  }),
                  'application/json',
                  controller.signal,
                  true,
                );
                return response.blob();
              },
              (audio, notify) =>
                mediaPlayback(audio, notify, fail, setOutputLevel, getVoicePlaybackElement()),
              change,
            );
            controller.signal.throwIfAborted();
            player.current = playback;
          } catch (failure) {
            controller.signal.throwIfAborted();
            setError('Cloud playback unavailable. Using an installed browser voice.');
            // Keep the normal player controls and cleanup for the browser fallback below.
            const fallback = voices.find(
              (voice) =>
                voice.lang.split('-')[0].toLowerCase() ===
                browserSpeechLanguage(synthesisLocale).split('-')[0],
            );
            if (!fallback) throw failure;
            player.current = browserPlayback(
              reply.text,
              fallback,
              change,
              fail,
              rate / 165,
              setOutputLevel,
            );
          }
      } else if (local) {
        const response = await localSpeech(
          'synthesize',
          JSON.stringify({
            engine: 'local',
            text: reply.text.slice(0, 600),
            locale: odia ? 'or-IN' : 'hi-IN',
            rate,
          }),
          'application/json',
          controller.signal,
        );
        const audio = await response.blob();
        controller.signal.throwIfAborted();
        player.current = mediaPlayback(
          audio,
          change,
          fail,
          setOutputLevel,
          getVoicePlaybackElement(),
        );
        if (reply.text.length > 600)
          setError(
            'The local voice reads the first 600 characters. The full reply is shown in chat.',
          );
      } else if (engine === 'edge' && !odia) {
        if (!consent) throw new Error('Confirm external processing before using Edge playback.');
        const response = await localSpeech(
          'synthesize',
          JSON.stringify({
            text: reply.text.slice(0, 1000),
            locale: hindi ? 'hi-IN' : 'en-IN',
            voice: persona,
          }),
          'application/json',
          controller.signal,
        );
        const audio = await response.blob();
        controller.signal.throwIfAborted();
        player.current = mediaPlayback(
          audio,
          change,
          fail,
          setOutputLevel,
          getVoicePlaybackElement(),
        );
        if (reply.text.length > 1000)
          setError(
            'Edge preview reads the first 1000 characters. Use an installed browser voice to hear the full reply.',
          );
      } else {
        const hindiVoices = voices.filter((item) => /^hi(?:-|$)/i.test(item.lang));
        const odiaVoices = voices.filter((item) => /^or(?:-|$)/i.test(item.lang));
        if (odia && !odiaVoices.length)
          throw new Error(
            'No installed Odia voice is available. The reply is still available as text.',
          );
        if (hindi && !hindiVoices.length)
          throw new Error(
            'No installed Hindi voice is available. The reply is still available as text.',
          );
        const candidates = odia
          ? odiaVoices
          : hindi
            ? hindiVoices
            : voices.filter((item) => /^en(?:-|$)/i.test(item.lang));
        const indianEnglish = candidates.filter((item) => item.lang.toLowerCase() === 'en-in');
        const automatic = indianEnglish.length ? indianEnglish : candidates;
        const preferred =
          persona === 'masculine' ? /ravi|madhur|david/i : /heera|swara|zira|hazel/i;
        const voice = automatic.find((item) => preferred.test(item.name)) ?? automatic[0];
        if (!voice || !window.SpeechSynthesisUtterance)
          throw new Error('No installed browser voice is available for this reply language.');
        player.current = browserPlayback(
          reply.text,
          voice,
          change,
          fail,
          rate / 165,
          setOutputLevel,
        );
      }
      await player.current.play();
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError((failure as Error).message);
        setState('Playback unavailable');
      }
    }
  }
  useEffect(() => {
    if (!compact && turn && turn.id !== lastPlayed.current) {
      lastPlayed.current = turn.id;
      void speak(turn.reply);
    }
  }, [turn?.id]);
  useEffect(() => {
    if (pending) {
      clear();
      setPaused(false);
      setError('');
      setState('Thinking');
    }
  }, [pending]);
  const recording = state === 'Listening' || state === 'Requesting microphone';
  const mayTranscribe = capability.stt && (capability.localStt || consent);
  const busy = state === 'Transcribing' || state === 'Requesting microphone' || pending;
  const speaking = state === 'Playing';
  const togglePause = () => {
    if (state === 'Listening') {
      if (paused) recorder.current?.resume();
      else recorder.current?.pause();
      setPaused(!paused);
    } else if (speaking) player.current?.pause();
    else if (state === 'Paused') void player.current?.resume();
    else if (state === 'Ready to play') void player.current?.play();
    else if (mayTranscribe && !busy) void record();
  };
  const pauseLabel =
    state === 'Listening'
      ? paused
        ? compact
          ? 'Resume dictation'
          : 'Resume microphone'
        : compact
          ? 'Pause dictation'
          : 'Pause microphone'
      : speaking
        ? 'Pause playback'
        : state === 'Paused'
          ? 'Resume playback'
          : state === 'Ready to play'
            ? 'Play reply'
            : 'Start recording';
  const status =
    error ||
    (!capability.stt
      ? 'Microphone transcription is unavailable'
      : paused || state === 'Paused'
        ? 'Paused'
        : // The reply's audio is still being fetched while "Preparing playback"; show
          // "Speaking…" only once sound actually starts.
          pending || ['Thinking', 'Transcribing', 'Preparing playback'].includes(state)
          ? 'Thinking…'
          : speaking
            ? 'Speaking…'
            : recording
              ? 'Listening…'
              : state);
  const orbState =
    pending || ['Thinking', 'Transcribing', 'Preparing playback'].includes(state)
      ? 'thinking'
      : speaking
        ? 'speaking'
        : recording && !paused
          ? 'listening'
          : error
            ? 'error'
            : 'idle';
  const controls = (
    <section
      className={compact ? 'composer-dictation input-capsule' : 'voice-call-controls'}
      aria-label={compact ? 'Dictation' : 'Voice controls'}
    >
      {compact && (
        <div className="speech-input-pill dictation-input">
          <span className="audio-wave" aria-hidden="true">
            {meter.slice(-12).map((volume, index) => (
              <i
                key={index}
                style={{ transform: `scaleY(${paused ? 0.12 : 0.12 + volume * 0.88})` }}
              />
            ))}
          </span>
        </div>
      )}
      <button
        className="icon-button speech-round"
        type="button"
        aria-label={pauseLabel}
        disabled={
          busy || (!mayTranscribe && !speaking && state !== 'Paused' && state !== 'Ready to play')
        }
        onClick={togglePause}
      >
        {compact ? (
          paused ? (
            <Play size={19} />
          ) : (
            <Pause size={19} />
          )
        ) : pauseLabel.startsWith('Pause') ? (
          <Mic size={19} />
        ) : (
          <MicOff size={19} />
        )}
      </button>
      {!compact && <VoiceGenderButton />}
      <button
        className="icon-button speech-round"
        type="button"
        aria-label={compact ? 'Stop and transcribe' : 'End voice call'}
        disabled={compact && state === 'Transcribing'}
        onClick={() => {
          if (compact && state === 'Listening') finish();
          else {
            clear();
            onDone?.();
          }
        }}
      >
        <Square size={18} />
      </button>
    </section>
  );
  if (compact)
    return (
      <>
        {controls}
        <span
          className={error ? 'error' : deviceNotice ? 'composer-note' : 'sr-only'}
          role="status"
        >
          {error ? status : deviceNotice || status}
        </span>
        {offerBrowserFallback && onBrowserFallback && (
          <button type="button" onClick={onBrowserFallback}>
            Try browser dictation
          </button>
        )}
      </>
    );
  const content = (
    <div className="voice-stage" aria-label="Voice conversation">
      <VoiceOrbBoundary>
        <Suspense fallback={<div className="voice-bars-orb" />}>
          <VoiceOrb
            state={orbState}
            volume={paused || state === 'Paused' ? 0 : speaking ? outputLevel : (meter.at(-1) ?? 0)}
          />
        </Suspense>
      </VoiceOrbBoundary>
      <p role="status" className="voice-stage-caption">
        {status}
        {recording && deviceNotice && ' · ' + deviceNotice}
      </p>
      {state === 'Ready to play' && (
        <button type="button" onClick={() => void player.current?.play()}>
          Play Reply
        </button>
      )}
      {controls}
    </div>
  );
  return stage ? createPortal(content, stage) : null;
}
