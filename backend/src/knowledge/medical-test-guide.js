// The medical tests AyuTann may name: ones people can do at home, ones a lab usually does
// without a doctor's slip, and ones only a doctor should decide. Each turn, the conversation
// manager picks the few that fit the person's words, so the model never chooses from memory.
// Purpose and preparation were checked against MedlinePlus (US National Library of Medicine)
// lab-test and scan pages on 2026-12-28. Whether a lab needs a slip varies, hence "usually".
import { expandClinicalQuery } from './clinical-search-rules.js';

const noPreparation = 'no fasting';
const eightHourFast =
  'empty stomach for at least 8 hours, only plain water is fine, best early in the morning after a good sleep';

/**
 * where: home, lab or doctor. names: how people ask for it. fits: symptoms, or likely causes
 * from the case notes, that make it useful.
 */
export const medicalTests = [
  {
    name: 'temperature with a thermometer',
    where: 'home',
    names: /thermometer|check (?:my |the )?temperature/iu,
    fits: /\bfever\b|bukhar|बुखार|ଜ୍ୱର/iu,
    checks: 'whether there is really a fever and if it is rising',
    prepare: 'wait a while after hot or cold drinks',
  },
  {
    name: 'BP (blood pressure) with a machine',
    where: 'home',
    names: /\b(?:bp|blood pressure)\b/iu,
    fits: /headache|dizz|hypertension|chakkar|vertigo|swelling in (?:my )?(?:feet|legs)/iu,
    checks: 'whether blood pressure is high or low',
    prepare: 'no tea, coffee, smoking or exercise for 30 minutes before, then sit quietly',
  },
  {
    name: 'finger-prick sugar test (glucometer)',
    where: 'home',
    names: /glucometer|sugar machine/iu,
    fits: /low sugar|hypoglyc|\bdiabet/iu,
    checks: 'blood sugar at this moment',
    prepare: 'wash and dry hands first; it does not confirm diabetes',
  },
  {
    name: 'oxygen reading (pulse oximeter)',
    where: 'home',
    names: /oximeter|\bspo2\b|oxygen level/iu,
    fits: /pneumonia|asthma|bronchitis|covid|breathless|shortness of breath/iu,
    checks: 'oxygen in the blood; 95 to 100 percent is usual',
    prepare:
      'warm hands, no nail polish; a normal reading never makes trouble breathing safe to ignore',
  },
  {
    name: 'home pregnancy test (urine kit)',
    where: 'home',
    names: /pregnancy (?:test|kit)/iu,
    fits: /missed (?:my |her )?period|late period|period (?:is |has been )?(?:late|missed|delayed)|period (?:nahi|miss)|\bpregnan/iu,
    checks: 'whether a missed period is due to pregnancy',
    prepare: 'do not drink a lot of water just before; repeat after a few days if still unsure',
  },
  {
    name: 'CBC (complete blood count)',
    where: 'lab',
    names: /\bcbc\b|complete blood count|h(?:a)?emoglobin test/iu,
    fits: /an(?:a)?emi|tired|fatigue|weakness|low iron|iron deficien|hair ?(?:fall|loss)|baal (?:jhad|gir)|pale|\bfever\b|infection|bruis|heavy (?:period|bleeding)/iu,
    checks: 'weak blood (anemia) and signs of infection',
    prepare: noPreparation,
  },
  {
    name: 'ferritin',
    where: 'lab',
    names: /ferritin|iron (?:test|level|store)/iu,
    fits: /an(?:a)?emi|low iron|iron deficien|hair ?(?:fall|loss)|baal (?:jhad|gir)|tired|fatigue|heavy (?:period|bleeding)|restless legs/iu,
    checks: 'how much iron the body has stored',
    prepare: 'usually a morning test; some labs want an empty stomach, so ask the lab first',
  },
  {
    name: 'TSH (thyroid test)',
    where: 'lab',
    names: /\btsh\b|thyroid (?:test|profile|check)/iu,
    fits: /thyroid|hair ?(?:fall|loss)|baal (?:jhad|gir)|weight (?:gain|loss)|always cold|feel(?:ing)? cold|irregular period|tired|fatigue/iu,
    checks: 'whether the thyroid is slow or overactive',
    prepare: noPreparation + '; tell the lab about thyroid medicine or biotin',
  },
  {
    name: 'fasting blood sugar',
    where: 'lab',
    names: /fasting (?:blood )?(?:sugar|glucose)|(?:blood )?(?:sugar|glucose) test/iu,
    fits: /diabet|thirst|polyuria|(?:frequent|a lot of|too much) (?:urin|pee)|(?:pee|urinat|passing urine)\w* (?:a lot|often|frequently)|insulin resistance|slow(?:ly)? healing/iu,
    checks: 'sugar in the blood after a night without food',
    prepare: eightHourFast,
  },
  {
    name: 'HbA1c (three-month sugar average)',
    where: 'lab',
    names: /hba1c|\ba1c\b/iu,
    fits: /diabet|thirst|polyuria|(?:frequent|a lot of|too much) (?:urin|pee)|(?:pee|urinat|passing urine)\w* (?:a lot|often|frequently)|insulin resistance|slow(?:ly)? healing/iu,
    checks: 'average sugar over about three months',
    prepare: noPreparation,
  },
  {
    name: 'vitamin D',
    where: 'lab',
    names: /vitamin ?d/iu,
    fits: /vitamin d|bone pain|body ?ache|muscle (?:pain|weakness)|osteomalacia/iu,
    checks: 'low vitamin D, a cause of bone and muscle aches',
    prepare: noPreparation,
  },
  {
    name: 'vitamin B12',
    where: 'lab',
    names: /\bb ?-?12\b/iu,
    fits: /b ?-?12|tingling|numb|pins and needles|jhunjhuni|neuropathy|memory|vegetarian|vegan/iu,
    checks: 'low B12, a cause of tingling, numbness and tiredness',
    prepare: 'some labs want an empty stomach, so ask the lab first',
  },
  {
    name: 'urine routine test',
    where: 'lab',
    names: /urine (?:test|routine|culture)|urinalysis/iu,
    fits: /dysuria|burning (?:urin|when i pee)|urinary|urine infection|\buti\b|kidney stone|blood in (?:my )?urine/iu,
    checks: 'infection, blood or sugar in urine',
    prepare: 'use the clean cup from the lab and catch the middle part of the urine',
  },
  {
    name: 'dengue test',
    where: 'lab',
    names: /dengue (?:test|ns1)|\bns1\b/iu,
    fits: /dengue|\bfever\b.*(?:body ?ache|joint|behind (?:my |the )?eyes|mosquito)|(?:body ?ache|joint|mosquito).*\bfever\b/iu,
    checks:
      'dengue; tell the lab which day of fever it is, because that decides the right type (NS1 early, antibody later)',
    prepare: noPreparation + '; a normal result on the wrong day can miss it',
  },
  {
    name: 'malaria test',
    where: 'lab',
    names: /malaria/iu,
    fits: /malaria|\bfever\b.*(?:chills|shiver|mosquito)|(?:chills|shiver|mosquito).*\bfever\b|kapkapi/iu,
    checks: 'malaria, when fever comes with shivering',
    prepare: noPreparation + '; do it the same day, and it may need repeating if fever goes on',
  },
  {
    name: 'cholesterol test (lipid profile)',
    where: 'lab',
    names: /cholesterol|lipid/iu,
    fits: /cholesterol|lipid|triglycerid/iu,
    checks: 'fats in the blood that affect the heart',
    prepare:
      'some labs want an empty stomach for 9 to 12 hours with only plain water, so ask the lab first; morning is best',
  },
  {
    name: 'liver test (LFT)',
    where: 'lab',
    names: /\blft\b|liver (?:function )?test/iu,
    fits: /jaundice|hepatitis|liver|yellow eyes|dark urine/iu,
    checks: 'how the liver is working',
    prepare:
      'often an empty stomach for 10 to 12 hours with only plain water, so ask the lab first',
  },
  {
    name: 'creatinine (kidney test)',
    where: 'lab',
    names: /creatinine|\bkft\b|kidney (?:function )?test/iu,
    fits: /kidney (?:disease|problem)|swelling in (?:my )?(?:feet|legs|face)|foamy urine|hypertension|diabet/iu,
    checks: 'how well the kidneys clean the blood',
    prepare: 'avoid meat the day before; ask the lab about fasting',
  },
  {
    name: 'uric acid',
    where: 'lab',
    names: /uric acid/iu,
    fits: /\bgout\b|uric acid|big toe/iu,
    checks: 'uric acid, linked with gout (sudden painful swollen joint)',
    prepare: noPreparation + '; it can be normal during an attack',
  },
  {
    name: 'stool test',
    where: 'lab',
    names: /stool (?:test|routine)/iu,
    fits: /worms?\b|parasite|giardia|(?:diarrh|loose motion).*(?:week|days)|amoeb/iu,
    checks: 'worms, germs or hidden blood',
    prepare: noPreparation + '; use the clean box from the lab',
  },
  {
    name: 'H. pylori test',
    where: 'doctor',
    names: /pylori/iu,
    fits: /pylori|peptic ulcer|stomach ulcer|ulcer disease/iu,
    checks: 'a stomach germ that causes ulcers',
    prepare: 'acidity medicines can hide it, so a doctor plans which to pause and when',
  },
  {
    name: 'TB test (sputum or chest X-ray)',
    where: 'doctor',
    names: /\btb test|sputum/iu,
    fits: /tubercul|\btb\b|cough.*(?:[2-9]|two|three|four) (?:weeks?|months?)|night sweats/iu,
    checks: 'TB, when cough lasts more than two weeks',
    prepare: 'go to a government health centre, where TB testing is free',
  },
  {
    name: 'typhoid blood culture',
    where: 'doctor',
    names: /typhoid|widal/iu,
    fits: /typhoid/iu,
    checks: 'typhoid; the quick Widal test is often wrong',
    prepare: 'best before any antibiotic is started',
  },
  {
    name: 'ECG',
    where: 'doctor',
    names: /\be[ck]g\b/iu,
    fits: /palpitation|heart ?beat|arrhythmia|dil ki dhadkan/iu,
    checks: 'the rhythm of the heart',
    prepare: 'quick and painless; for chest pain now go to hospital instead of booking a test',
  },
  {
    name: 'treadmill heart test (TMT)',
    where: 'doctor',
    names: /\btmt\b|treadmill|stress test/iu,
    checks: 'the heart under effort',
    prepare: 'can be risky with some heart problems, so it is done with a doctor present',
  },
  {
    name: 'X-ray',
    where: 'doctor',
    names: /x[ -]?ray/iu,
    fits: /fracture|broken bone|arthritis/iu,
    checks: 'bones and lungs',
    prepare: 'uses a little radiation, so a doctor decides; say if pregnancy is possible',
  },
  {
    name: 'ultrasound',
    where: 'doctor',
    names: /ultrasound|sonography|\busg\b/iu,
    fits: /gall ?stone|kidney stone|\bpcos\b|\bpcod\b|fibroid|appendic/iu,
    checks: 'organs in the belly using sound waves, no radiation',
    prepare: 'a doctor says which part to scan, and whether to fast or fill the bladder',
  },
  {
    name: 'CT scan',
    where: 'doctor',
    names: /\bct\b|cat scan/iu,
    checks: 'detailed pictures inside the body',
    prepare: 'more radiation than an X-ray, so only when a doctor finds a clear reason',
  },
  {
    name: 'MRI',
    where: 'doctor',
    names: /\bmri\b/iu,
    checks: 'detailed pictures of brain, spine and joints, no radiation',
    prepare:
      'costly, often shows harmless changes, and unsafe with some metal implants, so a doctor decides',
  },
  {
    name: 'endoscopy',
    where: 'doctor',
    names: /endoscop|colonoscop/iu,
    checks: 'the food pipe, stomach or bowel with a small camera',
    prepare: 'done by a specialist in hospital',
  },
  {
    name: 'biopsy',
    where: 'doctor',
    names: /biops/iu,
    checks: 'a tiny piece of tissue under a microscope',
    prepare: 'needs a specialist',
  },
];

