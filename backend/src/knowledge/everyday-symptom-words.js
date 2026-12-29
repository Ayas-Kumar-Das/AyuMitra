// Understands everyday and broken phrases for common health problems, such as "bathroom small
// one it is fire" or "latrine nahi aa rahi", in English, Hindi and Odia (own script or English
// letters). It turns them into the medical words used by the guidelines AyuTann searches, and
// notices when "toilet" could mean either pee or stool.

const words = (latin, native) =>
  new RegExp('(?<![a-z])(?:' + latin + ')(?![a-z])' + (native ? '|(?:' + native + ')' : ''), 'giu');

const pee = words(
  'pee|pees|peed|peeing|piss|pissing|wee[ -]?wee|urine|urinat\\w*|urinary|susu|p(?:e|i)sh?aa?b|pes[ao]b|pariss?h?w?ra|parisra|mutra|small (?:one )?(?:bathroom|toilet)|(?:bathroom|toilet|washroom) small(?: one)?|(?:do|doing|did|go|going) (?:the )?number one|passing water',
  'पेशाब|मूत्र|ପରିସ୍ରା|ମୂତ୍ର',
);
const stool = words(
  'poo|poop|poops|pooping|poopy|potty|stools?|motions?|latrine|la[tr]rin|tatti|paikhana|pakhana|jh?ada|jhaada|(?:do|doing|did|go|going) (?:the )?number two|big (?:one )?(?:bathroom|toilet)|(?:bathroom|toilet|washroom) big(?: one)?|bowels?|pet saaf',
  'पॉटी|लैट्रिन|लेट्रिन|मल त्याग|शौच|पेट साफ|ଝାଡ଼ା|ଝାଡା|ପାଇଖାନା',
);
const toilet = words(
  'toilets?|toilat|toylet|bathrooms?|bath room|washrooms?|restroom|the loo',
  'टॉयलेट|टायलेट|बाथरूम|वॉशरूम|ଟଏଲେଟ|ଟଏଲେଟ୍|ବାଥରୁମ|ବାଥରୁମ୍',
);
const often = words(
  'going going|go go|coming coming|come come|jata jata|jati jati|all night|whole night|raat bhar|too much|too many|so much|so many|very much|many many|many times?|a lot|lots|again (?:and )?again|often|frequent\\w*|constantly|every (?:hour|half|few|\\d+)|all the time|keep|keeps|kept|non ?stop|zyada|jyada|jada|bah?ut baar|baa?r[ -]?baa?r|barbar|baa?rambaa?r|bahut thara|bahuta thara|ghana ghana',
  'बार[ -]?बार|बारबार|ज्यादा|ज़्यादा|ବାରମ୍ବାର|ବହୁତ ଥର|ଅଧିକ ଥର',
);
const burning = words(
  'burn|burns|burning|burnt|sting|stings|stinging|fire|pain|pains|paining|painful|hurts?|hurting|jalan|jalta|jalti|jal rah[aie]|dard|poduchi|podujachi|jaluchi|jalapoda|jala|kasta|bindhuchi',
  'जलन|दर्द|ଜଳା|ଜଳୁଛି|ପୋଡ଼ୁଛି|ପୋଡୁଛି|ଯନ୍ତ୍ରଣା',
);
const loose = words(
  'loose|lose motions?|watery|(?:like|only|full) water|water like|runny|liquid|patl[aie]|paani jais[aie]|pani jais[aie]|pani bhali|pani pari|paniya|upset',
  'पतला|पतली|पानी जैस[ाीे]|ପାଣି ଭଳି|ପାଣିଆ|ପତଳା',
);
const blocked = words(
  "not (?:coming|come|passing|going|happening)|no(?:t)? (?:able|passed)|never coming|nothing comes(?: out)?|can ?not|can['’]?t|cant|couldn['’]?t|unable|haven['’]?t|havent|hasn['’]?t|stuck|hard|tight|(?:nahi|nahin|nai|nhi) (?:aa|ho|hua|hui|aati|aata|utar|nikal)\\w*|saaf nah?i|heuni|hauni|heu nahi|hela nahi|asuni",
  'नहीं (?:आ|हो|हु)\\p{M}*|नहीं उतर|ହେଉନି|ହେଉନାହିଁ|ହେଉ ନାହିଁ|ଆସୁନି',
);
const loosePhrase = words(
  'diarrh\\w*|(?:had|have|has|having|got) the runs|loose ?motions?|dast|jhada ?pada|(?:runs|running) to the (?:bathroom|toilet)',
  'दस्त|ଡାଇରିଆ|ତରଳ ଝାଡ଼ା',
);
const constipated = words('constipat\\w*|bunged up|kab[zj]|qabz|koshtha\\w*', 'कब्ज|क़ब्ज़|କୋଷ୍ଠକାଠିନ୍ୟ');
const thirst = words(
  '(?:bottle bottle|glass glass|drink drink|drinking drinking) (?:of )?(?:water|paani|pani)|(?:water|paani|pani) (?:drink drink|drinking drinking|bottle bottle)|thirst|thirsty|(?:drink|drinks|drinking) (?:so |very |too )?(?:much|many|very|too|lots?|a lot)(?: of)?(?: the)?(?: water)?|water (?:so |very |too )much|pyaa?s|soo?sa|sho+sa|shosha|(?:bahut|zyada|jyada) (?:paani|pani) (?:pee|pi)\\w*|(?:paani|pani) (?:bahut|zyada|jyada) (?:pee|pi)\\w*',
  'प्यास|ଶୋଷ|ପିଆସ',
);
const drinkingAdvice =
  /\b(?:should|must|can|is it (?:ok|good|safe)|benefits?|how much)\b[^.?!]*\bdrink/iu;
