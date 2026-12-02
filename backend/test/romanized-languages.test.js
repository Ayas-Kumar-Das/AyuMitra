// Romanized Indian languages: detection, reply instructions and symptom search terms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages, languageFor } from '../src/conversations/model-messages.js';
import { guessRomanizedLanguage } from '../src/conversations/romanized-language-id.js';
import { clinicalQueryCues, expandClinicalQuery } from '../src/knowledge/clinical-search-rules.js';

test('messages typed in English letters are recognised for each Indian language', () => {
  const cases = [
    ['enakku rendu naala kaichal irukku', 'ta-Latn'],
    ['naan romba sad ah iruken', 'ta-Latn'],
    ['naaku tala noppi ga undi', 'te-Latn'],
    ['amar matha byatha korche', 'bn-Latn'],
    ['ami khub klanto lagche', 'bn-Latn'],
    ['mala kal pasun taap aahe', 'mr-Latn'],
    ['maru pet dukhe che', 'gu-Latn'],
    ['nanage jwara bandide', 'kn-Latn'],
    ['enikku thala vedana und', 'ml-Latn'],
    ['mainu kal ton bukhar hai', 'pa-Latn'],
    ['mujhe kal se bukhar hai', 'hi-Latn'],
    ['yaar aaj mood bilkul off hai', 'hi-Latn'],
    ['mo peta bindhuchi kali ru', 'od-Latn'],
    ['mun bahut dukhi achi aji', 'od-Latn'],
    ['I have had a headache since yesterday', 'en'],
    ['the kay test result is normal', 'en'],
  ];
  for (const [text, language] of cases) assert.equal(languageFor(text, 'auto'), language, text);
  // Short ambiguous follow-ups keep the previous turn's language.
  assert.equal(languageFor('ok', 'auto', 'ta-Latn'), 'ta-Latn');
  assert.equal(guessRomanizedLanguage('enakku kaichal irukku').language, 'ta');
});

test('replies to Romanized regional languages stay in that language and in English letters', () => {
  const system = buildMessages({
    module: 'tann',
    language: 'ta-Latn',
    history: [],
    text: 'enakku kaichal irukku',
    context: {},
    maxBytes: 20000,
  })[0].content;
  assert.match(system, /typed Tamil in English letters/);
  assert.match(
    system,
    /CRITICAL SCRIPT RULE: Write the entire reply in everyday Tamil using only English \(Latin\) letters/,
  );
  const mann = buildMessages({
    module: 'mann',
    language: 'bn-Latn',
    history: [],
    text: 'ami khub eka lagche',
    context: {},
    maxBytes: 20000,
  })[0].content;
  assert.match(mann, /typed Bengali in English letters/);
});

test('Romanized symptom words reach the guideline search only in their own language', () => {
  assert.match(expandClinicalQuery('enakku rendu naala kaichal irukku'), /fever/);
  assert.match(expandClinicalQuery('naaku tala noppi ga undi'), /headache/);
  assert.match(expandClinicalQuery('enikku pani undu innale muthal'), /fever/);
  assert.deepEqual(clinicalQueryCues('pani pi lo yaar'), []);
  assert.ok(clinicalQueryCues('amar matha byatha korche').includes('headache'));
});
