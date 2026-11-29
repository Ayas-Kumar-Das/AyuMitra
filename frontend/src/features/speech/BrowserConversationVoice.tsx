// Runs a voice call for either assistant using the browser's speech recognition and playback.
// It sends recognized text through normal chat and reads the resulting reply aloud.

import { VoiceGenderButton } from '../voice/VoiceGenderButton';
/** Browser-only voice turn-taking. It owns recognition/playback cleanup and never
 * calls local recording or synthesis endpoints. The existing local adapter is separate.
 */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { VoiceOrbBoundary } from './VoiceStageBoundary';
import { Mic, MicOff } from 'lucide-react';
import { Square } from '../../components/animate-ui/icons/AnimatedIcons';
import { useMicrophoneLevel } from './microphone-level';
import type { Persona, Reply } from '../../services/api';
import {
  createBrowserDictation,
  speakWithBrowserTts,
  stopBrowserTts,
} from '../../services/browserSpeech';
const VoiceOrb = lazy(() =>
  import('./VoiceOrb').then((module) => ({ default: module.VoiceOrb })),
);
export function BrowserConversationVoice({
  persona,
  language = 'en',
  consent,
  turn,
  pending,
  stage,
  onTranscript,
  onDone,
}: {
  persona: Persona;
  language?: string;
  consent: boolean;
  turn?: { id: number; reply: Reply };
  pending: boolean;
  stage?: HTMLElement | null;
  onTranscript?: (text: string) => Promise<boolean>;
  onDone?: () => void;
}) {
  const [phase, setPhase] = useState('Ready'),
    [error, setError] = useState(''),
    [muted, setMuted] = useState(false);
  // A generation counter prevents cancelled recognition/playback callbacks from
  // restarting the microphone after an interruption, module change or unmount.
  const controller = useRef(createBrowserDictation()),
    alive = useRef(false),
    epoch = useRef(0),
    last = useRef(turn?.id),
    mutedRef = useRef(false);
  const latest = useRef({ onTranscript, language, consent });
  latest.current = { onTranscript, language, consent };
  const inputLevel = useMicrophoneLevel(phase === 'Listening' && consent);
  const [outputLevel, setOutputLevel] = useState(0);
  const reconnectTimer = useRef<number | undefined>(undefined);
  const cancel = () => {
    window.clearTimeout(reconnectTimer.current);
    epoch.current++;
    controller.current.dispose();
    stopBrowserTts();
  };
  function listen(retries = 0, retryNotice = '') {
    cancel();
    if (!alive.current || mutedRef.current || !latest.current.consent) return;
    const version = epoch.current;
    let final = '',
      failed = false;
    setError(retryNotice);
    setPhase('Listening');
    const reconnect = () => {
      reconnectTimer.current = window.setTimeout(
        () => {
          if (version === epoch.current) listen(retries + 1, retryNotice);
        },
        250 * 2 ** retries,
      );
    };
    controller.current.start({
      lang: latest.current.language,
      onFinal: (text) => {
        final = [final, text].filter(Boolean).join(' ');
      },
      onError: (message, code) => {
        failed = true;
        if (alive.current && version === epoch.current) {
          if ((code === 'no-speech' || code === 'network') && retries < 2) reconnect();
          else {
            setError(message);
            setPhase('Ready');
          }
        }
      },
      onEnd: () => {
        if (!alive.current || version !== epoch.current || mutedRef.current || failed)
          return;
        if (!final.trim()) {
          if (retries < 2) reconnect();
          else setPhase('Ready');
          return;
        }
        if (final.length > 2000) {
          setError('Try a shorter spoken message.');
          setPhase('Ready');
          return;
        }
        setError('');
        setPhase('Thinking');
        const resumeAfterFailure = () => {
          if (alive.current && version === epoch.current)
            listen(0, 'The message could not be sent. Speak again or retry your draft.');
        };
        void latest.current
          .onTranscript?.(final)
          .then((sent) => {
            if (!sent) resumeAfterFailure();
          })
          .catch(resumeAfterFailure);
      },
    });
  }
  useEffect(() => {
    alive.current = true;
    listen();
    return () => {
      alive.current = false;
      cancel();
    };
  }, []);
  useEffect(() => {
    if (!consent) {
      cancel();
      setPhase('Ready');
    }
  }, [consent]);
  useEffect(() => {
    if (pending) {
      window.clearTimeout(reconnectTimer.current);
      controller.current.dispose();
      stopBrowserTts();
      setPhase('Thinking');
      setError('');
    }
  }, [pending]);
  useEffect(() => {
    if (!turn || turn.id === last.current) return;
    last.current = turn.id;
    cancel();
    if (mutedRef.current || !consent) {
      setPhase('Ready');
      return;
    }
    const version = epoch.current;
    setPhase('Preparing playback');
    void speakWithBrowserTts(turn.reply.text, {
      lang: turn.reply.language === 'auto' ? language : turn.reply.language,
      persona,
      onLevel: setOutputLevel,
      onStart: () => {
        if (alive.current && version === epoch.current) setPhase('Speaking');
      },
    })
      .then((result) => {
        if (
          result === 'ended' &&
          alive.current &&
          version === epoch.current &&
          !mutedRef.current
        )
          listen();
      })
      .catch((failure) => {
        if (alive.current && version === epoch.current) {
          setError((failure as Error).message);
          setPhase('Ready');
        }
      });
  }, [turn?.id]);
  const pause = () => {
    if (phase === 'Speaking') {
      window.speechSynthesis.pause();
      setPhase('Paused');
      return;
    }
    if (phase === 'Paused') {
      window.speechSynthesis.resume();
      setPhase('Speaking');
      return;
    }
    if (phase === 'Listening') {
      mutedRef.current = true;
      setMuted(true);
      cancel();
      setPhase('Ready');
      return;
    }
    mutedRef.current = false;
    setMuted(false);
    listen();
  };
  const state = error
    ? 'error'
    : phase === 'Thinking'
      ? 'thinking'
      : phase === 'Speaking'
        ? 'speaking'
        : phase === 'Listening'
          ? 'listening'
          : 'idle';
  const pausing = phase === 'Listening' || phase === 'Speaking';
  const content = (
    <div className="voice-stage" aria-label="Voice conversation">
      <VoiceOrbBoundary>
      <Suspense fallback={<div className="voice-bars-orb" />}>
        <VoiceOrb
          state={state}
          volume={
            phase === 'Speaking' ? outputLevel : phase === 'Listening' ? inputLevel : 0
          }
        />
      </Suspense>
      </VoiceOrbBoundary>
      <p role="status" className="voice-stage-caption">
        {error ||
          (phase === 'Thinking'
            ? 'Thinking…'
            : phase === 'Speaking'
              ? 'Speaking…'
              : phase === 'Listening'
                ? 'Listening…'
                : muted
                  ? 'Microphone paused'
                  : phase)}
      </p>
      <section className="voice-call-controls" aria-label="Voice controls">
        <button
          type="button"
          className="icon-button speech-round"
          disabled={pending || !consent}
          aria-label={
            phase === 'Speaking'
              ? 'Pause playback'
              : phase === 'Paused'
                ? 'Resume playback'
                : phase === 'Listening'
                  ? 'Pause microphone'
                  : 'Resume microphone'
          }
          onClick={pause}
        >
          {pausing ? <Mic size={19} /> : <MicOff size={19} />}
        </button>
        <VoiceGenderButton />
        <button
          type="button"
          className="icon-button speech-round"
          aria-label="End voice call"
          onClick={() => {
            cancel();
            onDone?.();
          }}
        >
          <Square size={18} />
        </button>
      </section>
    </div>
  );
  return stage ? createPortal(content, stage) : null;
}