const tired = words(
  'tired|tiredness|exhaust\\w*|wiped out|weak|weakness|no (?:power|energy|strength)|worn out|fatigue\\w*|thaka?a?n|thakawat|thaka hua|thakka|kamz?j?ori|durba?la?',
  'थकान|थका|कमज़ोरी|कमजोरी|ଥକ୍କା|ଦୁର୍ବଳ',
);
const pale = words(
  'pale|(?:face|skin|lips?|nails?|eyes) (?:(?:is|are|look|looks|become|becomes|became|going|getting|turned) )*(?:so |very )?(?:white|colou?rless)|white (?:face|lips)|chehra (?:\\w+ )?(?:safed|peela|pila|feeka)|(?:muhan|muha|muhn) (?:\\w+ )?(?:dhala|sethua|seta|halua)|(?:peela|pila) chehra',
  'चेहरा (?:\\S+ )?(?:पीला|सफेद|सफ़ेद|फीका)|ମୁହଁ (?:\\S+ )?(?:ଧଳା|ଶେଥା|ସେଥା)',
);

// One clear phrase is enough for these.
const direct = [
  [words('cough|coughs|coughing|khaa?nsi|khasi|kaa?sha?', 'खांसी|खाँसी|କାଶ'), 'cough'],
  [
    words(
      'body (?:is |very |so )*(?:hot|heating)|hot body|temperature (?:is )?high|high temperature|badan garam|deha (?:tati|garam)|dehare tati',
      'बदन गरम|शरीर गरम|ଦେହ ଗରମ|ଦେହ ତାତି',
    ),
    'fever',
  ],
  [
    words('throwing up|threw up|puk(?:e|es|ed|ing)|vomm?itt?ing|ulti|ultiyan|banti', 'उल्टी|ବାନ୍ତି'),
    'vomiting',
  ],
  [
    words(
      'head (?:is |very |so |too )*(?:paining|pounding|splitting|hurting|hurts)|pain in (?:my )?head|sar phat\\w*',
    ),
    'headache',
  ],
  [
    words(
      '(?:tummy|stomach|belly) (?:is |very |so |too )*(?:paining|hurts|hurting|ache|aching|cramps?)|pet (?:me|mein) (?:bahut )?dard|peta (?:kata|kamuda|bindhu)\\w*',
      'पेट (?:में )?दर्द|ପେଟ ବିନ୍ଧ',
    ),
    'abdominal pain',
  ],
  [
    words(
      'sugar (?:man|woman|patient|problem|disease|wala|wale|high|is high|badh\\w*)|(?:has|have|having|got) (?:high )?sugar|(?:unko|mujhe|papa ko|mummy ko|mote) sugar',
    ),
    'diabetes',
  ],
];

