// Reads a short, complete portion of either assistant's validated reply using Sarvam.
// The full reply stays on screen; audio and credentials are never stored or logged.
import {
  canonicalLanguage,
  indicativeSpeechCode,
  regionalReplyScripts,
} from '../conversations/regional-languages.js';
import { ApiError } from '../routes/api-error.js';
import { hasBlockedReplyContent } from '../conversations/reply-validation.js';
import { sarvamSelected, sarvamLanguage, sarvamLanguages } from './voice-provider.js';

export function trimSpokenText(input, limit = 600) {
  const text = String(input || '')
    .replace(/\[ref:[^\]]*\]/g, '')
    .replace(/\[(?:urgency|danger|gesture|causes|choices):[^\]]*\]/gi, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\d+\]/g, '')
    .replace(/^\s*[-+•]\s+/gm, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*#_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= limit) return text;
  const prefix = text.slice(0, limit);
  const endings = [...prefix.matchAll(/[.!?।॥](?=\s|$)/gu)];
  if (endings.length) return prefix.slice(0, endings.at(-1).index + 1).trim();
  const boundary = prefix.lastIndexOf(' ');
  return prefix.slice(0, boundary > 0 ? boundary : limit - 1).trimEnd() + '…';
}

export function createSarvamTts({ env = process.env, fetcher = fetch } = {}) {
  return async ({
    text,
    locale = 'auto',
    languageCode,
    voice = 'masculine',
    module = 'tann',
    // Plain 24 kHz sound instead of MP3, to finish a reply another voice has started.
    raw = false,
    signal,
  }) => {
    if (!sarvamSelected(env))
      throw new ApiError(
        503,
        'tts_unavailable',
        'Sarvam playback is unavailable. Use browser playback.',
      );
    if (typeof text !== 'string' || !text.trim() || text.length > 12000)
      throw new ApiError(
        400,
        'invalid_phrase',
        'Use a safe reply without dosing instructions or links.',
      );
    // Sarvam reads the single "…" character aloud as "ellipsis"; three dots are a pause.
    let spoken = trimSpokenText(text).replace(/…/g, '...');
    if (hasBlockedReplyContent(spoken))
      throw new ApiError(400, 'invalid_phrase', 'Use a safe reply without dosing instructions.');
    if (!spoken) throw new ApiError(400, 'invalid_phrase', 'Enter readable speech text.');
    const mapped = sarvamLanguage(locale);
    const hint =
      sarvamLanguages.includes(languageCode) && languageCode !== 'unknown' ? languageCode : 'en-IN';
    const requested = sarvamLanguages.includes(mapped) && mapped !== 'unknown' ? mapped : hint;
    const language = indicativeSpeechCode(spoken, requested) ?? requested;
    const configuredModel = env.SARVAM_TTS_MODEL || 'bulbul:v4-flash';
    // Malayalam stays on the full-language v3 model. Odia uses v4-flash, which has voices made
    // for Odia; v3 remains its fallback below.
    const model =
      language === 'ml-IN'
        ? 'bulbul:v3'
        : ['hi-IN', 'od-IN'].includes(language)
          ? 'bulbul:v4-flash'
          : configuredModel;
    const female = ['feminine', 'female'].includes(voice);
    if (!['tann', 'mann'].includes(module))
      throw new ApiError(400, 'invalid_phrase', 'Select a supported assistant.');
    // Only exact catalog IDs are used; some regional catalogs have one gender only.
    const native = {
      'hi-IN': female
        ? ['ritu_hi_customer', 'ritu_hi_customer']
        : ['aditya_hi_conversational', 'aditya_hi_conversational'],
      'en-IN': ['simran_en_customer', female ? 'roopa_en_conversational' : 'dev_en_conversational'],
      'bn-IN': female
        ? ['roopa_bn_conversational', 'roopa_bn_conversational']
        : ['arnab_bn_conversation', 'arnab_bn_conversation'],
      'gu-IN': female
        ? ['pooja_gu_customer', 'pooja_gu_conversational']
        : ['bhavik_gu_conversation', 'bhavik_gu_conversation'],
      'kn-IN': female
        ? ['chaitra_kn_conversation', 'chaitra_kn_conversation']
        : ['chetan_kn_conversation', 'chetan_kn_conversation'],
      'mr-IN': female
        ? ['ishita_mr_conversational', 'ishita_mr_conversational']
        : ['nilesh_mr_conversation', 'nilesh_mr_conversation'],
      // Chosen by ear with an Odia speaker: Hindi voices kept a Hindi accent in Odia. Sarvam's
      // speaker names use "or" although the language code is od-IN.
      'od-IN': female
        ? ['subhashree_or_customer', 'rashmita_or_companion']
        : ['manas_or_customer', 'manas_or_customer'],
      'pa-IN': ['anand_pa_customer', 'anand_pa_conversation'],
      'ta-IN': ['gokul_ta_narration', 'vijay_ta_narration'],
      'te-IN': ['kavitha_te_conversation', 'pooja_te_conversation'],
    };
    const v3Speaker = female
      ? ['od-IN', 'ml-IN'].includes(language)
        ? 'priya'
        : 'simran'
      : 'shubh';
    const speaker = model === 'bulbul:v3' ? v3Speaker : native[language][module === 'tann' ? 0 : 1];
    // Each attempt is [model, speaker]; a rejected persona moves to the next one.
    const attempts =
      language === 'od-IN'
        ? [
            [model, speaker],
            ['bulbul:v3', v3Speaker],
          ]
        : language !== 'hi-IN' && model === 'bulbul:v4-flash' && speaker !== 'simran_en_customer'
          ? [
              [model, speaker],
              [model, 'simran_en_customer'],
            ]
          : [[model, speaker]];
    const deadline = AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]);
    try {
      const script = regionalReplyScripts[canonicalLanguage(language)];
      const nativeLetters = [...spoken].filter((letter) => script?.test(letter)).length;
      const latinLetters = (spoken.match(/\p{Script=Latin}/gu) || []).length;
      // Convert Romanized replies only; native text and English-only playback need no extra call.
      if (
        language !== 'en-IN' &&
        latinLetters > 0 &&
        (nativeLetters === 0 || latinLetters > nativeLetters)
      ) {
        try {
          const response = await fetcher('https://api.sarvam.ai/transliterate', {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.any([deadline, AbortSignal.timeout(2500)]),
            headers: {
              'api-subscription-key': env.SARVAM_API_KEY.trim(),
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              input: spoken,
              source_language_code: 'en-IN',
              target_language_code: language,
              spoken_form: false,
            }),
          });
          if (response.ok) {
            const result = await response.json();
            if (
              typeof result.transliterated_text === 'string' &&
              result.transliterated_text.length <= 5000
            ) {
              const candidate = trimSpokenText(result.transliterated_text);
              if (candidate && script?.test(candidate) && !hasBlockedReplyContent(candidate))
                spoken = candidate;
            }
          } else await response.body?.cancel().catch(() => {});
        } catch {
          signal?.throwIfAborted();
          // A transliteration outage must not prevent the original validated reply from playing.
        }
      }
      for (const [index, [attemptModel, selectedSpeaker]] of attempts.entries()) {
        const response = await fetcher('https://api.sarvam.ai/text-to-speech', {
          method: 'POST',
          redirect: 'error',
          signal: deadline,
          headers: {
            'api-subscription-key': env.SARVAM_API_KEY.trim(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text: spoken,
            language_code: language,
            model: attemptModel,
            speaker: selectedSpeaker,
            output_audio_codec: raw ? 'linear16' : 'mp3',
            speech_sample_rate: 24000,
            pace: module === 'tann' ? 0.98 : 1.03,
            pitch: 0,
            // Reads numbers and dates naturally ("9.8" as spoken words) instead of digit by digit.
            enable_preprocessing: true,
          }),
        });
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          // Try the next persona or model once on a rejected request; never retry quota/auth
          // errors.
          if (response.status === 400 && index < attempts.length - 1) continue;
          throw new ApiError(
            response.status === 429 ? 429 : 503,
            'tts_unavailable',
            'Sarvam playback is unavailable. Use browser playback.',
          );
        }
        const result = await response.json();
        const encoded = result.audios?.[0];
        if (typeof encoded !== 'string' || encoded.length > 8000000)
          throw new ApiError(502, 'tts_unavailable', 'Sarvam returned invalid audio.');
        const base64 = encoded.replace(/^data:audio\/(?:mpeg|mp3);base64,/i, '');
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
          throw new ApiError(502, 'tts_unavailable', 'Sarvam returned invalid audio.');
        const audio = Buffer.from(base64, 'base64');
        if (raw) return audio.toString('ascii', 0, 4) === 'RIFF' ? audio.subarray(44) : audio;
        if (!(
          audio.toString('ascii', 0, 3) === 'ID3' ||
          (audio[0] === 255 && (audio[1] & 224) === 224)
        ))
          throw new ApiError(502, 'tts_unavailable', 'Sarvam returned unsupported audio.');
        return audio;
      }
      throw new ApiError(503, 'tts_unavailable', 'Sarvam voice model is unavailable.');
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'tts_unavailable', 'Sarvam playback could not connect.');
    }
  };
}
