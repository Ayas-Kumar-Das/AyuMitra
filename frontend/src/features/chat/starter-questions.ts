// The two example questions on an empty chat: a general one, and one about something the person
// asked this assistant before. Everything is chosen in the browser, from ready-made questions.

import type { Module } from '../../services/api';

interface SavedChat {
  messages: { role: string; text: string }[];
}
interface Topic {
  /** Words for it in English, Hinglish, Hindi and Odia. */
  words: RegExp;
  questions: string[];
}

export const generalQuestions: Record<Module, string[]> = {
  tann: [
    'Why do I feel tired and dizzy lately?',
    'What warning signs matter in high fever?',
    'How much water should I drink in a day?',
    'What does a CBC blood test show?',
    'How can I sleep better at night?',
    'Which foods help with low iron?',
    'When does a headache need a doctor?',
    'How do I know if I am dehydrated?',
    'What is a healthy blood pressure?',
    'Why do I get acidity after eating?',
    'What should I keep in a first aid box?',
    'How can I avoid getting a cold?',
    'What does vitamin D do for the body?',
    'How much walking is good each day?',
  ],
  mann: [
    'Yaar aaj dimaag bohot heavy lag raha hai',
    'I need to vent about something',
    'I had a long day and want to talk',
    'Aaj kuch achha hua, sunoge?',
    'I keep overthinking small things',
    'Mera kisi kaam mein mann nahi lag raha',
    'Help me calm down for a minute',
    'I feel a bit lonely today',
    'Bas aise hi baat karni hai',
    'I want to feel more confident',
    'How do I say no without feeling bad?',
    'Something small is bothering me',
  ],
};

/**
 * Neutral wording on purpose: the earlier chat may have been about a parent or child, and someone
 * else may see the screen. Private subjects are never suggested.
 */
