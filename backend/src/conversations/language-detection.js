// Works out which language (and script) each reply should use, from the message itself.
//
// Native script (ଓଡ଼ିଆ, हिन्दी) gets a reply in that script; Indian languages typed in English
// letters ("mo peta bindhuchi", "enakku kaichal") get replies in English letters too
// (codes such as od-Latn and ta-Latn); clear English switches to English.

import {
  canonicalLanguage,
  conversationLanguages,
  indicativeSpeechCode,
  looksMarathi,
  regionalCodes,
  regionalScript,
} from './regional-languages.js';
import { guessRomanizedLanguage } from './romanized-language-id.js';

// An explicit request for Odia in English letters. Typed Latin Odia already gets Latin replies;
// this only matters for speech or native-script turns that ask for Latin letters.
export const requestsRomanOdia = (text) =>
  /\b(?:romani[sz]ed odia|odia in english letters)\b/i.test(text);

// Spoken or written requests to switch language, for example "talk in hindi" or "odia re kuhantu".
const languageNames = /\b(english|hindi|hinglish|odia|oriya)\b/i;
const switchRequest =
  /\b(?:talk|speak|continue|reply|respond|explain|answer|write|baat|bolo|bol|batao|samjhao|kaho|karo|kijiye|kuha|kuhantu|kaha|kahantu|bujhao|lekha)\b/i;
const hasNativeIndicScript = (text) => /[\p{Script=Devanagari}\p{Script=Oriya}]/u.test(text);

/**
 * Chooses the reply language for one turn from the message itself.
 * - Native script (ଓଡ଼ିଆ, हिन्दी) gets a reply in that script.
 * - Hindi, Hinglish or Odia typed in English letters gets a reply in English letters
 *   ('hi-Latn' or 'od-Latn'), the way people chat.
 * - A speech tag such as 'od-IN' from voice input selects the native script, because spoken
 *   replies and their transcripts use the language's own script.
 * - Clear English switches to English; short ambiguous turns ("ok", "since morning") keep the
 *   previous turn's language.
 * There is no saved language setting: `preferred` is only a per-turn speech tag or 'auto'.
 */
export const romanizedRegional = ['bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa'];
// Everyday grammar words that set each language apart from Hindi and Odia in English letters.
const romanizedMarkers = {
  bn: /\b(?:ami|amar|amake|tumi|tomar|apni|korchi|korche|hocche|hoyeche|khub|lagche|kharap|kichu)\b/i,
  ta: /\b(?:enakku|naan|romba|irukku|illa|enna|unga|vali)\b/i,
  te: /\b(?:naaku|nenu|undi|ledu|chala|emi|meeru|noppi)\b/i,
  mr: /\b(?:mala|majha|maza|aahe|ahe|kay|khup|zala|hota|pasun|dukhat)\b/i,
  gu: /\b(?:che|chhe|maru|mane|tame|tamne|nathi|shu|kem|thay|dukhe)\b/i,
  kn: /\b(?:nanage|naanu|tumba|ide|illa|enu|nimma|novu)\b/i,
  ml: /\b(?:enikku|njan|valare|und|illa|entha|aanu|vedana)\b/i,
  pa: /\b(?:mainu|tusi|tussi|tuhanu|sanu|tenu|ton|vich|kiven|kidda|hega|honda|nahin|karda|kardi|reha|ae)\b/i,
};
export function languageFor(text, preferred, previousLanguage) {
  if (requestsRomanOdia(text)) return 'od-Latn';
  if (preferred && preferred !== 'auto' && regionalCodes.includes(preferred)) {
    const canonical = canonicalLanguage(preferred);
    // English speech tags can still hide Hindi or Odia words; Indic tags select native script.
    if (canonical === 'en') {
      // Clear Hindi or Odia words win, but an ambiguous English-tagged utterance stays English.
      const inferred = languageFor(text, 'auto');
      if (inferred !== 'en') return inferred.replace(/-Latn$/, '');
    }
    return canonical;
  }
  const scriptLanguage = regionalScript(text);
  if (scriptLanguage) return scriptLanguage;
  if (/^अंग्रेज़ी में बात करें\s*[।.!?]*$/u.test(text)) return 'en';
  const named = text.length <= 80 && switchRequest.test(text) && text.match(languageNames);
  if (named) {
    const target = named[1].toLowerCase();
    if (target === 'english') return 'en';
    const native = hasNativeIndicScript(text);
    if (['odia', 'oriya'].includes(target)) return native ? 'od' : 'od-Latn';
    return native ? 'hi' : 'hi-Latn';
  }
  if (
    /[\p{Script=Bengali}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Gujarati}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Gurmukhi}]/u.test(
      text,
    )
  )
    return 'auto';
  // The dataset-built model recognizes Romanized Bengali, Tamil, Telugu, Marathi, Gujarati,
  // Kannada, Malayalam and Punjabi. Hindi and Odia keep their reviewed cue words first.
  const guess = hasNativeIndicScript(text) ? undefined : guessRomanizedLanguage(text);
  const confident = guess && guess.words >= 2 && guess.confidence >= 0.8;
  const indic = indicativeSpeechCode(
    text,
    ['od', 'od-Latn'].includes(previousLanguage) ? 'od-IN' : undefined,
  );
  if (confident && romanizedRegional.includes(guess.language)) {
    // Hindi and Odia cue words win unless the model is very sure, or the message also has a
    // grammar word of the guessed language. Romanized Punjabi always needs such a word.
    const marked = romanizedMarkers[guess.language].test(text);
    const overrides = !indic || marked || guess.confidence >= (indic === 'od-IN' ? 0.97 : 0.95);
    if ((guess.language !== 'pa' || marked) && overrides) return guess.language + '-Latn';
  }
  // Without Hindi or Odia cues, grammar words of exactly one other language decide it, and
  // so does a marked language the model ranks first even when the message is short.
  const clearlyEnglish = guess?.language === 'en' && guess.confidence >= 0.9;
  const markedLanguages =
    clearlyEnglish || hasNativeIndicScript(text)
      ? []
      : romanizedRegional.filter((code) => romanizedMarkers[code].test(text));
  if (
    guess &&
    markedLanguages.includes(guess.language) &&
    (indic !== 'od-IN' || guess.confidence >= 0.8)
  )
    return guess.language + '-Latn';
  if (!indic && markedLanguages.length === 1) return markedLanguages[0] + '-Latn';
  if (indic) {
    // A short Marathi follow-up without telling words stays Marathi.
    const language =
      indic === 'hi-IN' &&
      /^mr/.test(previousLanguage ?? '') &&
      /\p{Script=Devanagari}/u.test(text) &&
      looksMarathi(text) === undefined
        ? 'mr'
        : canonicalLanguage(indic);
    return hasNativeIndicScript(text) ? language : language + '-Latn';
  }
  if (/\bhinglish\b/i.test(text)) return 'hi-Latn';
  if (confident && ['hi', 'od'].includes(guess.language)) return guess.language + '-Latn';
  // Clear English wording takes precedence over the language of the last turn.
  if (
    /\b(?:i|no|yes|have|haven['’]?t|havent|taken|any|medicine|medicines|pain|not|really|can|you|tell|me|how|what|why|when|where|the|is|are|was|were|my|feel|feeling|doctor|report|blood|please|thanks|thank|normal|range|improve)\b/i.test(
      text,
    )
  )
    return 'en';
  return previousLanguage &&
    previousLanguage !== 'auto' &&
    conversationLanguages.includes(previousLanguage)
    ? previousLanguage
    : 'en';
}
