// Checks that everyday and broken phrases reach the right medical words, that an unclear
// "toilet" problem is asked about instead of guessed, and that weakness does not take over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversations } from '../src/conversations/conversation-manager.js';
import {
  everydaySymptoms,
  suggestsHighSugar,
  unclearToiletProblem,
} from '../src/knowledge/everyday-symptom-words.js';
import { clinicalQueryCues, expandClinicalQuery } from '../src/knowledge/clinical-search-rules.js';
import { clinicalDocumentMatches } from '../src/knowledge/neon-knowledge-search.js';

const cues = (text) => everydaySymptoms(text).cues;
const brokenToilet =
  'i am having problem going to toilet, i go too much and yellow toilet comes and also i drink very water , so much why?';

test('everyday phrases map to the medical words used by the guidelines', () => {
  for (const [text, expected] of [
    ['why am I peeing so much and always thirsty', 'polyuria'],
    ['mujhe baar baar peshab aata hai', 'polyuria'],
    ['when i do bathroom small one it is fire fire paining', 'dysuria'],
    ['peshab karte waqt jalan hoti hai', 'dysuria'],
    ['toilet coming like water many time', 'diarrhoea'],
    ['toilet not coming 4 day stomach tight very hard', 'constipation'],
    ['char din se latrine nahi aa rahi', 'constipation'],
    ['always body no power, face become white white', 'anaemia'],
    ['my father he is sugar man, foot cut not become ok', 'diabetes'],
  ])
    assert.ok(cues(text).includes(expected), text + ' -> ' + cues(text));
  // Opposite problems never mix, in either direction.
  assert.ok(!cues('loose motion nahi ruk raha').includes('constipation'));
  assert.doesNotMatch(expandClinicalQuery('chari dina hela jhada heuni peta tight'), /diarrh/);
  // Ordinary sentences and general advice questions add nothing.
  for (const text of [
    'which phone has best battery',
    'my toilet flush is broken',
    'should I drink a lot of water every day?',
    'my car engine is burning oil too much',
  ])
    assert.deepEqual(cues(text), [], text);
  assert.ok(suggestsHighSugar('bar bar peshab aur bahut pyaas'));
  assert.ok(!suggestsHighSugar('bar bar peshab'));
  // Repeating a word is how many people say "a lot".
  assert.ok(
    suggestsHighSugar('my mother pee going going all night and bottle bottle water finish'),
  );
  assert.deepEqual(cues('my phone calls keep coming coming all night'), []);
});

test('everyday descriptions of ringworm reach its medical name', () => {
  for (const text of [
    'I have a round itchy patch on my arm that is getting bigger',
    'skin round round circle coming, very itching',
    'pair pe daad ho gaya hai, bahut khujli hai',
    'gol daag hai aur khujli hoti hai',
    'मुझे दाद है और खुजली होती है',
    'is ringworm contagious?',
  ])
    assert.ok(cues(text).includes('dermatophytoses'), text);
  for (const text of [
    'my dad has a cough and itching eyes',
    'sabne mere gaane ko daad di',
    'jadu dekhne gaye the',
    'my eyes are itchy all year round',
    'I bought a round table',
  ])
    assert.ok(!cues(text).includes('dermatophytoses'), text);
});

test('everyday acidity words are understood, but possible heart trouble is not called acidity', () => {
  for (const text of [
    'khana khane ke baad seene me jalan aur khatti dakar',
    'chest burning after eating and sour water coming in mouth',
    'pet mein gas aur acidity ho rahi hai',
    'ମୋ ଛାତି ପୋଡୁଛି ଖାଇବା ପରେ',
    'सीने में जलन और खट्टी डकार',
  ])
    assert.ok(cues(text).includes('heartburn'), text);
  for (const text of [
    'chest pain with sweating and left arm pain',
    'seene me jalan aur pasina aa raha hai',
    'chest pain since morning',
    'burning when I pee',
    'my pet dog is ill',
  ])
    assert.ok(!cues(text).includes('heartburn'), text);
});