const foot = words('foot|feet|leg|legs|toe|toes|heel|pair|pairon|goda', 'पैर|ଗୋଡ଼');
const wound = words(
  'wounds?|cuts?|sores?|ulcers?|gha+v|gha|zakhm|jakhm|black',
  'घाव|ज़ख्म|जख्म|ଘା|କ୍ଷତ',
);

// The guidelines file ringworm under its medical name, "dermatophytoses".
const ringworm = words(
  'ring ?worms?|tinea|daad khaj|daad khujli|fungal (?:skin )?infection',
  'ଯାଦୁ',
);
const daad = words('daad|jadu', 'दाद');
const itchy = words(
  'itch|itches|itchy|itching|khujli|khujlee|khaj|kundei|kundia',
  'खुजली|खाज|କୁଣ୍ଡେଇ|କୁଣ୍ଡିଆ',
);
const roundShape = words('round|ring|rings|circle|circles|circular|coin|gol|gola', 'गोल|ଗୋଲ');
const skinMark = words(
  'patch|patches|spots?|marks?|rash|rashes|skin|circles?|rings?|daag|dhabba|chakatta|chakatte|dag|daga|chamda|charma',
  'दाग|धब्ब|चकत्त|त्वचा|ଦାଗ|ଚର୍ମ',
);

// Acidity, or burning in the chest or stomach, and sour burps. Plain chest pain is never included.
const acidity = words(
  'acidity|acid reflux|heart ?burn|gerd|gord|sour (?:burps?|burping|belch\\w*|taste|water)|(?:khatt[aie]|khata) (?:dakaa?r\\w*|paani|pani|pan[iy]a?)|ambila? (?:hakuti|dhakara|pani)|ombol',
  'एसिडिटी|खट्टी डकार|खट्टा पानी|ଏସିଡିଟି|ଅମ୍ଳ|ଖଟା ହାକୁଟି',
);
const chestOrStomach = words(
  'chest|stomach|tummy|belly|seen[ae]|chh?ati|chaa?ti(?:re)?|pet|peta|buk',
  'सीन[ाे]|छाती|पेट|ଛାତି|ପେଟ',
);
const burningOnly = words(
  'burn|burns|burning|fire|jalan|jal rah[aie]|poduchi|podujachi|jaluchi|jalapoda',
  'जलन|जल रह|ଜଳା|ଜଳୁଛି|ପୋଡ଼ୁଛି|ପୋଡୁଛି',
);
// Possible heart trouble must not be looked up as acidity.
const heartWarning =
  /sweat|pasin[ae]|paseen|jhaa?la|\b(?:left )?arm\b|\bjaw\b|breath|sa+ns|पसीन|सांस|साँस|ଝାଳ|ନିଶ୍ୱାସ/iu;

const found = (pattern, text) => [...text.matchAll(pattern)].map((match) => match.index);
/** Whether both patterns occur within a short distance, so unrelated remarks do not combine. */
function near(first, second, text, distance = 70) {
  const others = found(second, text);
  return found(first, text).some((at) => others.some((other) => Math.abs(at - other) <= distance));
}
const has = (pattern, text) => found(pattern, text).length > 0;
const clean = (text) =>
  String(text ?? '')
    .normalize('NFC')
    .replace(/\s+/gu, ' ');

/**
 * Medical search words for the everyday phrases in `text`, most important problem first.
 * `constipation` says stool words here mean "not coming", so they are not loose motions.
 */