const asksPattern =
  /\b(?:tests?|scans?|check-?up|jaa?nch|lab)\b|टेस्ट|जा[ँं]च|ଟେଷ୍ଟ|ପରୀକ୍ଷା|স্ক্যান|টেস্ট/iu;
const named = (text) => medicalTests.filter((test) => test.names.test(text));

/** True when the newest message is about a medical test, by name or in general. */
export const asksAboutTests = (text) => asksPattern.test(text) || named(text).length > 0;

/**
 * Up to five tests for this turn. A test the person named comes first, then tests for the
 * likely causes, then tests for the symptoms they described.
 */
export function matchingTests({ text, earlier = [], causes = [] }) {
  // "No fever" must not suggest a fever test.
  const said = expandClinicalQuery(
    [...earlier, text].join(' . ').replace(/\b(?:no|without)\s+(?:any\s+)?\p{L}+/giu, ' '),
  );
  const likely = causes.join(' . ');
  const asked = named(text);
  return medicalTests
    .map((test, order) => ({
      test,
      order,
      score:
        (asked.includes(test) ? 4 : 0) +
        (likely && test.fits?.test(likely) ? 2 : 0) +
        (test.fits?.test(said) ? 1 : 0),
    }))
    .filter((row) => row.score)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, 5)
    .map((row) => row.test);
}

