// Shows the Gemini Live call screen for AyuTann and AyuMann, including microphone controls and
// call state. It connects the Live client to the chat dialog and hands back completed turns.

/** Starts Gemini Live on open and releases its transcript when the call ends. */
import { Mic, MicOff, Square } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { usePreferredGender } from './preferred-gender';
import { VoiceGenderButton } from './VoiceGenderButton';
import type { Module } from '../../services/api';
import { createGeminiLive, type LiveTranscript } from './gemini-live-client';
import { primeLiveAudio } from '../../services/audio-devices';

const VoiceOrb = lazy(() =>
  import('../speech/VoiceOrb').then((module) => ({ default: module.VoiceOrb })),
);

export function GeminiLiveCall({
  module,
  language,
  onTurn,
  onDone,
}: {
  module: Module;
  language?: string;
  onTurn: (turn: LiveTranscript, incomplete?: boolean) => void;
  onDone: () => void;
}) {
  const gender = usePreferredGender();
  const call = useRef<ReturnType<typeof createGeminiLive> | null>(null);
  const [state, setState] = useState('Connecting…');
  const [resumeAttempt, setResumeAttempt] = useState(0);
  const ending = useRef(false);
  const paused = state === 'Call paused — tap to resume';
  const [deviceNotice, setDeviceNotice] = useState('');
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [input, setInput] = useState(0),
    [output, setOutput] = useState(0),
    [stopping, setStopping] = useState(false);
  const [checkMic, setCheckMic] = useState(false);
  const silentListening = state === 'Listening' && input === 0;
  useEffect(() => {
    setCheckMic(false);
    if (!silentListening) return;
    const timer = window.setTimeout(() => setCheckMic(true), 3000);
    return () => window.clearTimeout(timer);
  }, [silentListening]);
  const completed = useRef<(LiveTranscript & { incomplete?: boolean })[]>([]);
  const partial = useRef<LiveTranscript | null>(null);

  useEffect(() => {
    let handoffTimer: number | undefined;
    setState('Connecting…');
    setDeviceNotice('');
    setInput(0);
    const live = createGeminiLive({
      module,
      gender,
      language,
      consent: true,
      onState: setState,
      onDeviceNotice: setDeviceNotice,
      onInputLevel: setInput,
      onOutputLevel: setOutput,
      onProgress: (turn) => {
        partial.current = turn;
      },
      onTurn: (turn) => {
        completed.current.push(turn);
        if (turn.safety) {
          setStopping(true);
          handoffTimer = window.setTimeout(() => void end(), 700);
        }
      },
      onIdle: () => void end(),
    });
    call.current = live;
    if (mutedRef.current) live.mute(true);
    void live.start();
    return () => {
      clearTimeout(handoffTimer);
      const unfinished = partial.current;
      if (unfinished && (unfinished.input.trim() || unfinished.output.trim()))
        completed.current.push({ ...unfinished, incomplete: true });
      partial.current = null;
      live.close();
    };
  }, [module, language, gender, resumeAttempt]);

  async function end() {
    if (ending.current) return;
    ending.current = true;
    setStopping(true);
    await call.current?.finish();
    completed.current.forEach((turn) => onTurn(turn, turn.incomplete));
    const remaining = partial.current;
    if (remaining && (remaining.input.trim() || remaining.output.trim()))
      onTurn(remaining, true);
    onDone();
  }

  const orbState =
    state === 'Speaking'
      ? 'speaking'
      : state === 'Listening'
        ? 'listening'
        : state === 'Connecting…' || state.startsWith('Reconnecting…')
          ? 'connecting'
          : muted || paused
            ? 'idle'
            : 'thinking';
  return (
    <div className="voice-stage" aria-label="Voice conversation">
      <Suspense fallback={<div className="voice-bars-orb" />}>
        <VoiceOrb
          state={orbState}
          volume={orbState === 'speaking' ? output : orbState === 'listening' ? input : 0}
        />
      </Suspense>
      <p className="voice-stage-caption" role="status">
        {silentListening && checkMic ? 'Listening · Check mic input' : state}
        {deviceNotice && ' · ' + deviceNotice}
      </p>
      <section className="voice-call-controls" aria-label="Voice controls">
        {paused ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              primeLiveAudio(module);
              setResumeAttempt((attempt) => attempt + 1);
            }}
          >
            Resume call
          </button>
        ) : (
          <button
            type="button"
            className="icon-button speech-round"
            disabled={stopping}
            aria-label={muted ? 'Resume microphone' : 'Pause microphone'}
            onClick={() => {
              mutedRef.current = !muted;
              call.current?.mute(!muted);
              setMuted(!muted);
            }}
          >
            {muted ? <MicOff size={19} /> : <Mic size={19} />}
          </button>
        )}
        <VoiceGenderButton disabled={stopping || paused} />
        <button
          type="button"
          className="icon-button speech-round"
          disabled={stopping}
          aria-label="End voice call"
          onClick={() => void end()}
        >
          <Square size={17} />
        </button>
      </section>
    </div>
  );
}
