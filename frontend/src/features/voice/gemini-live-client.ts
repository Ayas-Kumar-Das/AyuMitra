// Opens the Gemini Live connection for AyuTann or AyuMann, sends microphone audio and plays
// incoming speech. The call screen uses it for live state, transcripts and AyuTann tool
// results.

/** Owns microphone capture, ephemeral Live WebSockets and queued PCM playback. */
import type { LiveConnectConfig, LiveServerMessage, Session } from '@google/genai';
import workletUrl from './pcm-capture-worklet.js?url';
import type { Citation, Module } from '../../services/api';
import { speakWithBrowserTts, stopBrowserTts } from '../../services/browserSpeech';
import {
  createMicrophoneInput,
  createLiveAudioOutput,
  takeLiveAudio,
  voiceCaptureConstraints,
} from '../../services/audio-devices';
import { createVoiceSilenceGate } from '../../services/voice-silence';

export type LiveTranscript = {
  input: string;
  output: string;
  citations: Citation[];
  safety?: string;
};
type Token = { token: string; session: string; model: string; config: LiveConnectConfig };
function safeReason(value: string | undefined, fallback: string) {
  return value && !/https?:|access_token|auth_tokens|api.key|AIza/iu.test(value)
    ? value.replace(/[\p{Cc}]/gu, ' ').slice(0, 140)
    : fallback;
}
const recovery =
  "Sorry, I can't give specific tablet counts or dosing schedules. Please confirm exact dosing with a licensed doctor or pharmacist.";
const blockedSpeech =
  /https?:\/\/|\b(?:take|increase|reduce|give)\b[^.!?\n]{0,45}\b\d+(?:\.\d+)?\s*(?:mg|mcg|grams?|ml|tablets?|capsules?)\b|\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|tablets?|capsules?)\s+(?:(?:once|twice|thrice|\d+\s+times)\s+(?:daily|a day)|every\s+\d+\s+hours?)\b/iu;
const empty = (): LiveTranscript => ({ input: '', output: '', citations: [] });