export function everydaySymptoms(text) {
  const said = clean(text);
  const cues = [];
  const add = (...terms) => cues.push(...terms);
  const peeing = has(pee, said);
  const stools = has(stool, said);
  const bathroom = stools || (has(toilet, said) && !peeing);
  const stoolOrToilet = (other, distance) =>
    near(stool, other, said, distance) || (!peeing && near(toilet, other, said, distance));

  const isLoose = has(loosePhrase, said) || (bathroom && stoolOrToilet(loose, 40));
  const constipation =
    has(constipated, said) ||
    (!isLoose &&
      (near(stool, blocked, said, 40) ||
        // "Toilet not coming" alone could still mean urine; a hard or tight belly settles it.
        (!peeing && near(toilet, blocked, said, 30) && /\b(?:hard|tight|gas)\b/iu.test(said))));
  if (isLoose || (stools && !constipation && near(stool, often, said, 50)))
    add('diarrhoea', 'diarrhea');
  if (constipation) add('constipation');

  const frequentPee = peeing && near(pee, often, said);
  const thirsty = has(thirst, said) && !drinkingAdvice.test(said);
  if (peeing) add('urination');
  if (peeing && near(pee, burning, said, 60)) add('dysuria', 'urinary');
  if (frequentPee) add('polyuria');
  if (thirsty) add('thirst', 'polydipsia');
  if (frequentPee && thirsty) add('diabetes');
  if (has(pale, said) && has(tired, said)) add('anaemia', 'anemia', 'pallor');
  if (
    has(ringworm, said) ||
    near(daad, itchy, said) ||
    near(daad, skinMark, said, 40) ||
    (near(roundShape, itchy, said) && near(roundShape, skinMark, said, 40))
  )
    add('ringworm', 'tinea', 'dermatophytoses', 'fungal');
  if (
    !heartWarning.test(said) &&
    (has(acidity, said) || (!peeing && near(chestOrStomach, burningOnly, said, 30)))
  )
    add('heartburn', 'reflux');
  for (const [pattern, term] of direct) if (has(pattern, said)) add(term);
  // With high sugar, a wound on the foot is the problem to look up, not sugar in general.
  if (cues.includes('diabetes') && near(foot, wound, said, 40)) add('diabetic', 'foot', 'ulcer');
  return { cues: [...new Set(cues)], constipation };
}

/** Passing a lot of urine together with great thirst can mean high blood sugar. */
export const suggestsHighSugar = (text) => {
  const { cues } = everydaySymptoms(text);
  return cues.includes('polyuria') && cues.includes('polydipsia');
};

const bodyProblem = words(
  'problems?|trouble|issues?|difficult\\w*|pains?|paining|hurts?|burn\\w*|fire|yellow|red|dark|brown|smell\\w*|colou?r|blood|comes?|coming|stuck|blocked|unable|urgent|control|hold|strain\\w*|dikk?at|pareshani|taklee?f|takleef|asubidha|aa rah[aie]|aata|aati|ho rah[aie]|heuchi|heuni|hauni|jauchi|jaata|jata|jati|jana pad\\w*|jiba',
  'दिक्कत|परेशानी|तकलीफ|समस्या|आ रह|हो रह|जाना पड़|जाता|जाती|ଅସୁବିଧା|ସମସ୍ୟା|ହେଉଛି|ହେଉନି|ଯାଉଛି',
);
const aboutTheRoom =
  /\b(?:flush\w*|repair\w*|plumb\w*|clean\w*|cleaner|seats?|broken|leak\w*|paper|doors?|tiles?|taps?|build\w*|construct\w*|fell|fall|falling|slip\w*|faint\w*|dizz\w*|train\w*|soap|public)\b|साफ कर|मरम्मत/iu;

/**
 * True when the person describes a toilet problem but never says whether it is urine or stool.
 * Guessing here can point to the wrong illness, so it is worth one question.
 */
export function unclearToiletProblem(text, earlier = []) {
  const said = clean(text);
  if (!has(toilet, said) || aboutTheRoom.test(said)) return false;
  if (!has(bodyProblem, said) && !has(often, said) && !has(blocked, said)) return false;
  const all = clean([...earlier, text].join(' . '));
  if (has(pee, all) || has(stool, all)) return false;
  const { cues, constipation } = everydaySymptoms(all);
  return !constipation && !cues.includes('diarrhoea');
}
