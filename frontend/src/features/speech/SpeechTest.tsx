// Shows the local tool for testing microphone capture, transcription and playback. Developers
// can use it to check the speech pieces shared by both assistants before opening a chat.

/** Tests microphone, transcription and playback independently of a conversation. */

import { useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/Modal';
import { speechRequest } from './api';
import {
  browserPlayback,
  installedVoices,
  mediaPlayback,
  type Playback,
  type PlaybackState,
} from './playback';
import { startRecording } from './recording';
import './speech.css';

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'The speech test failed.';

export default function SpeechTest({ close }: { close: () => void }) {
  const [token, setToken] = useState('');
  const [synthetic, setSynthetic] = useState(false);
  const [language, setLanguage] = useState('auto');
  const [captureStatus, setCaptureStatus] = useState('Idle');
  const [captureError, setCaptureError] = useState('');
  const [clip, setClip] = useState<Blob | null>(null);
  const [transcript, setTranscript] = useState('');
  const [transcribeBusy, setTranscribeBusy] = useState(false);
  const [ttsProvider, setTtsProvider] = useState('browser');
  const [phrase, setPhrase] = useState('The blue kite is above the garden.');
  const [locale, setLocale] = useState('en-IN');
  const [voice, setVoice] = useState('feminine');
  const [localVoice, setLocalVoice] = useState('');
  const [voices, setVoices] = useState(installedVoices);
  const [playStatus, setPlayStatus] = useState('Idle');
  const [playError, setPlayError] = useState('');
  const [playTiming, setPlayTiming] = useState('');
  const recorder = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null);
  const capture = useRef<AbortController | null>(null);
  const transcription = useRef<AbortController | null>(null);
  const synthesis = useRef<AbortController | null>(null);
  const player = useRef<Playback | null>(null);
  const pendingCapture =
    captureStatus === 'Requesting microphone' || captureStatus === 'Recording';

  useEffect(() => {
    const refresh = () => setVoices(installedVoices());
    window.speechSynthesis?.addEventListener('voiceschanged', refresh);
    refresh();
    return () => {
      window.speechSynthesis?.removeEventListener('voiceschanged', refresh);
      capture.current?.abort();
      transcription.current?.abort();
      synthesis.current?.abort();
      player.current?.stop();
      recorder.current = null;
      player.current = null;
    };
  }, []);

  function stopRecording() {
    if (!recorder.current) {
      capture.current?.abort();
      setCaptureStatus('Idle');
      return;
    }
    try {
      setClip(recorder.current.stop());
      setCaptureStatus('Recording ready');
    } catch (error) {
      setCaptureError(errorMessage(error));
      setCaptureStatus('Idle');
    } finally {
      recorder.current = null;
      capture.current = null;
    }
  }

  async function record() {
    const controller = new AbortController();
    capture.current = controller;
    setClip(null);
    setTranscript('');
    setCaptureError('');
    setCaptureStatus('Requesting microphone');
    try {
      recorder.current = await startRecording(controller.signal, stopRecording);
      controller.signal.throwIfAborted();
      setCaptureStatus('Recording');
    } catch (error) {
      if (!controller.signal.aborted) {
        setCaptureError(errorMessage(error));
        setCaptureStatus('Idle');
      }
    }
  }

  async function transcribe() {
    if (!clip || !synthetic || !token.trim() || transcription.current) return;
    const controller = new AbortController();
    transcription.current = controller;
    setCaptureError('');
    setTranscribeBusy(true);
    setCaptureStatus('Transcribing');
    try {
      const response = await speechRequest(
        'transcribe?language=' + language,
        token,
        controller.signal,
        { body: clip, contentType: 'audio/wav' },
      );
      const result = await response.json();
      controller.signal.throwIfAborted();
      setTranscript(result.text);
      setCaptureStatus(
        `${result.model} · ${result.language ?? 'language unavailable'} · ${result.latencyMs} ms provider request`,
      );
    } catch (error) {
      if (!controller.signal.aborted) {
        setCaptureError(errorMessage(error));
        setCaptureStatus('Audio ready');
      }
    } finally {
      if (transcription.current === controller) transcription.current = null;
      if (!controller.signal.aborted) setTranscribeBusy(false);
    }
  }

  function stopPlayback() {
    synthesis.current?.abort();
    synthesis.current = null;
    player.current?.stop();
    player.current = null;
    setPlayStatus('Stopped');
  }

  const selectedVoice =
    voices.find((item) => item.voiceURI === localVoice) ??
    voices.find((item) => item.lang === locale) ??
    voices[0];

  async function play() {
    if (playStatus === 'Ready to play') {
      await player.current?.play();
      return;
    }
    stopPlayback();
    setPlayError('');
    setPlayTiming('');
    const controller = new AbortController();
    synthesis.current = controller;
    const start = performance.now();
    let providerTiming = '';
    let started = false;
    const notify = (state: PlaybackState) => {
      if (controller.signal.aborted) return;
      if (state === 'Playing' && !started) {
        started = true;
        setPlayTiming(
          `${Math.round(performance.now() - start)} ms to playback${providerTiming}`,
        );
      }
      setPlayStatus(state);
    };
    const failed = (message: string) => {
      if (controller.signal.aborted) return;
      player.current?.stop();
      player.current = null;
      setPlayStatus('Unavailable');
      setPlayError(message);
    };
    try {
      setPlayStatus('Preparing audio');
      if (ttsProvider === 'browser') {
        if (!selectedVoice || !window.SpeechSynthesisUtterance)
          throw new Error('This browser has no installed speech voice.');
        player.current = browserPlayback(phrase, selectedVoice, notify, () =>
          failed('The installed browser voice could not play.'),
        );
      } else {
        if (!synthetic || !token.trim()) return;
        const response = await speechRequest('synthesize', token, controller.signal, {
          body: JSON.stringify({ text: phrase, locale, voice }),
          contentType: 'application/json',
        });
        providerTiming = ` · ${response.headers.get('X-Speech-Latency-Ms') ?? '—'} ms synthesis`;
        const blob = await response.blob();
        controller.signal.throwIfAborted();
        player.current = mediaPlayback(blob, notify, () =>
          failed(
            'Could not play the Edge TTS audio. You can try an installed browser voice.',
          ),
        );
      }
      await player.current.play();
    } catch (error) {
      failed(errorMessage(error));
    }
  }

  return (
    <Modal
      title="Speech test"
      subtitle="Local development · Voice chat coming soon"
      kind="speech-test-dialog"
      onClose={close}
    >
      <div className="dialog-body grid gap-4 min-w-0">
        <p className="hint">
          Use fictional phrases only. Transcription and Edge playback send test material
          to external providers. The installed browser voice plays locally.
        </p>
        <label>
          Local speech test token
          <input
            type="password"
            value={token}
            maxLength={128}
            autoComplete="off"
            onChange={(event) => setToken(event.target.value)}
          />
        </label>
        <label className="switch-line">
          <input
            type="checkbox"
            checked={synthetic}
            onChange={(event) => setSynthetic(event.target.checked)}
          />{' '}
          I’m using only synthetic test material.
        </label>

        <section className="grid gap-4 min-w-0" aria-labelledby="speech-capture">
          <h3 id="speech-capture">Transcription</h3>
          <label>
            Recording language
            <select
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="auto">Auto detect (try for mixed speech)</option>
              <option value="en">English</option>
              <option value="hi">Hindi</option>
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
            <button
              className="secondary"
              disabled={pendingCapture || transcribeBusy}
              onClick={() => void record()}
            >
              Record
            </button>
            <button
              className="secondary"
              disabled={!pendingCapture}
              onClick={stopRecording}
            >
              {captureStatus === 'Requesting microphone'
                ? 'Cancel recording'
                : 'Stop recording'}
            </button>
            <button
              className="primary"
              disabled={
                !clip || !synthetic || !token.trim() || pendingCapture || transcribeBusy
              }
              onClick={() => void transcribe()}
            >
              Transcribe
            </button>
          </div>
          <label>
            Or choose a WAV file
            <input
              type="file"
              accept=".wav,audio/wav"
              disabled={pendingCapture || transcribeBusy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                setTranscript('');
                setCaptureError(
                  file.size > 3_000_000 ? 'Choose a WAV file under 3 MB.' : '',
                );
                setClip(file.size <= 3_000_000 ? file : null);
                setCaptureStatus(file.size <= 3_000_000 ? 'Audio ready' : 'Idle');
              }}
            />
          </label>
          <p className="hint">Up to 15 seconds. WAV uploads must use mono 16-bit PCM.</p>
          <p role="status">{captureStatus}</p>
          {captureError && (
            <p className="error" role="alert">
              {captureError}
            </p>
          )}
          <label>
            Editable transcript
            <textarea
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              rows={3}
            />
          </label>
        </section>

        <section className="grid gap-4 min-w-0" aria-labelledby="speech-playback">
          <h3 id="speech-playback">Playback</h3>
          <label>
            Test phrase
            <textarea
              value={phrase}
              maxLength={1000}
              rows={2}
              onChange={(event) => setPhrase(event.target.value)}
            />
          </label>
          <label>
            Speech engine
            <select
              value={ttsProvider}
              onChange={(event) => {
                stopPlayback();
                setPlayError('');
                setTtsProvider(event.target.value);
              }}
            >
              <option value="browser">Installed browser voice</option>
              <option value="edge">Edge TTS (experimental)</option>
            </select>
          </label>
          {ttsProvider === 'browser' ? (
            <label>
              Installed voice
              <select
                value={selectedVoice?.voiceURI ?? ''}
                onChange={(event) => setLocalVoice(event.target.value)}
              >
                {!voices.length && <option value="">No installed voices</option>}
                {voices.map((item) => (
                  <option key={item.voiceURI} value={item.voiceURI}>
                    {item.name} · {item.lang}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                Voice language
                <select
                  value={locale}
                  onChange={(event) => setLocale(event.target.value)}
                >
                  <option value="en-IN">English (India)</option>
                  <option value="hi-IN">Hindi (India)</option>
                </select>
              </label>
              <label>
                Voice style
                <select value={voice} onChange={(event) => setVoice(event.target.value)}>
                  <option value="feminine">Feminine</option>
                  <option value="masculine">Masculine</option>
                </select>
              </label>
            </>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
            <button
              className="primary"
              disabled={
                !phrase.trim() ||
                ['Playing', 'Paused', 'Preparing audio'].includes(playStatus) ||
                (ttsProvider === 'edge' ? !token.trim() || !synthetic : !selectedVoice)
              }
              onClick={() => void play()}
            >
              Play
            </button>
            <button
              className="secondary"
              disabled={playStatus !== 'Playing'}
              onClick={() => player.current?.pause()}
            >
              Pause
            </button>
            <button
              className="secondary"
              disabled={playStatus !== 'Paused'}
              onClick={() => void player.current?.resume()}
            >
              Resume
            </button>
            <button
              className="secondary"
              disabled={
                !['Playing', 'Paused', 'Preparing audio', 'Ready to play'].includes(
                  playStatus,
                )
              }
              onClick={stopPlayback}
            >
              Stop
            </button>
          </div>
          <p role="status">
            {playStatus}
            {playTiming && ' · ' + playTiming}
          </p>
          {playError && (
            <p className="error" role="alert">
              {playError}
            </p>
          )}
        </section>
      </div>
    </Modal>
  );
}