test('weakness beside a clearer problem does not turn the search into low blood', () => {
  const motions = 'subah se loose motion ho raha hai aur kamzori hai';
  assert.doesNotMatch(expandClinicalQuery(motions), /an[a]?emia|weakness/);
  assert.ok(!clinicalQueryCues(motions).includes('kamzori'));
  const lowBlood = { document_title: 'Anemia Mukt Bharat', source_file_name: 'a.pdf' };
  // On its own, or with heavy periods, weakness still points to low blood.
  for (const text of ['mujhe hamesha kamzori rehti hai', 'periods heavy hai aur kamzori hai']) {
    assert.match(expandClinicalQuery(text), /anemia/);
    assert.ok(clinicalDocumentMatches(lowBlood, text));
  }
});

test('only a toilet problem that could be pee or stool is unclear', () => {
  for (const text of [
    brokenToilet,
    'i have toilet problem',
    'bathroom bar bar jana pad raha hai',
    'toilet jiba re asubidha heuchi',
    'मुझे टॉयलेट में दिक्कत है',
    'ମୋର ବାଥରୁମରେ ଅସୁବିଧା ହେଉଛି',
  ])
    assert.ok(unclearToiletProblem(text), text);
  for (const text of [
    'toilet coming like water',
    'toilet not coming 4 day stomach tight very hard',
    'it burns when I pee in the toilet',
    'my toilet flush is broken at home',
    'I slipped in the bathroom and my knee hurts',
    'where is the nearest public toilet',
    'I feel dizzy in the bathroom',
  ])
    assert.ok(!unclearToiletProblem(text), text);
  assert.ok(!unclearToiletProblem('toilet problem again', ['I pee a lot']));
});

async function chat() {
  const requests = [];
  const searches = [];
  const service = createConversations({
    store: { profile: async () => ({ id: 'p', kind: 'self', details: { age: 30 } }) },
    medicationLookup: async () => [],
    retrieve: async (_module, text) => {
      searches.push(text);
      return { status: 'ready', sources: [] };
    },
    generate: async (request) => {
      requests.push(request);
      return { text: 'Since when is this happening?', status: 'complete' };
    },
  });
  const session = await service.start('a', { module: 'tann', mode: 'temporary', profileId: 'p' });
  const send = (text, language) =>
    service.send('a', session.id, { text }, { language }, { externalConsent: true });
  return { send, requests, searches };
}

test('an unclear toilet problem is asked about once, then searched with the answer', async () => {
  const { send, requests, searches } = await chat();
  const first = await send(brokenToilet);
  assert.match(first.text, /pee \(urine\) or with potty/);
  assert.deepEqual(first.choices, ['Pee', 'Potty', 'Both', 'Not sure']);
  assert.equal(first.status, 'complete');
  assert.equal(requests.length + searches.length, 0);
  await send('Pee');
  assert.equal(requests.length, 1);
  assert.match(searches[0], /toilet[\s\S]*Pee/);
  assert.ok(cues(searches[0]).includes('polyuria'));
  assert.match(JSON.stringify(requests[0].messages), /high blood sugar/);

  const unsure = await chat();
  await unsure.send('i have toilet problem');
  assert.notEqual((await unsure.send('Not sure')).text, first.text);
  assert.match(JSON.stringify(unsure.requests[0].messages), /Do not assume loose motions/);
});

test('the toilet question follows the chat language and never delays urgent help', async () => {
  const hinglish = await (await chat()).send('mujhe toilet mein dikkat ho rahi hai');
  assert.deepEqual(hinglish.choices, ['Peshab', 'Potty', 'Dono', 'Pata nahi']);
  const spoken = await (await chat()).send('मुझे टॉयलेट में दिक्कत है', 'hi-IN');
  assert.match(spoken.text, /पेशाब/);
  assert.equal(spoken.choices, undefined);
  const urgent = await (
    await chat()
  ).send('I have a toilet problem and severe chest pain with sweating');
  assert.equal(urgent.status, 'safety_response');
});