const places = {
  home: 'can be done at home',
  lab: 'can be done at a lab, usually without a doctor’s slip',
  doctor: 'only through a doctor',
};
const testLine = ({ name, where, checks, prepare }) =>
  name + ' (' + places[where] + '): checks ' + checks + '. Before it: ' + prepare + '.';

/** Prompt section for one turn. Empty when tests are not relevant to it. */
export function testInstruction({ tests, asked, spoken, child } = {}) {
  if (!tests?.length && !asked) return '';
  return (
    '\nTests: name one only in a final answer or when the user asks about tests, never while still narrowing down. ' +
    (tests?.length
      ? 'Choose only from this checked list, at most ' +
        (spoken ? 'two' : 'three') +
        ', and only those that fit what the user said: ' +
        tests.map(testLine).join(' ') +
        ' Explain it like a caring person talking, in this order: why this test makes sense for their signs, the test name with what it checks in simple words, whether they can do it themselves (say if a lab usually needs no doctor’s slip), and how to prepare, including when the lab should be asked about an empty stomach. Never skip the last two. '
      : 'No checked test matches yet, so ask the one detail that decides which test fits, or say plainly that none is needed now. ') +
    'For a doctor-only test, say why a doctor must decide and one thing they can do or check meanwhile. Never suggest a full body package. A normal result does not rule everything out, so say to see a doctor if the problem goes on. ' +
    (child
      ? 'This is for a child: ask a child doctor before any lab test and never tell them to fast. '
      : 'If they are pregnant or take insulin or sugar medicine, say to ask their doctor before fasting. ') +
    (asked
      ? 'The user is asking about tests now, so answer that first this turn, before any question, even if you are still narrowing down. '
      : '') +
    (spoken
      ? 'The listener cannot look back, so say preparation only once, in the ending, and keep everything before the ending to three short sentences. The ending repeats what to remember, in a fresh, friendly way in their language, like: So remember the names, CBC and ferritin. ' +
        (tests?.some((test) => test.prepare === eightHourFast)
          ? 'Only for fasting blood sugar add: And remember, empty stomach for at least 8 hours, plain water is fine, and it is best to go in the morning after a good sleep. '
          : '') +
        'For any other test repeat only its own preparation from the list, such as asking the lab about an empty stomach, and never make up fasting hours. Then last: Once it is done, show me the report and I will help you understand it. Always finish this ending. '
      : 'End the test part by inviting them to upload the report here so you can explain it.')
  );
}

/** Compact list for live calls, which cannot match tests turn by turn. */
export const voiceTestGuide =
  ' Medical tests: when the picture is clear or the user asks, name one or two tests from this list that fit, instead of only saying see a doctor. First say why it makes sense, then the name and what it checks, and whether they can do it themselves. End by repeating the test names, any empty-stomach rule, and that they can upload the report in chat for help understanding it. This may take five or six short sentences. For urgent signs send them to hospital, never to a test. For children, pregnancy or sugar medicine, ask their doctor before fasting. List: ' +
  Object.keys(places)
    .map(
      (where) =>
        places[where] +
        ': ' +
        medicalTests
          .filter((test) => test.where === where)
          .map((test) => test.name + (where === 'lab' ? ' [' + test.prepare + ']' : ''))
          .join('; '),
    )
    .join('. ') +
  '.';
