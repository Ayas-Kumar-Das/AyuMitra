// Recognizes which Indian language a message typed in English letters is written in, for
// example "enakku rendu naala kaichal" (Tamil) or "amar matha byatha korche" (Bengali).
// The model is built offline by backend/scripts/build_romanized_languages.py from the
// Aksharantar, IndicXlit, IndicCMix and Hinglish transliteration datasets.

/** Character n-gram language guesser for Romanized Indian languages; English is one class. */
import { readFileSync } from 'node:fs';

let model;
function load() {
  if (model) return model;
  const data = JSON.parse(
    readFileSync(new URL('./data/romanized-languages.json', import.meta.url), 'utf8'),
  );
  const features = data.features.split('\n');
  model = {
    ...data,
    index: new Map(features.map((feature, position) => [feature, position])),
    weights: Object.fromEntries(
      data.classes.map((code) => [code, Buffer.from(data.tables[code], 'base64')]),
    ),
  };
  return model;
}

function featuresOf(word, maxN) {
  const padded = '^' + word + '$';
  const out = [];
  for (let n = 1; n <= maxN; n++)
    for (let i = 0; i + n <= padded.length; i++) {
      const gram = padded.slice(i, i + n);
      if (gram !== '^' && gram !== '$') out.push(gram);
    }
  out.push('w:' + word);
  return out;
}

/**
 * Scores Latin-letter text against English and each Romanized Indian language.
 * Returns `{ language, confidence, words }` where `confidence` is the probability-like share
 * of the top language after scaling scores per word, or `undefined` for text without
 * Latin words. Native-script text is left to the script checks in regional-languages.js.
 */
export function guessRomanizedLanguage(text) {
  const words =
    String(text ?? '')
      .toLowerCase()
      .match(/[a-z]+/g) ?? [];
  if (!words.length) return;
  const { classes, floor, scale, maxN, index, weights } = load();
  const scores = Object.fromEntries(classes.map((code) => [code, 0]));
  for (const word of words.slice(0, 60))
    for (const feature of featuresOf(word, maxN)) {
      const position = index.get(feature);
      if (position === undefined) continue;
      for (const code of classes) scores[code] += floor[code] + weights[code][position] / scale;
    }
  // Average per word so long messages are not over-confident, then soften into shares.
  const top = Math.max(...Object.values(scores));
  const shares = Object.fromEntries(
    classes.map((code) => [code, Math.exp((scores[code] - top) / Math.max(1, words.length))]),
  );
  const sum = Object.values(shares).reduce((a, b) => a + b, 0);
  const ranked = classes.map((code) => [code, shares[code] / sum]).sort((a, b) => b[1] - a[1]);
  return {
    language: ranked[0][0],
    confidence: ranked[0][1],
    runnerUp: ranked[1][0],
    words: words.length,
  };
}

/** Plain-English names for the languages the model knows. */
export function romanizedLanguageName(code) {
  return load().names[code];
}

/**
 * Short real examples of how people type a language in English letters, taken from
 * IndicCMix, for the reply style. Empty until the IndicCMix data has been built in.
 */
export function romanizedExamples(code, module) {
  return load().examples?.[code]?.[module] ?? [];
}
