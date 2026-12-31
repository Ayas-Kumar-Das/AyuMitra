// Speaks replies with feeling using Google voices. AyuMann uses the full voice model, AyuTann the
// lighter one. When that is out of quota or fails, Gemini 4 Live reads the same lines in the same
// voice. When both fail, the browser asks for the Sarvam voice as before (see sarvam-tts.js).
//
// Off unless GOOGLE_VOICE_ENABLED=true. Audio and credentials are never stored or logged.
import { hasBlockedReplyContent } from '../conversations/reply-validation.js';
import {
  cleanFeeling,
  isSadFeeling,
  seriousFeeling,
  usualFeeling,
  withoutVoiceMarks,
} from '../conversations/voice-marks.js';
import { ApiError } from '../routes/api-error.js';
import { trimSpokenText } from './sarvam-tts.js';

/** Voices chosen by ear. Each speaks every supported language. */
export const googleVoices = {
  mann: {
    model: 'gemini-3.8-flash-tts',
    female: 'en-in-commercial-2',
    male: 'en-in-commercial-1',
  },
  tann: {
    model: 'gemini-3.8-flash-lite-tts',
    female: 'en-in-tutor-2',
    male: 'en-in-training-2',
  },
};
const liveModel = 'gemini-4-live';
const checkModel = 'gemini-transcribe-1';
const spokenLimit = 800;
const bytesPerSecond = 48000; // 16-bit mono at 24 kHz

export const googleVoiceEnabled = (env) =>
  env.GOOGLE_VOICE_ENABLED === 'true' && Boolean(env.GEMINI_VOICE_API_KEY?.trim());

const unavailable = (message = 'The expressive voice is unavailable.') =>
  new ApiError(503, 'expressive_voice_unavailable', message);