// Manage the call connection, microphone audio and spoken replies.
export function createGeminiLive(options: {
  module: Module;
  gender: 'male' | 'female';
  language?: string;
  consent: true;
  onState: (state: string) => void;
  onInputLevel?: (level: number) => void;
  onDeviceNotice?: (notice: string) => void;
  onOutputLevel?: (level: number) => void;
  onProgress: (turn: LiveTranscript) => void;
  onTurn: (turn: LiveTranscript) => void;
  onIdle?: () => void;
}) {
  const abort = new AbortController();
  const micWarmupMs = 250;
  const gate = createVoiceSilenceGate(2400, {
    // Gemini Live handles its own turn-taking, so keep its original immediate speech start.
    minimumSpeechMs: 0,
    minimumRms: 0.013,
    ambientMultiplier: 2.2,
    confirmFrames: 1,
    calibrationMs: micWarmupMs,
  });
  const preRoll: Uint8Array[] = [];
  const maxPreRollBytes = 16000 * 2 * 0.3;
  let preRollBytes = 0;
  let warmupRemaining = micWarmupMs;
  let sentAudio = false;
  let awaitingReply = false;
  let suppressPlayback = false;
  let outputBlocked = false;
  let recovering = false;
  const settling = new Set<Promise<void>>();
  const playing = new Set<AudioBufferSourceNode>();
  let outputMeter: AnalyserNode | undefined, meterTimer: number | undefined;
  let fallback: ScriptProcessorNode | undefined, captureTimer: number | undefined;
  let microphone: ReturnType<typeof createMicrophoneInput> | undefined;
  let playback: ReturnType<typeof createLiveAudioOutput> | undefined;
  let silentOutput: GainNode | undefined;
  let audio: AudioContext | undefined, node: AudioWorkletNode | undefined;
  let liveSession: Session | undefined,
    connection = 0,
    id: string | undefined,
    resume: string | undefined,
    ready = false,
    muted = false,
    finishing = false;
  let nextStartTime = 0,
    turn = empty(),
    epoch = 0,
    safetyTimer: number | undefined,
    connectionTimer: number | undefined,
    thinkingTimer: number | undefined;
  let idleTimer: number | undefined, hiddenTimer: number | undefined;
  let lastActivity = Date.now(),
    hiddenAt: number | undefined;

  function pauseCall() {
    if (abort.signal.aborted || finishing) return;
    close();
    options.onState('Call paused — tap to resume');
  }

  function checkIdle() {
    if (abort.signal.aborted || finishing) return;
    const idle = Date.now() - lastActivity;
    if (idle >= 60000) {
      close();
      options.onIdle?.();
      return;
    }
    if (idle >= 45000)
      options.onDeviceNotice?.('Still there? Call will end in 15s if quiet');
    idleTimer = window.setTimeout(checkIdle, (idle >= 45000 ? 60000 : 45000) - idle);
  }

  function visibilityChanged() {
    clearTimeout(hiddenTimer);
    if (document.hidden) {
      hiddenAt ??= Date.now();
      hiddenTimer = window.setTimeout(
        pauseCall,
        Math.max(0, 8000 - (Date.now() - hiddenAt)),
      );
    } else {
      if (hiddenAt !== undefined && Date.now() - hiddenAt >= 8000) pauseCall();
      hiddenAt = undefined;
    }
  }

  function startThinking() {
    clearTimeout(thinkingTimer);
    options.onState('Thinking');
    thinkingTimer = window.setTimeout(() => {
      if (ready && !muted && !playing.size) options.onState('Listening');
    }, 7000);
  }

  function endAudioTurn() {
    const shouldSignal = sentAudio && ready;
    sentAudio = false;
    preRoll.length = preRollBytes = 0;
    gate.resetTurn();
    if (shouldSignal) {
      awaitingReply = true;
      suppressPlayback = false;
      liveSession?.sendRealtimeInput({ audioStreamEnd: true });
    }
  }

  async function post<T>(path: string, data: object): Promise<T> {
    const response = await fetch('/api/voice/live-' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Ayu-Development': '1' },
      body: JSON.stringify(data),
      signal:
        path === 'safety'
          ? AbortSignal.any([abort.signal, AbortSignal.timeout(3000)])
          : abort.signal,
      cache: 'no-store',
      redirect: 'error',
    });
    const payload = await response.json();
    if (!response.ok)
      throw new Error(payload.error?.message || 'Live voice unavailable.');
    return payload;
  }
  function flush() {
    for (const source of playing) source.stop();
    playing.clear();
    nextStartTime = 0;
  }
  function play(data: string) {
    if (!audio) return;
    const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    if (raw.length < 2) return;
    const view = new DataView(raw.buffer);
    const buffer = audio.createBuffer(1, Math.floor(raw.length / 2), 24000);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++)
      samples[i] = view.getInt16(i * 2, true) / 32768;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(outputMeter ?? audio.destination);
    nextStartTime = Math.max(audio.currentTime + 0.02, nextStartTime);
    source.start(nextStartTime);
    nextStartTime += buffer.duration;
    playing.add(source);
    source.onended = () => {
      playing.delete(source);
      if (!playing.size && ready) options.onState(muted ? 'Muted' : 'Listening');
    };
  }
  function close() {
    if (abort.signal.aborted) return;
    if (recovering) stopBrowserTts();
    abort.abort();
    if (id)
      void fetch('/api/voice/live-end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Ayu-Development': '1' },
        body: JSON.stringify({ session: id }),
        keepalive: true,
      }).catch(() => {});
    ready = false;
    clearTimeout(safetyTimer);
    clearTimeout(connectionTimer);
    clearTimeout(thinkingTimer);
    clearTimeout(idleTimer);
    clearTimeout(hiddenTimer);
    document.removeEventListener('visibilitychange', visibilityChanged);
    window.removeEventListener('pagehide', pauseCall);
    clearInterval(meterTimer);
    clearTimeout(captureTimer);
    if (fallback) fallback.onaudioprocess = null;
    fallback?.disconnect();
    connection++;
    liveSession?.close();
    liveSession = undefined;
    microphone?.close();
    playback?.close();
    node?.disconnect();
    silentOutput?.disconnect();
    flush();
    if (audio && audio.state !== 'closed') void audio.close();
  }
  async function screen(text: string, checkEpoch: number) {
    if (!text.trim()) return false;
    try {
      const { message } = await post<{ message?: string }>('safety', {
        session: id,
        text: text.slice(0, 4000),
        language: options.language,
      });
      if (abort.signal.aborted || checkEpoch !== epoch || !message) return false;
      const safe = { input: text, output: message, citations: [], safety: message };
      close();
      options.onProgress(empty());
      options.onTurn(safe);
      options.onState('Call ended for safety');
      return true;
    } catch {
      return false;
    }
  }
  async function connect() {
    const credential = await post<Token>('token', {
      module: options.module,
      gender: options.gender,
      consent: options.consent,
      language: options.language ?? 'auto',
      session: id,
      resume,
    });
    if (abort.signal.aborted) return;
    id = credential.session;
    const attempt = ++connection;
    const current = () => attempt === connection && !abort.signal.aborted && !finishing;
    const { GoogleGenAI } = await import('@google/genai');
    if (!current()) return;
    if (!credential.token.startsWith('auth_tokens/'))
      throw new Error('Invalid Gemini Live credential.');
    const ai = new GoogleGenAI({
      apiKey: credential.token,
      httpOptions: { apiVersion: 'v1alpha' },
    });
    let disconnectReason = '';
    const cancelled = new Set<string>();
    const onmessage = (message: LiveServerMessage) => {
      if (!current()) return;
      if (message.setupComplete) {
        clearTimeout(connectionTimer);
        stopBrowserTts();
        ready = true;
        lastActivity = Date.now();
        clearTimeout(idleTimer);
        checkIdle();
        options.onState(muted ? 'Muted' : 'Listening');
      }
      if (
        message.sessionResumptionUpdate?.resumable &&
        message.sessionResumptionUpdate.newHandle
      )
        resume = message.sessionResumptionUpdate.newHandle;
      if (message.goAway) {
        liveSession?.close();
        return;
      }
      for (const callId of message.toolCallCancellation?.ids ?? []) cancelled.add(callId);
      for (const call of message.toolCall?.functionCalls ?? []) {
        if (!call.id || !call.name) continue;
        const { id: callId, name } = call;
        const toolEpoch = epoch;
        void post<{ toolResponse: Record<string, unknown>; citations: Citation[] }>(
          'tool',
          { session: id, name, query: call.args?.query },
        )
          .catch(() => ({
            toolResponse: { error: 'Reference unavailable' },
            citations: [],
          }))
          .then((result) => {
            if (!current() || epoch !== toolEpoch || cancelled.has(callId)) return;
            turn.citations = [
              ...new Map(
                [...turn.citations, ...result.citations].map((source) => [
                  source.id,
                  source,
                ]),
              ).values(),
            ].slice(0, 4);
            liveSession?.sendToolResponse({
              functionResponses: [{ id: callId, name, response: result.toolResponse }],
            });
          });
      }
      const content = message.serverContent;
      if (!content) return;
      if (content.interrupted) {
        clearTimeout(thinkingTimer);
        flush();
        awaitingReply = false;
        suppressPlayback = false;
        outputBlocked = false;
        if (recovering) stopBrowserTts();
        clearTimeout(safetyTimer);
        turn = empty();
        epoch++;
        options.onState(muted ? 'Muted' : 'Listening');
      }
      if (content.inputTranscription?.text) {
        turn.input += content.inputTranscription.text;
        clearTimeout(safetyTimer);
        const checkEpoch = epoch;
        safetyTimer = window.setTimeout(() => void screen(turn.input, checkEpoch), 250);
      }
      if (content.outputTranscription?.text && !outputBlocked) {
        turn.output += content.outputTranscription.text;
        // Stop queued audio and give a brief explanation when the transcript includes blocked details.
        if (blockedSpeech.test(turn.output)) {
          outputBlocked = true;
          suppressPlayback = true;
          flush();
          turn.output = recovery;
          options.onDeviceNotice?.(
            'Dosing details omitted — check with a doctor or pharmacist',
          );
          recovering = true;
          void speakWithBrowserTts(recovery, {
            persona: options.gender === 'male' ? 'masculine' : 'feminine',
          })
            .catch(() => {})
            .finally(() => {
              recovering = false;
            });
        }
      }
      for (const part of content.modelTurn?.parts ?? []) {
        const pcm = part.inlineData;
        if (
          !suppressPlayback &&
          !outputBlocked &&
          pcm?.mimeType?.startsWith('audio/pcm') &&
          pcm.data
        ) {
          if (Date.now() - lastActivity >= 45000) options.onDeviceNotice?.('');
          lastActivity = Date.now();
          clearTimeout(thinkingTimer);
          options.onState('Speaking');
          play(pcm.data);
        }
      }
      options.onProgress({ ...turn });
      if (content.turnComplete) {
        clearTimeout(thinkingTimer);
        if (!playing.size) options.onState(muted ? 'Muted' : 'Listening');
        awaitingReply = false;
        suppressPlayback = false;
        clearTimeout(safetyTimer);
        outputBlocked = false;
        const completed = turn;
        const completedEpoch = epoch;
        turn = empty();
        options.onProgress(turn);
        if (!completed.input.trim() && !completed.output.trim()) return;
        const check = screen(completed.input, completedEpoch)
          .then((blocked) => {
            if (!blocked && !abort.signal.aborted) options.onTurn(completed);
          })
          .finally(() => settling.delete(check));
        settling.add(check);
      }
    };
    const onclose = () => {
      if (!current()) return;
      pauseCall();
    };
    connectionTimer = window.setTimeout(() => {
      if (current()) fail(new Error('Gemini Live setup timed out.'));
    }, 15000);
    try {
      const connected = await ai.live.connect({
        model: credential.model,
        config: credential.config,
        callbacks: {
          onmessage,
          onclose,
          onerror: (event) => {
            if (!current()) return;
            disconnectReason = safeReason(
              event.message,
              'Gemini WebSocket transport error',
            );
            pauseCall();
          },
        },
      });
      if (!current()) {
        connected.close();
        return;
      }
      liveSession = connected;
    } catch (error) {
      if (current())
        fail(
          new Error(
            safeReason(
              error instanceof Error ? error.message : undefined,
              disconnectReason || 'Gemini Live connection failed.',
            ),
          ),
        );
    }
  }
  function fail(error: unknown) {
    if (abort.signal.aborted) return;
    close();
    options.onState(error instanceof Error ? error.message : 'Live voice unavailable.');
  }
  return {
    async start() {
      try {
        document.addEventListener('visibilitychange', visibilityChanged);
        window.addEventListener('pagehide', pauseCall);
        visibilityChanged();
        const liveAudio = takeLiveAudio(options.module);
        audio = liveAudio.context;
        outputMeter = liveAudio.meter;
        playback = liveAudio.output;
        const samples = new Float32Array(outputMeter.fftSize);
        meterTimer = window.setInterval(() => {
          outputMeter?.getFloatTimeDomainData(samples);
          options.onOutputLevel?.(
            playing.size
              ? Math.min(
                  1,
                  Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length) *
                    5,
                )
              : 0,
          );
        }, 50);
        await audio.resume();
        const capture = createMicrophoneInput(
          audio,
          voiceCaptureConstraints,
          abort.signal,
          (notice) => {
            endAudioTurn();
            gate.reset();
            warmupRemaining = micWarmupMs;
            playback?.refresh();
            options.onDeviceNotice?.(notice);
          },
        );
        microphone = capture;
        capture.setEnabled(!muted);
        await capture.start();
        if (abort.signal.aborted) return;
        await playback.resume();
        if (abort.signal.aborted) return;
        playback.refresh();
        silentOutput = audio.createGain();
        silentOutput.gain.value = 0;
        silentOutput.connect(audio.destination);
        const context = audio,
          output = silentOutput;
        let smoothedLevel = 0,
          lastMeter = 0;
        function streamPcm(frame: ArrayBuffer) {
          if (muted || finishing) return;
          const bytes = new Uint8Array(frame);
          const view = new DataView(frame);
          let energy = 0;
          for (let i = 0; i < view.byteLength; i += 2)
            energy += (view.getInt16(i, true) / 32768) ** 2;
          const rms = Math.sqrt(energy / (view.byteLength / 2));
          const durationMs = view.byteLength / 32;
          const speech = gate.sample(rms, durationMs);
          if (warmupRemaining > 0) {
            warmupRemaining -= durationMs;
            return;
          }
          if (!ready || !liveSession) {
            gate.resetTurn();
            sentAudio = false;
            preRoll.length = preRollBytes = 0;
            return;
          }
          const level = speech.pass ? Math.min(1, rms * 8) : 0;
          smoothedLevel =
            level === 0 && smoothedLevel < 0.005
              ? 0
              : smoothedLevel * 0.65 + level * 0.35;
          if (context.currentTime - lastMeter >= 0.048) {
            lastMeter = context.currentTime;
            options.onInputLevel?.(smoothedLevel);
          }
          if (speech.ended) {
            endAudioTurn();
            if (!playing.size) startThinking();
          }
          if (speech.pass) {
            if (Date.now() - lastActivity >= 45000) options.onDeviceNotice?.('');
            lastActivity = Date.now();
            // Keep capture active through replies and cut queued playback on confirmed speech.
            if (!sentAudio && (awaitingReply || playing.size || recovering)) {
              if (recovering) stopBrowserTts();
              clearTimeout(thinkingTimer);
              awaitingReply = false;
              suppressPlayback = true;
              flush();
              options.onState('Listening');
            }
            // Send the quiet lead-in once, before the first detected consonant.
            const packets = [bytes];
            if (preRollBytes) {
              const leadIn = new Uint8Array(preRollBytes);
              let offset = 0;
              for (const chunk of preRoll) {
                leadIn.set(chunk, offset);
                offset += chunk.length;
              }
              packets.unshift(leadIn);
            }
            for (const chunk of packets) {
              liveSession.sendRealtimeInput({
                audio: {
                  mimeType: 'audio/pcm;rate=16000',
                  data: btoa(String.fromCharCode(...chunk)),
                },
              });
            }
            preRoll.length = preRollBytes = 0;
            sentAudio = true;
          } else if (!sentAudio) {
            preRoll.push(bytes.slice());
            preRollBytes += bytes.length;
            while (preRollBytes > maxPreRollBytes)
              preRollBytes -= preRoll.shift()!.length;
          }
        }
        function startFallback() {
          if (fallback || abort.signal.aborted) return;
          clearTimeout(captureTimer);
          if (node) {
            node.port.onmessage = null;
            node.disconnect();
          }
          fallback = context.createScriptProcessor(1024, 1, 1);
          // Carry the fractional input window across callbacks, including at 44.1 kHz.
          const ratio = context.sampleRate / 16000;
          let remaining = ratio,
            sum = 0,
            index = 0;
          const frame = new ArrayBuffer(640),
            pcm = new DataView(frame);
          fallback.onaudioprocess = (event) => {
            for (const sample of event.inputBuffer.getChannelData(0)) {
              let width = 1;
              while (width > 1e-8) {
                const used = Math.min(width, remaining);
                sum += sample * used;
                remaining -= used;
                width -= used;
                if (remaining < 1e-8) {
                  const value = Math.max(-1, Math.min(1, sum / ratio));
                  pcm.setInt16(index++ * 2, value * (value < 0 ? 32768 : 32767), true);
                  remaining = ratio;
                  sum = 0;
                  if (index === 320) {
                    streamPcm(frame);
                    index = 0;
                  }
                }
              }
            }
          };
          capture.connect(fallback);
          fallback.connect(output);
        }
        try {
          await context.audioWorklet.addModule(workletUrl);
          if (abort.signal.aborted) return;
          node = new AudioWorkletNode(context, 'ayu-pcm-capture', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            channelCount: 1,
          });
          node.port.onmessage = (event) => {
            clearTimeout(captureTimer);
            streamPcm(event.data);
          };
          node.onprocessorerror = () => {
            try {
              startFallback();
            } catch (error) {
              fail(error);
            }
          };
          capture.connect(node);
          node.connect(output);
          captureTimer = window.setTimeout(() => {
            try {
              startFallback();
            } catch (error) {
              fail(error);
            }
          }, 800);
        } catch {
          startFallback();
        }
        await connect();
      } catch (error) {
        fail(error);
      }
    },
    mute(value: boolean) {
      muted = value;
      microphone?.setEnabled(!value);
      if (value) {
        clearTimeout(thinkingTimer);
        options.onInputLevel?.(0);
        endAudioTurn();
      }
      options.onState(value ? 'Muted' : ready ? 'Listening' : 'Connecting…');
    },
    async finish() {
      finishing = true;
      ready = false;
      clearTimeout(safetyTimer);
      clearTimeout(thinkingTimer);
      microphone?.close();
      flush();
      await Promise.allSettled(settling);
      close();
    },
    close,
  };
}
