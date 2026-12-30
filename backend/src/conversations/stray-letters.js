// Cleans letters of another script that a model sometimes slips into a reply, such as a Chinese
// word in the middle of Kannada or a Gujarati ending on Marathi typed in English letters.
//
// Letters from another Indian script are respelled in the reply's own script, so no word is lost.
// Letters nobody asked for from elsewhere (Chinese, Arabic, Cyrillic and so on) are removed.

import { canonicalLanguage, regionalNames } from './regional-languages.js';

// Indian scripts share one layout: the same sound sits at the same place in each block.
const blocks = {
  Devanagari: 0x900,
  Bengali: 0x980,
  Gurmukhi: 0xa00,
  Gujarati: 0xa80,
  Oriya: 0xb00,
  Tamil: 0xb80,
  Telugu: 0xc00,
  Kannada: 0xc80,
  Malayalam: 0xd00,
};
const scriptOf = {
  hi: 'Devanagari',
  mr: 'Devanagari',
  od: 'Oriya',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  gu: 'Gujarati',
  kn: 'Kannada',
  ml: 'Malayalam',
  pa: 'Gurmukhi',
};
const foreign = ['Han', 'Hiragana', 'Katakana', 'Hangul', 'Cyrillic', 'Arabic', 'Hebrew', 'Thai'];
const finder = Object.fromEntries(
  [...Object.keys(blocks), ...foreign].map((name) => [
    name,
    new RegExp(`\\p{Script=${name}}`, 'u'),
  ]),
);
const asksAboutLanguage = new RegExp(
  `\\b(?:${Object.values(regionalNames).join('|')}|oriya|sanskrit|urdu|script|translat\\w*)\\b`,
  'iu',
);

const consonants =
  'k kh g gh n ch chh j jh n t th d dh n t th d dh n n p ph b bh m y r r l l l v sh sh s h'.split(
    ' ',
  );
const vowels = 'a aa i i u u ru l e e e ai o o o au'.split(' ');
const vowelSigns = 'aa i i u u ru ru e e e ai o o o au'.split(' ');

/** Everyday English spelling of a word written in an Indian script. */
function spellInLatin(word, base) {
  let out = '';
  let open = false; // The last consonant still carries its built-in "a".
  for (const letter of word) {
    const at = letter.codePointAt(0) - base;
    if (at >= 0x3e && at <= 0x4c) {
      out += vowelSigns[at - 0x3e];
      open = false;
    } else if (at === 0x4d) open = false;
    else if (at !== 0x3c && letter !== '\u200c' && letter !== '\u200d') {
      if (open) out += 'a';
      open = false;
      if (at >= 0x15 && at <= 0x39) {
        out += consonants[at - 0x15];
        open = true;
      } else if (at >= 0x05 && at <= 0x14) out += vowels[at - 0x05];
      else if (at === 0x01 || at === 0x02) out += 'n';
      else if (at === 0x5c || at === 0x5d) {
        out += at === 0x5c ? 'd' : 'dh';
        open = true;
      } else if (at >= 0x66 && at <= 0x6f) out += at - 0x66;
    }
  }
  return open && out.length === 1 ? out + 'a' : out;
}

/** The same word in another Indian script, or undefined when that script lacks one of its letters. */
function respell(word, from, to) {
  const letters = [...word].map((letter) =>
    letter === '\u200c' || letter === '\u200d'
      ? letter
      : String.fromCodePoint(letter.codePointAt(0) - from + to),
  );
  return letters.every((letter) => /[\p{L}\p{M}\p{N}\u200c\u200d]/u.test(letter))
    ? letters.join('')
    : undefined;
}

/** Scripts that do not belong in a reply in this language. `asked` is what the user wrote. */
function strayScripts(language, asked) {
  const own = scriptOf[canonicalLanguage(String(language)).replace(/-Latn$/, '')];
  // An unknown language, or a question about languages, may rightly need several Indian scripts.
  const indian =
    language === 'en' || language === 'auto' || asksAboutLanguage.test(asked)
      ? []
      : Object.keys(blocks).filter(
          (name) =>
            name !== own && !(name === 'Devanagari' && ['hinglish', 'hi-Latn'].includes(language)),
        );
  return [...indian, ...foreign].filter((name) => !finder[name].test(asked));
}

export function hasStrayLetters(text, language, asked = '') {
  return strayScripts(language, asked).some((name) => finder[name].test(text));
}

/** The reply with stray letters cleaned. A reply mostly in another script is left as it is. */
export function cleanStrayLetters(text, language, asked = '') {
  const stray = strayScripts(language, asked).filter((name) => finder[name].test(text));
  if (!stray.length) return text;
  const letters = [...text].filter((letter) => /\p{L}/u.test(letter));
  const wrong = letters.filter((letter) => stray.some((name) => finder[name].test(letter)));
  if (wrong.length > letters.length * 0.2) return text;
  const target = /-Latn$|^hinglish$/.test(language)
    ? undefined
    : blocks[scriptOf[canonicalLanguage(language)]];
  let clean = text;
  for (const name of stray) {
    const run = `\\p{Script=${name}}[\\p{Script=${name}}\\u200c\\u200d]*`;
    if (blocks[name])
      clean = clean.replace(
        new RegExp(run, 'gu'),
        (word) =>
          (target && respell(word, blocks[name], target)) ?? spellInLatin(word, blocks[name]),
      );
    else
      clean = clean
        .replace(new RegExp(`[ \\t]*\\(\\s*${run}(?:\\s+${run})*\\s*\\)`, 'gu'), '')
        .replace(new RegExp(`[ \\t]+${run}(?=[\\s.,;:!?।)]|$)`, 'gu'), '')
        .replace(new RegExp(run, 'gu'), '');
  }
  return clean;
}