/** Rejects if `promise` takes longer than `ms`. */
async function within(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(unavailable('The voice took too long.')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the audio pieces out of Google's event stream. */
async function* audioPieces(body) {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const chunk of body) {
    pending += decoder.decode(chunk, { stream: true });
    let end;
    while ((end = pending.indexOf('\n')) >= 0) {
      const line = pending.slice(0, end).trim();
      pending = pending.slice(end + 1);
      if (!line.startsWith('data:') || line.endsWith('[DONE]')) continue;
      const event = JSON.parse(line.slice(5));
      if (event.error || event.event_type === 'error') throw unavailable();
      const data = event.delta?.data;
      if (data && (event.delta.mime_type ?? 'audio/l16').startsWith('audio/l16'))
        yield Buffer.from(data, 'base64');
    }
  }
}

/** Yields the first piece that was already read, then the rest until the voice goes quiet. */
async function* restOf(first, pieces, signal) {
  try {
    yield first;
    for (;;) {
      const { done, value } = await within(pieces.next(), 8000);
      if (done) return;
      yield value;
    }
  } catch {
    // The whole reply stays on screen, so a voice that breaks off simply ends.
    signal?.throwIfAborted();
  } finally {
    pieces.return?.()?.catch?.(() => {});
  }
}

// Live really laughs at these marks. Its sighs and gasps are not dependable, so it skips those.
const liveSound = /\[(giggle|laugh|chuckle)\]/g;

/**
 * Splits a reply into at most five lines, each with the pause that follows it. `read` is the line
 * as Live receives it, with its laughs; `line` holds only the words.
 */
export function spokenLines(text) {
  const parts = [];
  for (const piece of text.split(/(\[pause\])|(?<=[.!?।॥])\s+(?!\[pause\])/u)) {
    if (!piece?.trim()) continue;
    if (piece === '[pause]') {
      if (parts.length) parts.at(-1).pause = 0.7;
      continue;
    }
    const line = withoutVoiceMarks(piece);
    const read = withoutVoiceMarks(piece.replace(liveSound, '{$1}'))
      .replace(/\{(\w+)\}/g, '<$1>')
      .trim();
    if (/[\p{L}\p{N}]/u.test(line)) parts.push({ line, read, pause: 0.25 });
    // A laugh after the last word belongs to the line before it.
    else if (read && parts.length) parts.at(-1).read += ' ' + read;
  }
  // Join the shortest neighbours: very short lines are hard to say, and hard to check.
  const tooShort = () => parts.some(({ line }) => line.length < 18);
  while (parts.length > 5 || (parts.length > 1 && tooShort())) {
    let at = 0;
    for (let i = 1; i < parts.length - 1; i++)
      if (
        parts[i].line.length + parts[i + 1].line.length <
        parts[at].line.length + parts[at + 1].line.length
      )
        at = i;
    parts.splice(at, 2, {
      line: parts[at].line + ' ' + parts[at + 1].line,
      read: parts[at].read + ' ' + parts[at + 1].read,
      pause: parts[at + 1].pause,
    });
  }
  return parts;
}

/** How closely the words that were spoken match the line, from 0 to 1. */
export function spokenMatch(said, line) {
  const plain = (value) =>
    [...value.normalize('NFC').toLowerCase()].filter((c) => /[\p{L}\p{M}\p{N}]/u.test(c));
  const a = plain(said),
    b = plain(line);
  if (!a.length || !b.length) return 0;
  let row = b.map((_, i) => i + 1);
  for (let i = 0; i < a.length; i++) {
    let corner = i,
      left = i + 1;
    row = row.map((above, j) => {
      const cell = Math.min(above + 1, left + 1, corner + (a[i] !== b[j]));
      corner = above;
      return (left = cell);
    });
  }
  return 1 - row.at(-1) / Math.max(a.length, b.length);
}

// The Indian scripts keep the same consonant at the same place in their Unicode blocks, so one
// table covers them all. Sounds that spellings often swap (b, v and f, or j, z and s) share a letter.
const indicSounds = new Map(
  [
    ['k', 0x15, 0x16, 0x17, 0x18, 0x58, 0x59, 0x5a],
    ['s', 0x1a, 0x1b, 0x1c, 0x1d, 0x36, 0x37, 0x38, 0x5b],
    ['t', 0x1f, 0x20, 0x21, 0x22, 0x24, 0x25, 0x26, 0x27, 0x5c, 0x5d],
    ['n', 0x02, 0x19, 0x1e, 0x23, 0x28, 0x29, 0x70],
    ['p', 0x2a, 0x2b, 0x2c, 0x2d, 0x35, 0x5e],
    ['m', 0x2e],
    ['r', 0x30, 0x31],
    ['l', 0x32, 0x33, 0x34],
  ].flatMap(([sound, ...places]) => places.map((place) => [place, sound])),
);

/** The consonants of each word, so that "meeting" and "मीटिंग" come out the same. */
function wordSounds(text) {
  return text
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .map((word) =>
      word
        .replace(/[ऀ-ൿ]/g, (letter) =>
          letter === 'ୱ' ? 'p' : (indicSounds.get(letter.charCodeAt(0) & 0x7f) ?? ''),
        )
        .replace(/[ts]ion/g, 'sn')
        .replace(/[csz]h|c(?=[eiy])|[jz]/g, 's')
        .replace(/ck|[cgq]/g, 'k')
        .replace(/x/g, 'ks')
        .replace(/d/g, 't')
        .replace(/[bvwf]/g, 'p')
        .replace(/[aeiouyh]/g, '')
        .replace(/(.)\1+/g, '$1'),
    )
    .filter(Boolean);
}

// A laugh spoken as a word, in English or in the scripts it is most often written in.
const laughWord = /giggl|laugh|chuckl|गिग|लाफ|हँस|हंस|खिलखिल/i;

/**
 * Whether a transcript of the finished clip shows the reply, with nothing repeated or added. An
 * English word inside another language may be written down in either script, so a reply that mixes
 * them is also compared by its sounds.
 */
export function readCorrectly(said, reply) {
  if (laughWord.test(said) && !laughWord.test(reply)) return false;
  const letters = (value) => (value.match(/[\p{L}\p{M}\p{N}]/gu) ?? []).length;
  const latin = (value) => value.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  const heard = wordSounds(said),
    wanted = wordSounds(reply);
  const known = new Set(latin(reply));
  // A direction read aloud is English, whatever the language of the reply.
  const added = latin(said).filter((word) => {
    if (known.has(word)) return false;
    const [sounds] = wordSounds(word);
    return !sounds || !wanted.some((other) => spokenMatch(sounds, other) >= 0.6);
  });
  if (added.length >= 3) return false;
  if (spokenMatch(said, reply) >= 0.75 && letters(said) <= letters(reply) * 1.15 + 3) return true;
  const mixed = /[ऀ-ൿ]/.test(reply) && (latin(said).length > 0 || known.size > 0);
  const a = heard.join(''),
    b = wanted.join('');
  return mixed && spokenMatch(a, b) >= 0.8 && a.length <= b.length * 1.15 + 2;
}

/** A minimal WAV header, so that the checking model can read raw sound. */
function wavFile(audio) {
  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(36 + audio.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(bytesPerSecond / 2, 24);
  header.writeUInt32LE(bytesPerSecond, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(audio.length, 40);
  return Buffer.concat([header, audio]);
}

/** Cuts the silence Live leaves around a line, keeping a short breath on both sides. */
export function withoutSilence(audio) {
  const step = 960; // 20 ms
  const loud = (at) => {
    for (let i = at; i + 1 < Math.min(at + step, audio.length); i += 2)
      if (Math.abs(audio.readInt16LE(i)) > 250) return true;
    return false;
  };
  let start = 0,
    end = Math.ceil(audio.length / step) * step;
  while (start < audio.length && !loud(start)) start += step;
  while (end > start && !loud(end - step)) end -= step;
  return audio.subarray(Math.max(0, start - 3 * step), Math.min(audio.length, end + 6 * step));
}

/** Raises a quiet recording to a normal speaking level without distorting its loudest moment. */
export function levelled(audio) {
  const samples = new Int16Array(audio.length >> 1);
  let sum = 0,
    peak = 1;
  for (let i = 0; i < samples.length; i++) {
    samples[i] = audio.readInt16LE(i * 2);
    sum += samples[i] ** 2;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const rms = Math.sqrt(sum / (samples.length || 1)) || 1;
  const gain = Math.min(3300 / rms, 31000 / peak, 4);
  if (gain <= 1.05) return audio;
  const louder = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++)
    louder.writeInt16LE(Math.round(samples[i] * gain), i * 2);
  return louder;
}

const liveManner = {
  usual: 'Your voice is full and warm, at natural speed, clear and close to the microphone.',
  sad: 'A close friend is hurting and you talk to them quietly late at night. Your voice is deep, low and soft. You talk at normal everyday speed, the words of each phrase running together in one breath, never one word at a time. There is no smile and no brightness in it.',
};
const sadPause = 0.3;

/** Has Gemini 4 Live read one line; resolves to its sound and to what it says it said. */
function readLine({ connect, key, voice, language, feeling, sad, line, signal }) {
  return new Promise((resolve, reject) => {
    const socket = connect(
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' +
        encodeURIComponent(key),
    );
    const audio = [];
    let said = '',
      settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', stop);
      try {
        socket.close();
      } catch {
        // Already closed.
      }
      const clip = Buffer.concat(audio);
      const longest = 3 + line.length / 5;
      if (error) reject(error);
      else if (!clip.length || clip.length / bytesPerSecond > longest)
        reject(unavailable('The voice did not read the line correctly.'));
      else resolve({ clip, said });
    };
    const stop = () => finish(unavailable());
    signal.addEventListener('abort', stop, { once: true });
    if (signal.aborted) return stop();
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          setup: {
            model: 'models/' + liveModel,
            generationConfig: {
              responseModalities: ['AUDIO'],
              temperature: 0.2,
              topP: 0.85,
              speechConfig: {
                languageCode: language === 'od-IN' ? 'or-IN' : language,
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
              },
            },
            outputAudioTranscription: {},
            systemInstruction: {
              parts: [
                {
                  text: `You are an Indian voice actor recording lines. ${liveManner[sad ? 'sad' : 'usual']}\nEach message gives you a feeling and one line. Speak only the words of the line, once, exactly, in the same languages. Never answer the line. Never speak the feeling. Let the feeling change your breath and tone.`,
                },
              ],
            },
          },
        }),
      );
    socket.onmessage = async ({ data }) => {
      try {
        const message = JSON.parse(
          typeof data === 'string'
            ? data
            : Buffer.from(data.arrayBuffer ? await data.arrayBuffer() : data).toString(),
        );
        if (message.setupComplete)
          socket.send(
            JSON.stringify({
              clientContent: {
                turns: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: `Feeling: ${sad ? 'sad, quiet, ' : ''}${feeling}\nLine: ${line}`,
                      },
                    ],
                  },
                ],
                turnComplete: true,
              },
            }),
          );
        const content = message.serverContent;
        said += content?.outputTranscription?.text ?? '';
        for (const part of content?.modelTurn?.parts ?? [])
          if (part.inlineData?.data) audio.push(Buffer.from(part.inlineData.data, 'base64'));
        if (content?.turnComplete) finish();
      } catch {
        finish(unavailable());
      }
    };
    socket.onerror = () => finish(unavailable());
    socket.onclose = () => finish(unavailable());
  });
}

