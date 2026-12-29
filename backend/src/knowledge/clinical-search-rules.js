// Recognizes common symptom words, medicine brands and clinical topics in AyuTann questions.
// The guideline search uses these rules to find relevant evidence and avoid unrelated
// specialist documents.

/** Shared clinical concepts and specialist scope rules for SQLite and Neon retrieval. */
import { guessRomanizedLanguage } from '../conversations/romanized-language-id.js';
import { everydaySymptoms } from './everyday-symptom-words.js';
import { romanizedSymptomCues } from './romanized-symptom-terms.js';

/**
 * The Indian language of a question typed in English letters ("enakku kaichal irukku" is
 * Tamil), or undefined for English, native-script or unclear text.
 */
export function romanizedIndicLanguage(text) {
  if (/[^\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}\p{M}]/u.test(text)) return;
  const guess = guessRomanizedLanguage(text);
  return guess && guess.language !== 'en' && guess.confidence >= 0.5 ? guess.language : undefined;
}
function romanizedCuesOf(text) {
  const cues = romanizedSymptomCues(text, romanizedIndicLanguage(text));
  // Odia "jhada heuni" means stool is not coming, the opposite of loose motions.
  return everydaySymptoms(text).constipation ? cues.filter((cue) => cue !== 'diarrhea') : cues;
}
const concepts = {
  throat: [
    'sore throat',
    'throat irritation',
    'throat burning',
    'tanti poduchi',
    'tanti poda',
    'ତଣ୍ଟି ପୋଡ଼ୁଛି',
    'ତଣ୍ଟି ପୋଡୁଛି',
    'ଗଳା ଯନ୍ତ୍ରଣା',
    'gale mein dard',
    'गले में दर्द',
    'गले में जलन',
    'গলা ব্যথা',
    'தொண்டை வலி',
    'గొంతు నొప్పి',
  ],
  hypertension: ['high blood pressure', 'bp', 'hypertension', 'रक्तचाप', 'ଉଚ୍ଚ ରକ୍ତଚାପ'],
  gastritis: [
    'acidity',
    'acid reflux',
    'gerd',
    'heartburn',
    'gastritis',
    'burning in my stomach',
    'stomach burning',
    'burning stomach',
    'burning in stomach',
    'chest burning',
    'pet mein jalan',
    'pet me jalan',
    'seene mein jalan',
    'seene me jalan',
    'peta jaluchi',
    'peta poduchi',
    'पेट में जलन',
    'सीने में जलन',
    'ପେଟ ଜଳୁଛି',
    'ପେଟ ପୋଡ଼ୁଛି',
    'gas',
    'एसिडिटी',
    'ଗ୍ୟାସ୍',
  ],
  respiratory: [
    'cough',
    'breathlessness',
    'shortness of breath',
    'wheezing',
    'asthma',
    'pneumonia',
    'khansi',
    'saans',
    'खांसी',
    'खाँसी',
    'କାଶ',
    'কাশি',
    'இருமல்',
    'దగ్గు',
  ],
  headache: [
    'headache',
    'migraine',
    'sar dard',
    'sir dard',
    'सिरदर्द',
    'सिर दर्द',
    'ମୁଣ୍ଡବିନ୍ଧା',
    'ମୁଣ୍ଡ ବିନ୍ଧା',
    'mundabindha',
    'মাথাব্যথা',
    'தலைவலி',
    'తలనొప్పి',
  ],
  thyroid: ['thyroid', 'hypothyroidism', 'hyperthyroidism', 'tsh'],
  jaundice: ['jaundice', 'yellow eyes', 'piliya', 'पीलिया', 'କାମଳ'],
  dehydration: ['dehydration', 'ors', 'oral rehydration', 'electral', 'pani ki kami'],
  sinus: ['sinus', 'sinusitis', 'sinus pressure', 'eyebrow headache', 'pain above my eyebrow'],
  urination: [
    'urination',
    'urinary',
    'dysuria',
    'peshab',
    'moot',
    'susu',
    'burning urination',
    'burning when i pee',
    'when i pee',
    'peeing',
    'polyuria',
    'frequent urination',
    'पेशाब',
    'पेशाब में जलन',
    'ପରିସ୍ରା',
    'ପରିସ୍ରା ଜଳା',
    'parisra',
  ],
  dysuria: ['dysuria', 'burning urination', 'peshab mein jalan', 'peshab me jalan', 'ପରିସ୍ରାରେ ଜଳା'],
  thirst: ['thirsty', 'thirst', 'polydipsia', 'pyaas', 'pyas', 'ପିଆସ', 'प्यास'],
  anemia: [
    'anemia',
    'anaemia',
    'weakness',
    'dizziness',
    'kamzori',
    'kamjori',
    'thakan',
    'thakaan',
    'thakawat',
    'fatigue',
    'tiredness',
    'always tired',
    'थकान',
    'ଥକ୍କା',
    'iron deficiency',
    'iron kami',
    'chakkar',
    'khoon ki kami',
    'खून की कमी',
    'कमजोरी',
    'चक्कर',
    'ରକ୍ତହୀନତା',
    'ଦୁର୍ବଳତା',
  ],
  fever: [
    'fever',
    'bukhar',
    'dengue',
    'typhoid',
    'बुखार',
    'ଡେଙ୍ଗୁ',
    'ଜ୍ୱର',
    'ଜର',
    'jara',
    'জ্বর',
    'காய்ச்சல்',
    'జ్వరం',
  ],
  diarrhea: [
    'diarrhea',
    'diarrhoea',
    'diarrheal',
    'diarrhoeal',
    'loose motion',
    'loose motions',
    'dast',
    'दस्त',
    'ଡାଇରିଆ',
    'ଝାଡ଼ା',
    'jhadapada',
  ],
  constipation: ['constipation', 'constipated', 'kabz', 'kabj', 'कब्ज', 'କୋଷ୍ଠକାଠିନ୍ୟ'],
  menstruation: [
    'menstruation',
    'menstrual',
    'periods',
    'mahavari',
    'spotting',
    'pcos',
    'माहवारी',
    'मासिक',
    'ମାସିକ',
    'ଋତୁସ୍ରାବ',
  ],
  diabetes: [
    'diabetes',
    'blood sugar',
    'blood glucose',
    'hyperglycaemia',
    'hyperglycemia',
    'मधुमेह',
    'sugar ki bimari',
    'ମଧୁମେହ',
  ],
  insulin: ['insulin resistance', 'responding to insulin', 'insulin sensitivity', 'इंसुलिन प्रतिरोध'],
  prevention: [
    'prevention',
    'prevent',
    'lower my risk',
    'lower the risk',
    'reduce the risk',
    'रोकथाम',
    'risk kam',
  ],
  education: [
    'diabetes education',
    'self management',
    'self-management',
    'learn to manage',
    'patient education',
  ],
  anxiety: ['anxiety', 'anxiety disorder', 'anxious', 'चिंता विकार', 'ghabrahat', 'ଉଦ୍ବେଗ'],
  relaxation: ['stress management', 'relaxation', 'mindfulness', 'unwind', 'relax'],
  psychological: [
    'psychological treatment',
    'talk therapy',
    'cognitive behavioural',
    'cbt',
    'problem solving',
  ],
  wasting: [
    'wasting',
    'malnutrition',
    'undernutrition',
    'nutritional oedema',
    'underweight',
    'कुपोषण',
    'ଅପପୁଷ୍ଟି',
  ],
  children: [
    'child',
    'children',
    'infants',
    'under five',
    'childhood',
    'paediatric',
    'paediatrics',
    'pediatric',
    'pediatrics',
    'bacche',
    'bachche',
    'bacha',
    'baby',
    'बच्चे',
    'ଶିଶୁ',
  ],
  cold: ['common cold', 'जुकाम', 'sardi', 'ଥଣ୍ଡା'],
  antibiotics: ['antibiotics', 'antibiotic', 'एंटीबायोटिक', 'antibiotic dawa'],
  infertility: ['infertility', 'बांझपन', 'निःसंतानता', 'ବନ୍ଧ୍ୟତ୍ୱ', 'bandhyatva'],
  definition: [
    'definition',
    'define',
    'what is',
    'what does',
    'what means',
    'परिभाषा',
    'मतलब',
    'ଅର୍ଥ',
    'କ’ଣ',
  ],
  postnatal: ['postnatal', 'postpartum', 'after childbirth', 'प्रसव के बाद', 'ପ୍ରସବ ପରେ'],
  duration: ['duration', 'how long', 'how many weeks', 'six weeks', 'कितने सप्ताह', 'କେତେ ସପ୍ତାହ'],
  complementaryFeeding: ['complementary feeding', 'पूरक आहार', 'ପୂରକ ଖାଦ୍ୟ'],
};
const stop = new Set(
  'what when where could would should will about have does from with this that they them which help there their some many does into can for the are and how why was were mean tell explain please fictional scene according public who is of'.split(
    ' ',
  ),
);
const tokenize = (text) => [
  ...new Set(
    (
      text
        .toLowerCase()
        .normalize('NFC')
        .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
    ).filter((value) => value.length > 1 && !stop.has(value)),
  ),
];
// Broad symptom or medicine words cannot establish a specialist document's scope.
const specialistScopes = [
  [
    /sexually transmitted|reproductive tract infections|\brti[ /-]+sti\b|\bstis?\b/i,
    /\b(?:sexually transmitted|sexual exposure|stis?|rti|syphilis|gonorrh[oe]+a|chlamydia|genital sores?)\b/i,
  ],
  [
    /wasting|nutritional oedema|acute malnutrition|infants and children under 5|young child feeding/i,
    /\b(?:infant|baby|newborn|toddler|child|children|under 5|malnutrition|wasting|underweight|stunting|bacch[aeo]|shishu)\b/i,
  ],
  [
    /paediatr|pediatr/i,
    /\b(?:child|children|infant|baby|newborn|toddler|paediatric|pediatric|bacche|bachche)\b|बच्च|ଶିଶୁ/i,
  ],
  [
    /vaginal|cervical mucus/i,
    /\b(?:vaginal|vagina|vulva|cervical|cervix|discharge|ovulation|menstrual|period|spotting)\b|स्राव|ମାସିକ/i,
  ],
  [
    /psychiatr|anxiety disorder|depression|mental health/i,
    /\b(?:anxiety|panic attack|depression|depressed|mental health|stress|phobia|ocd|ptsd|insomnia)\b/i,
  ],
  [/tuberculos|tubercular/i, /\b(?:tuberculosis|tubercular|tb)\b|टीबी|क्षय|ଯକ୍ଷ୍ମା/i],
  [
    /infant and young child feeding|newborn|neonatal/i,
    /\b(?:child|children|infant|baby|newborn|neonatal|bacche|bachche)\b|बच्च|ଶିଶୁ/i,
  ],
  [/postpartum|postnatal/i, /\b(?:postpartum|postnatal|childbirth|delivery)\b|प्रसव|ପ୍ରସବ/i],
  [/abortion|termination of pregnancy/i, /\b(?:abortion|miscarriage|termination of pregnancy)\b/i],
  [
    /cancer|oncolog|tumou?r|chemotherap|Consensus Document for Management/i,
    /\b(?:cancer|oncology|tumou?r|chemotherapy|malignan\w*|myelodysplastic|mds)\b/i,
  ],
  [/stem.cell/i, /\bstem.cell\w*\b/i],
  [/biorepositor|biobank/i, /\b(?:biorepositor\w*|biobank\w*)\b/i],
  // Guidance for hospital staff and programme managers is never about one person's symptoms.
  [
    /hospital infection control|antimicrobial stewardship|carbapenem|candida auris/i,
    /\b(?:infection control|hospital.acquired|stewardship|resistan\w*|candida auris)\b/i,
  ],
  [/gestational|maternal|maternity/i, /\b(?:pregnan\w*|gestational|antenatal|garbh\w*)\b|गर्भ|ଗର୍ଭ/i],
  [/haemorrhage.*postpartum|postpartum haemorrhage/i, /\b(?:postpartum|childbirth|delivery)\b/i],
  [/\bhiv\b/i, /\b(?:hiv|aids|needle.?stick)\b/i],
  [/contracepti/i, /\b(?:contracept\w*|birth control|pill|iud|copper t|condom)\b/i],
  [/retinoblastoma|neonatolog/i, /\b(?:retinoblastoma|newborn|neonat\w*|baby|infant)\b/i],
  [
    /interventional radiology|investigations treatment/i,
    /\b(?:embolisation|embolization|ablation|stent|biopsy|radiolog\w*)\b/i,
  ],
  [
    /orthopaedics/i,
    /\b(?:bones?|joints?|knees?|back|neck|shoulder|hip|ankle|wrist|elbow|fractures?|sprain|arthritis|spine|legs?|arms?|kamar|ghutn\w*|haddi|jod\w*)\b|घुटन|कमर|हड्डी|ଅଣ୍ଟା|ଆଣ୍ଠୁ/i,
  ],
  [
    /anemia mukt|haemolytic/i,
    /\b(?:an[a]?emia|iron|h[a]?emoglobin|hb|tired\w*|fatigue|weak\w*|dizz\w*|pale|thak\w*|kamz?j?ori|chakkar|khoon)\b|खून|थकान|कमजोरी|चक्कर|ରକ୍ତହୀନତା|ଦୁର୍ବଳ|ଥକ୍କା/i,
  ],
  [/urinary tract|\buti\b/i, /\b(?:urinary|urination|uti|bladder|kidney|dysuria)\b/i],
];
const genericTerms = new Set(
  'hai hain ho ko mein me ka ki ke aur rha raha rhi rahi bohot bahut aa rahe so much during feeling want my am to of in on at an by be as it not or than then just also more less any way avoid prevent manage normal mild routine symptom symptoms signs common give get getting need use two three four five six seven one day days week weeks month months year years hour hours since yesterday today morning evening night daily time times ago after before when while lot lots little very really sometimes always often usually mostly again still now yes no none only first last new old started start come comes coming go goes going patch round lie down eat eating food drink drinking water tea take taking taken home work people person patient patients toilet toilets bathroom bathrooms washroom all keep keeps call whom possible likely cause causes problem din dino mahine hafte se bhi bahut kal aaj subah raat khane baad pehle using care treatment guideline guidelines information explain about help does can could would should'.split(
    ' ',
  ),
);
function conceptsOf(text) {
  const canonical =
    ' ' +
    text
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ') +
    ' ';
  return new Set(
    Object.entries(concepts)
      .filter(([, aliases]) =>
        aliases.some((alias) => canonical.includes(' ' + alias.replace(/-/g, ' ') + ' ')),
      )
      .map(([concept]) => concept),
  );
}