export const topics: Record<Module, Topic[]> = {
  tann: [
    {
      words: /\bfever|\bbukh?aa?r\b|\bjwara?\b|बुख़?ार|ଜ୍ୱର|ଜ୍ଵର/iu,
      questions: [
        'What should I eat and drink during a fever?',
        'When does a fever need a doctor?',
        'How do I check a fever correctly?',
      ],
    },
    {
      words:
        /\bhead ?aches?\b|\bmigraines?\b|\bsar ?dard\b|\bsir ?dard\b|\bs[ai]r (?:me|mein) dard|\bmunda ?bindha|सिर ?दर्द|सिर में दर्द|ମୁଣ୍ଡ ?ବିନ୍ଧା/iu,
      questions: [
        'What commonly triggers headaches?',
        'How can I prevent headaches?',
        'Which headaches need a doctor?',
      ],
    },
    {
      words:
        /\bcough|\bsore throat|\brunny nose|\bblocked nose|\b(?:have|has|had|got|caught) (?:a |the )?(?:bad |mild )?cold\b(?! (?:drink|water|coffee))|\bkhaa?nsi\b|\bzukaa?m\b|\bsardi\b|\bkasha\b|खांसी|खाँसी|ज़?ुकाम|सर्दी|କାଶ|ଥଣ୍ଡା/iu,
      questions: [
        'How long does a cough usually last?',
        'What helps a sore throat at home?',
        'When should a cough be checked?',
      ],
    },
    {
      words:
        /\bacidity|\bheart ?burn|\bgastric|\bindigestion|\bbloat|\bacid reflux|\bseene? (?:me|mein) jalan|\bpet (?:me|mein) jalan|एसिडिटी|सीने में जलन|ଏସିଡିଟି/iu,
      questions: [
        'Which foods can make acidity worse?',
        'What habits help reduce acidity?',
        'When does acidity need a check-up?',
      ],
    },
    {
      words:
        /\bstomach|\bloose motions?|\bdiarrh|\bvomit|\bpet dard|\bpet (?:me|mein) dard|\bdast\b|\bulti\b|\bpeta ?(?:bindha|kata)|पेट ?दर्द|पेट में दर्द|दस्त|उल्टी|ପେଟ/iu,
      questions: [
        'What is gentle food for an upset stomach?',
        'How do I make ORS correctly?',
        'When does stomach pain need a doctor?',
      ],
    },
    {
      words:
        /\bdiabet|\bblood sugar|\bsugar (?:level|patient|test|is high|high)|\bhba1c|\bmadhumeh|\bsugar ki (?:bimari|dawa)|डायबिटीज|मधुमेह|शुगर|ମଧୁମେହ|ଡାଇବେଟିସ/iu,
      questions: [
        'Which foods help keep sugar steady?',
        'What does an HbA1c test tell me?',
        'How does walking help with sugar?',
      ],
    },
    {
      words:
        /\bblood pressure|\bhypertension|\b(?:high|low) bp\b|\bbp (?:is|was|high|low|ki|ka)\b|बीपी|ब्लड प्रेशर|रक्तचाप|ରକ୍ତଚାପ/iu,
      questions: [
        'How do I measure blood pressure at home?',
        'Which foods help with blood pressure?',
        'How often should blood pressure be checked?',
      ],
    },
    {
      words: /\bsleep|\binsomnia|\bneend\b|\bnida\b|\bnidra\b|नींद|ନିଦ/iu,
      questions: [
        'What habits help me sleep better?',
        'How many hours of sleep do adults need?',
        'Does screen time affect sleep?',
      ],
    },
    {
      words:
        /\bback ?(?:pain|ache)|\bkamar (?:me|mein )?dard|\bneck (?:pain|is stiff|feels stiff)|\bstiff neck|\bjoint pain|\bknee pain|\bghutn\w* (?:me|mein) dard|\banta ?bindha|कमर ?दर्द|कमर में दर्द|घुटन\S* में दर्द|ଅଣ୍ଟା ?ବିନ୍ଧା|ଆଣ୍ଠୁ/iu,
      questions: [
        'Which gentle stretches help body pain?',
        'How should I sit to protect my back?',
        'When does joint or back pain need a doctor?',
      ],
    },
    {
      words:
        /\brash|\bitch|\bacne|\bpimples?\b|\beczema|\bkhujli|\bdaane\b|\bkundia|खुजली|दाने|मुंहासे|କୁଣ୍ଡିଆ/iu,
      questions: [
        'What helps itchy skin at home?',
        'How do I look after sensitive skin?',
        'When should a rash be checked?',
      ],
    },
    {
      words:
        /\banaemi|\banemi|\bhaemoglobin|\bhemoglobin|\blow iron|\bkhoon ki kami|खून की कमी|ରକ୍ତହୀନତା/iu,
      questions: [
        'Which Indian foods are rich in iron?',
        'What does haemoglobin do in the body?',
        'What helps the body absorb iron?',
      ],
    },
    {
      words: /\bthyroid|\btsh\b|थायरॉ?इड|थायराइड|ଥାଇରଏଡ/iu,
      questions: [
        'What does a TSH test show?',
        'What are common signs of a thyroid problem?',
        'How often are thyroid levels checked?',
      ],
    },
    {
      words: /\bcholesterol|\blipid|\btriglycerid|कोलेस्ट्रॉल|କୋଲେଷ୍ଟ୍ରଲ/iu,
      questions: [
        'Which foods help lower cholesterol?',
        'What does a lipid profile show?',
        'What is good and bad cholesterol?',
      ],
    },
    {
      words:
        /\bdizz|\bweakness\b|\btired|\bfatigue|\bchakk?ar\b|\bkamzori|\bthakaa?n|चक्कर|कमज़?ोरी|थकान|ଦୁର୍ବଳ/iu,
      questions: [
        'What can cause low energy?',
        'Which tests help explain tiredness?',
        'What foods help with low energy?',
      ],
    },
  ],
  mann: [
    {
      words:
        /\bexams?\b|\bstud(?:y|ies|ying)\b|\bpadhai|\bpariksha|\bmy (?:marks|results?)\b|परीक्षा|पढ़ाई|ପରୀକ୍ଷା|ପାଠପଢ଼ା/iu,
      questions: [
        'How do I stay calm before an exam?',
        'Padhai ka pressure kaise handle karun?',
        'I want to focus better on my studies',
      ],
    },
    {
      words:
        /\bmy (?:boss|job|manager)|\boffice\b|\bcolleague|\bworkload|\bat work\b|\bnaukri|नौकरी|ऑफिस|ଚାକିରି|ଅଫିସ/iu,
      questions: [
        'How do I switch off after work?',
        'Work ka stress ghar tak aa jata hai',
        'I want to talk about my work day',
      ],
    },
    {
      words: /\bsleep|\binsomnia|\bneend\b|\bnida\b|\bnidra\b|नींद|ନିଦ/iu,
      questions: [
        'Help me relax before bed',
        'Raat ko dimaag shaant kaise karun?',
        'My mind gets busy at night',
      ],
    },
    {
      words: /\bfight|\bfought|\bargu(?:ed|ment)|\bjhagda|\bladai\b|झगड़ा|लड़ाई|ଝଗଡ଼ା/iu,
      questions: [
        'How do I start a hard conversation?',
        'Gusse mein shaant kaise rahun?',
        'How do I say sorry in the right way?',
      ],
    },
    {
      words: /\blonely|\balone\b|\bakela|\bakeli\b|\bekla\b|अकेला|अकेली|ଏକା/iu,
      questions: [
        'How do I make new friends?',
        'Akelapan kam karne ke liye kya karun?',
        'I just want some company right now',
      ],
    },
    {
      words:
        /\bstress|\banxi|\bnervous|\btension\b|\boverthink|\bpressure\b|\bghabra|\bchinta\b|तनाव|चिंता|घबरा|ଚିନ୍ତା|ଟେନସନ/iu,
      questions: [
        'Can we try a slow breathing exercise?',
        'Tension kam karne ka koi aasaan tareeka?',
        'How do I stop overthinking?',
      ],
    },
    {
      words:
        /\bsad\b|\bcry|\bcried|\bfeel(?:ing)? low\b|\budaas|\brona\b|\bdukh|उदास|दुख|ମନ ଦୁଃଖ|ଦୁଃଖ/iu,
      questions: [
        'What small thing can lift my mood?',
        'Mann halka karne ke liye kya karun?',
        'I want to talk about how I feel',
      ],
    },
  ],
};