/**
 * Returns `speak(request)`, which resolves to a stream of 24 kHz 16-bit mono audio once the voice
 * has really started, or rejects so that the caller can use the ordinary voice.
 */
export function createGoogleVoice({
  env = process.env,
  fetcher = fetch,
  connect = (url) => new WebSocket(url),
  now = Date.now,
  // Speaks the rest of a reply, as raw sound, if the backup gets a later line wrong.
  finishWith,
  firstSoundMs = 8000,
  liveMs = 15000,
} = {}) {
  // After a quota refusal, skip that model for a while instead of making every reply wait for it.
  const restUntil = new Map();

  async function withStyle({ model, voice, text, style, signal }) {
    if ((restUntil.get(model) ?? 0) > now()) throw unavailable();
    const attempt = new AbortController();
    const response = async () => {
      const result = await fetcher(
        'https://generativelanguage.googleapis.com/v1beta/interactions?alt=sse',
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.any([attempt.signal, ...(signal ? [signal] : [])]),
          headers: {
            'x-goog-api-key': env.GEMINI_VOICE_API_KEY.trim(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            stream: true,
            input: [
              {
                type: 'user_input',
                content: [
                  {
                    type: 'text',
                    text: text
                      .replace(/[<>]/g, '')
                      .replace(/\[(\w+)\]/g, (_, name) =>
                        name === 'pause' ? '<short pause>' : `<${name}>`,
                      ),
                    annotations: [{ type: 'speech_metadata', style }],
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice }] },
          }),
        },
      );
      if (!result.ok) {
        const reason = await result.text().catch(() => '');
        if (result.status === 429)
          restUntil.set(model, now() + (/per ?day|daily|credit/i.test(reason) ? 3600000 : 60000));
        throw unavailable();
      }
      const pieces = audioPieces(result.body);
      const { done, value } = await pieces.next();
      if (done) throw unavailable();
      return { value, pieces };
    };
    try {
      const { value, pieces } = await within(response(), firstSoundMs);
      return restOf(value, pieces, signal);
    } catch (error) {
      attempt.abort();
      throw error;
    }
  }

  async function transcribe({ audio, key, language, signal }) {
    const response = await fetcher(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: checkModel,
          input: [
            { type: 'audio', data: wavFile(audio).toString('base64'), mime_type: 'audio/wav' },
          ],
          generation_config: {
            transcription_config: {
              language_codes: [language === 'od-IN' ? 'or-IN' : language],
            },
          },
        }),
      },
    );
    if (!response.ok) throw unavailable();
    const result = await response.json();
    return (result.steps ?? [])
      .flatMap((step) => step.content ?? [])
      .map((part) => part.text ?? '')
      .join(' ');
  }

  async function withLive({ module, voice, text, style, language, person, signal }) {
    // The chat key belongs to a separate free project, so it still works when the paid voice
    // project has used up its balance.
    const key =
      (module === 'mann' ? env.GEMINI_API_KEY_MANN : env.GEMINI_API_KEY_TANN) || env.GEMINI_API_KEY;
    if (!key?.trim()) throw unavailable();
    const attempt = new AbortController();
    const ended = AbortSignal.any([attempt.signal, ...(signal ? [signal] : [])]);
    const lines = spokenLines(text);
    if (!lines.length) throw unavailable();
    // AyuTann keeps an even, clear voice for health information.
    const sad = module === 'mann' && isSadFeeling(style);
    // Live can repeat a line, answer it or read the direction aloud. Its own transcript is often
    // incomplete, so unless that already matches, another model listens before anyone hears it.
    const checked = async (line, read) => {
      const { clip, said } = await readLine({
        connect,
        key: key.trim(),
        voice,
        language,
        feeling: style,
        sad,
        line: read,
        signal: ended,
      });
      const sound = withoutSilence(clip);
      if (read !== line || spokenMatch(said, line) < 0.9) {
        const heard = await transcribe({ audio: sound, key: key.trim(), language, signal: ended });
        if (!readCorrectly(heard, line))
          throw unavailable('The voice did not read the line correctly.');
      }
      return levelled(sound);
    };
    // Every line is prepared at the same time. The first is played as soon as it is checked.
    const clips = lines.map(({ line, read }) => {
      const clip = checked(line, read).catch((error) => {
        if (ended.aborted) throw error;
        // The second try leaves out the laugh, which is the likeliest thing to go wrong.
        return checked(line, line);
      });
      clip.catch(() => {});
      return clip;
    });
    const silence = (seconds) => Buffer.alloc(Math.round((seconds * bytesPerSecond) / 2) * 2);
    let first;
    try {
      first = await within(clips[0], liveMs);
    } catch (error) {
      attempt.abort();
      throw error;
    }
    return (async function* () {
      try {
        yield first;
        for (let i = 1; i < clips.length; i++) {
          const clip = await within(clips[i], liveMs + 5000).catch(() => null);
          signal?.throwIfAborted();
          yield silence(lines[i - 1].pause + (sad ? sadPause : 0));
          if (!clip) {
            const text = lines
              .slice(i)
              .map(({ line }) => line)
              .join(' ');
            if (finishWith) yield await finishWith({ ...person, text, signal });
            return;
          }
          yield clip;
        }
      } catch {
        // The whole reply stays on screen, so a voice that breaks off simply ends.
        signal?.throwIfAborted();
      } finally {
        attempt.abort();
      }
    })();
  }

  return async function speak({
    text,
    feeling,
    module,
    voice = 'feminine',
    languageCode = 'en-IN',
    allowGoogle = true,
    signal,
  }) {
    if (!googleVoiceEnabled(env)) throw unavailable();
    const chosen = googleVoices[module];
    if (!chosen) throw new ApiError(400, 'invalid_phrase', 'Select a supported assistant.');
    const spoken = trimSpokenText(text, spokenLimit)
      .replace(/…/g, '...')
      .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')
      .trim();
    const words = withoutVoiceMarks(spoken);
    if (!words || hasBlockedReplyContent(words))
      throw new ApiError(400, 'invalid_phrase', 'Use a safe reply without dosing instructions.');
    const mood = cleanFeeling(feeling);
    const style =
      module === 'tann' && mood !== seriousFeeling
        ? [usualFeeling.tann, mood].filter(Boolean).join('; ')
        : mood || usualFeeling[module];
    const request = {
      module,
      model: chosen.model,
      voice: ['feminine', 'female'].includes(voice) ? chosen.female : chosen.male,
      text: spoken,
      style,
      language: languageCode,
      person: { module, voice, languageCode, locale: languageCode },
      signal,
    };
    if (allowGoogle)
      try {
        return await withStyle(request);
      } catch {
        signal?.throwIfAborted();
      }
    try {
      return await withLive(request);
    } catch {
      signal?.throwIfAborted();
      throw unavailable();
    }
  };
}