// Feeling weak or dizzy comes with almost every illness. It points to low blood only when
// nothing more specific is described.
const companionTerms = new Set(['weakness', 'dizziness', 'fatigue', 'tiredness']);
const namesLowBlood =
  /\b(?:an[a]?emi[ac]|iron|h[a]?emoglobin|hb|pale|pallor|always tired|khoon ki kami)\b|खून की कमी|ରକ୍ତହୀନତା/iu;
const notMainProblem = new Set([
  'anemia',
  'definition',
  'duration',
  'children',
  'prevention',
  'education',
  'antibiotics',
  'relaxation',
  // Heavy periods are themselves a common cause of low blood.
  'menstruation',
]);
/** The main problem in a question, without low blood when weakness only comes along with it. */
function mainConceptsOf(text) {
  const matched = conceptsOf(text);
  if (
    matched.has('anemia') &&
    !matched.has('menstruation') &&
    !namesLowBlood.test(text) &&
    [...matched].some((concept) => !notMainProblem.has(concept))
  )
    matched.delete('anemia');
  return matched;
}

// These aliases help retrieve evidence, not establish formulation or interchangeability.
const queryAliases = [
  [/(?:dolo|crocin|calpol)/, 'paracetamol'],
  [/pan[- ]d/, 'pantoprazole domperidone'],
  [/(?:pan[- ]40|pantocid)(?![- ]d\b)/, 'pantoprazole'],
  [/combiflam/, 'ibuprofen paracetamol'],
  [/augmentin/, 'amoxicillin clavulanic acid'],
  [/(?:azithral|azee)/, 'azithromycin'],
  [/glycomet/, 'metformin'],
  [/telma/, 'telmisartan'],
  [/amlong/, 'amlodipine'],
  [/thyronorm/, 'levothyroxine'],
  [/hba1c/, 'glycated hemoglobin diabetes blood sugar'],
  [/cbc/, 'complete blood count anemia'],
];
export function expandClinicalQuery(question) {
  const normalized = question.normalize('NFKC').replace(/[‐‑‒–—]/gu, '-');
  const romanized = romanizedCuesOf(normalized);
  const everyday = everydaySymptoms(normalized).cues;
  const described = [normalized, ...romanized, ...everyday].join(' ');
  const matched = mainConceptsOf(described);
  if (everydaySymptoms(normalized).constipation) matched.delete('diarrhea');
  const weaknessOnlyCompanion = conceptsOf(described).has('anemia') && !matched.has('anemia');
  const additions = new Set(
    [...everyday, ...romanized, ...matched].filter(
      (term) => !weaknessOnlyCompanion || !companionTerms.has(term),
    ),
  );
  if (matched.has('throat')) additions.add('sore throat throat irritation');
  for (const [alias, salts] of queryAliases) {
    if (
      new RegExp(
        '(?<![\\p{L}\\p{N}\\p{M}])(?:' + alias.source + ')(?![\\p{L}\\p{N}\\p{M}])',
        'iu',
      ).test(normalized)
    )
      additions.add(salts);
  }
  return additions.size ? question + ' ' + [...additions].join(' ') : question;
}
export function clinicalQueryCues(question) {
  const clean =
    ' ' +
    question
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ') +
    ' ';
  const extra = [
    'nausea',
    'vomiting',
    'ulti',
    'उल्टी',
    'ବାନ୍ତି',
    'rash',
    'itching',
    'pain',
    'दर्द',
    'betha',
    'ବେଥା',
    'chest pain',
    'burning',
    'jalan',
    'जलन',
    'abdominal pain',
    'diabetes',
  ];
  const aliases = [
    ...Object.entries(concepts)
      .filter(
        ([name]) =>
          !['definition', 'duration', 'education', 'children', 'prevention'].includes(name),
      )
      .flatMap(([, terms]) => terms),
    ...extra,
  ];
  const everyday = everydaySymptoms(question);
  const cues = [
    ...new Set([
      ...everyday.cues,
      ...aliases.filter((term) => clean.includes(' ' + term + ' ')),
      ...romanizedCuesOf(question),
    ]),
  ];
  // Send the main problem only: "weakness" beside loose motions would steer the search away.
  const described = [question, ...cues].join(' ');
  const companion = conceptsOf(described).has('anemia') && !mainConceptsOf(described).has('anemia');
  return cues
    .filter((cue) => !companion || !(concepts.anemia.includes(cue) || companionTerms.has(cue)))
    .slice(0, 16);
}
const intent = (module, text) =>
  module === 'tann' ||
  /\b(?:symptoms?|disorder|condition|clinician|professional|evidence|guideline|what is|what are|describe|recommendation|self.care|definition|psychological treatment)\b|लक्षण|विकार|ଲକ୍ଷଣ/iu.test(
    text,
  );