/** A chat touching any of these is skipped whole, so nothing from it reaches the opening screen. */
const privateChat =
  /\bperiods?\b(?! of)|\bmenstru|\bpregnan|\bmiscarr|\babortion|\bcontracepti|\bcondom|\bsex|\bvagin|\bpenis|\bbreasts?\b|\berecti|\bdischarge\b|\bhiv\b|\baids\b|\bstds?\b|\bstis?\b|\bmaa?hvaa?ri|\bmasik\b|\bgarbh|\bsuicid|\bkill (?:my|him|her)self|\bself.?harm|\bhurt(?:ing)? myself|\bend my life|\b(?:want|wish) to die|\bmarna chaht|\bmar jaa?na|\bkhudkushi|\batmahatya|\babus|\bhits? me\b|\bbeats? me\b|\braped?\b|\bdied\b|\bdeath|\bpassed away|\bcancer|माहवारी|मासिक|पीरियड|गर्भ|आत्महत्या|मरना|ଋତୁସ୍ରାବ|ମାସିକ|ଗର୍ଭ|ଆତ୍ମହତ୍ୟା|ମରିବା/iu;

/** The newest earlier chat with a subject we have questions for, or nothing. */
export function earlierTopic(module: Module, newestFirst: SavedChat[]) {
  for (const chat of newestFirst) {
    const said = chat.messages.filter(({ role }) => role === 'user').map(({ text }) => text);
    const all = said.join('\n');
    if (!all || privateChat.test(all)) continue;
    // The last thing they talked about, when one chat covers several subjects.
    for (const text of said.reverse()) {
      const found = topics[module].findIndex(({ words }) => words.test(text));
      if (found >= 0) return found;
    }
  }
  return -1;
}

const pick = (from: string[], not: string[]) => {
  const fresh = from.filter((question) => !not.includes(question));
  return fresh[Math.floor(Math.random() * fresh.length)];
};

/** Two questions, never the ones in `last`. The second follows an earlier chat when there is one. */
export function starterQuestions(module: Module, topic: number, last: string[] = []) {
  const first = pick(generalQuestions[module], last);
  const from = topics[module][topic]?.questions ?? generalQuestions[module];
  return [first, pick(from, [...last, first])];
}