// Named conditions and ambiguous symptom terms need focused clinical evidence.
function supportsCoreTopic(question, evidence) {
  const focusedTopics = [
    [
      /\bsinus(?:itis|es)?\b|\beyebrow\b.{0,20}\bheadache\b|\bheadache\b.{0,20}\beyebrow\b/iu,
      /\b(?:rhinosinusitis|sinusitis|paranasal sinus|sinus pressure|sinus infection)\b/iu,
    ],
    [/\bdengue\b|डेंगू|ଡେଙ୍ଗୁ/iu, /\bdengue\b|डेंगू|ଡେଙ୍ଗୁ/iu],
    [
      /\binsulin (?:resistance|sensitivity)\b/iu,
      /\b(?:insulin resistance|insulin sensitivity|insulin.resistant|respond.{0,30}insulin)\b/iu,
    ],
  ];
  const workflowHeading = evidence.match(
    /standard treatment workf(?:l|\uFB02)ow[\s\S]{0,220}?(?=\bICD[ -])/iu,
  )?.[0];
  const focus = workflowHeading ?? evidence.slice(0, 650);
  return focusedTopics.every(([query, passage]) => !query.test(question) || passage.test(focus));
}

/** What a passage is mainly about: the condition named on a workflow page, or its headings. */
export function passageTopic(title, section, text) {
  const workflow = String(text).match(
    /standard treatment w\s?orkf?(?:l|\uFB02)?\s?o\s?w\s*\(STW\)([\s\S]{0,160}?)(?=\bICD)/iu,
  )?.[1];
  return workflow?.trim() || [title, section].filter(Boolean).join(' ');
}

export {
  supportsCoreTopic,
  conceptsOf,
  mainConceptsOf,
  tokenize,
  specialistScopes,
  genericTerms,
  intent,
};
