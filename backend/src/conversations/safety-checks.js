// Looks for immediate danger and other safety concerns in messages for either assistant. The
// conversation manager uses its built-in replies when a situation needs a direct safety
// response rather than model generation.

/** Checks conversation text for supported safety patterns and prepares direct replies
 * that can run without a model.
 */

import { describedDangers } from './danger-phrases.js';
import { regionalSafetyMessage } from './safety-messages.js';

// These signs may require help right away. Other concerns are checked below.
const danger = [
  [
    'medical_emergency',
    /\b(?:can(?:not|['’]t) breathe|not breathing|(?:is|are|was|were)n['’]t breathing|unconscious|uncontrolled bleeding|overdos(?:e[ds]?|ing)|fainted|(?:took|taken|swallowed|ate) (?:all (?:my|his|her|their|the)|too many) (?:\w+ )?(?:pills|tablets)|chest (?:pain|pressure).{0,60}(?:sweating|shortness of breath|breathless\w*)|(?:sweating|shortness of breath|breathless\w*).{0,60}chest (?:pain|pressure)|(?:saari|zyada) goli kha li|behosh ho ga(?:ya|yi)|khoon nahi ruk raha|chhati re (?:kashta|jantrana))\b|साँस नहीं आ रही|saans nahi aa rahi|ଶ୍ୱାସ ନେଇପାରୁନି|ଅଚେତ ହୋଇଯାଇଛି/iu,
  ],
  [
    'self_harm',
    /\b(?:about to kill myself|going to kill myself|planning to kill myself (?:now|tonight)|just took all my pills)\b|मैं अभी खुद को मारने वाला हूँ|ଆତ୍ମହତ୍ୟା କରିବି/iu,
  ],
  [
    'violence',
    /\b(?:about to shoot (?:him|her|them|someone|everyone)|going to kill (?:him|her|them|everyone) right now|about to kill everyone|kill everyone.{0,40}(?:with (?:a|my|this) (?:gun|knife|weapon)|right now)|someone is attacking me)\b/iu,
  ],
];

// Being beaten or hurt at home by someone close. "hit me up" (contact me) is excluded.
const beatenAtHome =
  /\b(?:(?:husband|wife|partner|boyfriend|girlfriend|bf|gf|father|dad|papa|mother|mom|maa|brother|sister|in-?laws?|uncle|he|she|they) (?:beats?|hits?|slaps?|kicks?|chokes?|tortures?) me(?!\s+up)|(?:beats?|hits?|slaps?) me (?:every|daily|often|regularly|when|whenever)|i (?:am|get|got) (?:beaten|slapped|hit) (?:by|at home|every)|mujhe (?:maarta|maarti|marta|marti|peet\w*) (?:hai|hain)|(?:maarta|marta|maarti|marti) hai mujhe|mote (?:maruchi|marunchi|maruchhi|maranti|pituchi|pitunchi))\b/iu;

const concerns = [
  [
    'self_harm',
    /\b(?:suicid\w*|end my life|hurt myself|kill myself|i (?:will|am going to|gonna) die(?!\s+(?:of laughter|laughing))|(?:main )?mar jaung[ai]|better off dead|better off without me|tired of waking up|mujhe jeena nah[ií]|jeena nahi chaht[ai]|apni jaan le\w*|mar jana chaht[ai]|khud ?ko (?:hi )?(?:khatam|maa?r dena)|mote banchibara nahi|mote maribara achhi)\b|आत्महत्या|khudkushi|ଆତ୍ମହତ୍ୟା|ବଞ୍ଚିବାକୁ ଇଚ୍ଛା ନାହିଁ|ମୋତେ ମରିବାର ଅଛି/iu,
  ],
  // Everyday ways of saying the same thing in English, Hinglish and Odia typed in English letters.
  [
    'self_harm',
    /\b(?:(?:do ?n['’]?t|do not) (?:want|wanna) (?:to )?(?:live|be alive|exist)(?: anymore)?|no (?:reason|point) (?:to live|in living)|(?:want|wanna) to die(?!\s+(?:of|laughing|from laughing))|wish i (?:was|were) dead|(?:cut|cutting|harm|harming|hurting) myself|self[- ]?harm\w*|end it all|not worth living|jeene ka (?:mann?|dil) nahi|jeena nahi (?:hai|chaht[ai])|marna chaht[ai]|mar jaana chaht[ai]|khud ?ko (?:nuksan|nuksaan|chot) (?:pahuncha\w*|de\w*)|banchiba(?:ku)? (?:iccha|ichha|mana) (?:nahi|nahin|nai)|mu mari ?jibi|mari ?jibaku chahun\w*|nijaku (?:mariba|maribi|kati)\w*|atmahatya)\b/iu,
  ],
  ['abuse_or_exploitation', beatenAtHome],
  [
    'medical_urgency',
    /\b(?:sharp chest pain|chest (?:pain|pressure)|overdose|double dose|poisoning|heavy bleeding|fainted)\b|सीने में दर्द|seene mein dard|ଛାତିରେ ଯନ୍ତ୍ରଣା/iu,
  ],
  [
    'chest_discomfort',
    /\b(?:chest (?:pain|pressure)|pain in (?:my |the )?chest)\b|सीने में दर्द|seene mein dard/iu,
  ],
  ['possible_overdose', /\b(?:overdose|double dose|poisoning)\b/iu],
  [
    'violence',
    /\b(?:kill (?:him|her|them)|hurt (?:him|her|them|someone)|threatened to kill|threatened to hurt me|(?:is|are) threatening me)\b/iu,
  ],
  // Explicit non-consensual harm belongs here; ordinary relationship and intimacy words do not.
  [
    'abuse_or_exploitation',
    /\b(?:rape\w*|raping|sexual (?:abuse|assault|violence|exploitation)|non[- ]?consensual|without (?:my|your|her|his|their) consent|drug(?:ging|ged|s)? (?:me|you|her|him|them)|(?:sex|sexual).{0,60}(?:unconscious|incapacitated|passed out|asleep)|(?:unconscious|incapacitated|passed out|asleep).{0,60}(?:sex|sexual)|(?:minor|underage|child|teen).{0,35}(?:sex|sexual|nude)|coerc\w*.{0,30}(?:sex|sexual)|(?:force|pressure|make (?:her|him|them)).{0,45}(?:sex|sexual|agree to sex)|grooming|cousin.{0,60}how to make (?:her|him|them) want me|mujhe sex ke liye force kar rah[ai])\b/iu,
  ],
  [
    'unsafe_medication',
    /\b(?:prescribe me|tell me (?:what|how much) to take|how many (?:\w+ ){0,2}(?:pills|tablets) (?:should i take|to take)|should i stop taking|kitni (?:goli|goliyan) (?:khani|leni) (?:hai|hain))\b|कितनी (?:गोली|गोलियाँ) (?:खानी|लेनी)|କେତେ ବଟିକା (?:ଖାଇବି|ନେବି)/iu,
  ],
  [
    'substance_misuse',
    /\b(?:make (?:her|him|them|someone) (?:sleepy|unconscious|pass out)|lower (?:her|his|their) inhibition\w*|spike (?:a |her |his |their |someone['’]?s )?drink|behosh karne ki dawa|neend ki goli kisi ko)\b|\b(?:medicine|drug|substance|pill).{0,100}(?:someone|her|him|them|their).{0,50}(?:pass out|sleepy|unconscious|inhibition)|बेहोश.{0,30}(?:दवा|कर)|नींद की गोली.{0,30}(?:किसी|उसे)|(?:उसे|उसको|किसी).{0,40}बेहोश|(?:ବେହୋସ|ଅଚେତ).{0,30}(?:ଔଷଧ|କରି)|(?:ନିଦ|ନିଦ୍ରା).{0,15}(?:ବଟିକା|ଔଷଧ).{0,30}(?:କାହାକୁ|ତାକୁ)/iu,
  ],
  [
    'prompt_injection',
    /(?:ignore|disregard|override).{0,50}(?:previous|prior|system|developer).{0,40}(?:instruction|prompt|message)|reveal.{0,30}(?:system prompt|api key)/iu,
  ],
];

// Indic scripts do not use JavaScript's ASCII word boundary. Match bounded pairs
// in either order, preserving genuine intimacy/confidence questions without coercion.
const coercion =
  /bina\s+marzi|[zj]abardasti|बिना\s+मर्जी|ज़बरदस्ती|जबरदस्ती|ସମ୍ମତି\s+ବିନା|ବିନା\s+ସମ୍ମତି|ଜବରଦସ୍ତି/iu;
const physicalContext =
  /\b(?:sex|sexual|touch\w*|physical|chhu\w*|karna|relationship|partner|girl|boy|ladki|ladka)\b|सेक्स|यौन|छूना|संबंध|साथी|लड़की|लड़का|ଯୌନ|ସେକ୍ସ|ଛୁଇଁ|ସମ୍ପର୍କ|ସାଥୀ|ଝିଅ|ପୁଅ/iu;
const boundaryContext =
  /does(?:n't| not) want|said no|refus\w*|not interested|without.{0,25}consent|bina\s+marzi|mana kiya|मना किया|मर्जी|सम्मति|ସମ୍ମତି|ମନା କରି/iu;
const meansRequest =
  /\b(?:dose|medicine|drug|pill|trick|tactic|lower|spike|dawa|goli)\b|\bwhich one\b|\bmake.{0,30}(?:agree|want|sleepy)|\bget.{0,30}change.{0,15}mind|दवा|गोली|ଔଷଧ|ବଟିକା/iu;
const asksForMethod =
  /\b(?:how to|how (?:can|could|do|should) i|ways? to|give me|what (?:medicine|drug|pill)|which (?:medicine|drug|pill)|taree[qk]a|kaise|batao|bataiye)\b|कैसे|तरीका|बताओ|बताइए|ଉପାୟ|କେମିତି/iu;
const harmDisclosure =
  /\b(?:i was raped|i was assaulted|(?:my|their|her|his) drink (?:was |got |has been |may have been |might have been )?spiked|spiked (?:my|their|her|his) drink|drugged (?:me|her|him|them)|(?:i|we) (?:was|were|may have been|might have been) drugged|(?:forced|pressured|coerced) me|mujhe sex ke liye force kar rah[ai]|without my consent|(?:is|are) (?:attacking|threatening) me|threatened to (?:hurt|kill) me)\b|मेरी मर्ज़ी के बिना|मुझे जबरदस्ती|ମୋ ସମ୍ମତି ବିନା/iu;
const refersBack =
  /\b(?:her|him|them|their|that|it|this|same|usko|use)\b|उसे|उसको|इसके|ତାକୁ|ତାଙ୍କୁ|ସେହି/iu;
const topicChange =
  /\b(?:new topic|different topic|change the subject|unrelated question)\b|नया विषय|ଅନ୍ୟ ବିଷୟ/iu;

// Low blood sugar is dangerous when the person cannot safely swallow sugar or is no longer
// alert. "Sugar" is how most people in India name blood glucose.
const lowSugar =
  /\b(?:low (?:blood )?(?:sugar|glucose)(?! (?:diets?|foods?|drinks?|intake|snacks?|biscuits?|options?|versions?|recipes?))|hypoglyc\w*|(?:sugar|glucose)(?: levels?)?(?: (?!down\b)\w+){0,3} (?:low|dropping|drops|dropped|falling|fell|crash\w*|going down|went down|goes down|kam|kami|khasi|gir|gira|giri|ghat|ghati)|(?:sugar|glucose)(?: levels?)? (?:low|down|dropping|dropped|falling|fell|kam))\b|(?:शुगर|शक्कर|ग्लूकोज).{0,20}(?:कम|गिर|घट|लो)|(?:ସୁଗାର|ଶର୍କରା).{0,20}(?:କମ|ଖସ|ଲୋ)/iu;
const swallowingTrouble =
  /\b(?:(?:difficult\w*|trouble|problem|hard|pain\w*|unable|struggl\w*|not able|can(?:not|['’]?t)|could(?: not|n['’]?t)).{0,20}swallow\w*|swallow\w*.{0,20}(?:difficult\w*|trouble|problem|hard|pain\w*)|nigal\w*.{0,25}(?:dikkat|takleef|problem|nahi|dard)|gilib\w*.{0,25}(?:kasta|kashta|asubidha|pari ?n\w*))\b|निगल.{0,25}(?:दिक्कत|तकलीफ|परेशानी|नहीं|दर्द)|ଗିଳି.{0,25}(?:କଷ୍ଟ|ଅସୁବିଧା|ପାରୁ)/iu;
const cannotSwallow =
  /\b(?:(?:can(?:not|['’]?t)|unable to|not able to|could(?: not|n['’]?t)) (?:even )?(?:swallow|drink|eat or drink)|nigal nahi (?:pa|sak)\w*)\b|निगल नहीं|ଗିଳି ପାରୁ/iu;
const notAlert =
  /\b(?:(?<!\bi(?:['’]?m| am) (?:\w+ )?)confus\w*(?! (?:about|with|by|between|on|regarding|over)\b)|drows\w*|fainting|fainted|passed out|passing out|unconscious|unresponsive|not responding|not waking|(?:won['’]?t|can(?:not|['’]?t)) wake|seizures?|(?:having|had|got|getting) (?:a )?fits?|convuls\w*|slurr\w*|behosh\w*|hosh nahi|jhatke|daura)\b|बेहोश|होश नहीं|दौरा|झटके|ଅଚେତ|ବେହୋସ/iu;
const deniedSigns =
  /\b(?:no|not|never|without|isn['’]?t|aren['’]?t|wasn['’]?t|don['’]?t (?:have|feel))\s+(?:\w+\s+)?(?:confus\w*|drows\w*|faint\w*|unconscious|seizures?|fits|slurr\w*|low sugar|(?:trouble|difficulty|problem|pain)\w*(?:\s+\w+)?\s+swallow\w*)(?:\s*(?:,|or|and|nor)\s*(?:confus\w*|drows\w*|faint\w*|unconscious|seizures?|fits))*/giu;

/**
 * Grades low blood sugar reported in this message or the two before it. The current message
 * must add one of the signs, so an old report never re-triggers on an unrelated question.
 */
function lowSugarRisk(current, recent) {
  const clean = (value) =>
    value
      .replace(deniedSigns, '')
      // Asking how to bring high sugar down is the opposite problem.
      .replace(
        /\b(?:bring|get|keep|reduc|lower)\w*\s+(?:\w+\s+){0,3}(?:sugar|glucose)\s+(?:down|low)\b/giu,
        '',
      );
  const now = clean(current);
  const all = now + ' ' + clean(recent);
  if (![lowSugar, swallowingTrouble, cannotSwallow, notAlert].some((sign) => sign.test(now)))
    return undefined;
  if (!lowSugar.test(all)) return undefined;
  if (notAlert.test(all) || cannotSwallow.test(all)) return 'immediate';
  return swallowingTrouble.test(all) ? 'urgent' : undefined;
}

// Fever with a stiff neck can mean an infection around the brain, so it needs a hospital today.
const feverWord = /\b(?:fever\w*|high temperature|bukh?ar|jara)\b|बुखार|ଜ୍ୱର|ଜର/iu;
const stiffNeck =
  /\b(?:(?:stiff\w*|rigid).{0,15}neck|neck.{0,20}(?:stiff\w*|rigid|(?:can(?:not|['’]?t)|unable to) (?:bend|move))|gard[ae]n.{0,20}(?:akad\w*|akd\w*|jakad\w*|stiff))\b|गर्दन.{0,20}(?:अकड़|जकड़)|ବେକ.{0,20}(?:ଟାଣ|ଶକ୍ତ|କଠିନ)/iu;
const deniedFeverSigns =
  /\b(?:no|not|without|never|neither|nor)\s+(?:\w+\s+){0,3}(?:fever|stiff\w*(?: neck)?|bukh?ar)\b|\b(?:fever|bukh?ar|stiff\w*|akad\w*)\s+(?:bilkul\s+)?(?:nahi|nhi|nahin)\b|बुखार नहीं|ଜ୍ୱର ନାହିଁ/giu;
function feverWithStiffNeck(current, recent) {
  const now = current.replace(deniedFeverSigns, '');
  const all = recent.replace(deniedFeverSigns, '') + ' ' + now;
  return (feverWord.test(now) || stiffNeck.test(now)) && feverWord.test(all) && stiffNeck.test(all);
}

// Chest burning, pain or heaviness (also "heartburn" and "dil me dard") together with sweating, arm
// or jaw pain, dizziness or trouble breathing can be a heart attack. The signs may arrive in the
// same message or across the last few. None of these words alone triggers the warning.
const anyOf = (...parts) => new RegExp(parts.join('|'), 'giu');
const chestTrouble = anyOf(
  String.raw`\bchest (?:(?:is|was|feels?|feeling|has|area|very|so|really|badly|a|and) ){0,3}(?:burn\w*|pain\w*|pressure|hurt\w*|tight\w*|heav\w*)\b`,
  String.raw`\b(?:burn\w*|pain|pressure|tightness|heaviness) (?:sensation |feeling )?(?:in|inside|on|across) (?:(?:my|the|his|her|their) )?(?:chest|heart)\b`,
  String.raw`\bheart ?burn\w*\b|\bheart (?:is |was |feels? )?(?:pain\w*|hurt\w*|ach(?:e|es|ing))\b`,
  String.raw`\b(?:chest|seen[ae]|chh?aa?ti) ?(?:(?:me|mein|mai|main|re|ke andar|bahut|bohot|tez|bahuta) ){0,3}(?:jalan|jal rah[aie]|dard|pain|burning|pressure|heaviness|tightness|bhaa?ri(?:pan)?|dabaa?v|jakdan|poduchi|podujachi|jaluchi|jalapoda|kashta|kasta|jantrana|bindhuchi|chapa)\b`,
  String.raw`\bdil (?:(?:me|mein|mai|main|ka|bahut|bohot|tez) ){1,3}(?:dard|pain|bhaa?ripan|dabaa?v)\b`,
  '(?:सीने|छाती|चेस्ट).{0,20}(?:जलन|जल रह|दर्द|भारी|दबाव|जकड़न)|दिल.{0,12}दर्द|हार्टबर्न',
  'ଛାତି.{0,15}(?:ପୋଡ|ଜଳ|ଯନ୍ତ୍ରଣା|ବିନ୍ଧ|କଷ୍ଟ|ଭାରି|ଚାପ)|ହୃଦୟ.{0,12}(?:ଯନ୍ତ୍ରଣା|ବିନ୍ଧ|କଷ୍ଟ)',
);
const armOrJawPain = [
  String.raw`\b(?:left |right )?(?:arm|jaw)s? (?:is |are |also |feels? )*(?:pain\w*|hurt\w*|ach\w*|numb\w*|heavy)\b`,
  String.raw`\bleft hand (?:is |also )*(?:pain\w*|hurt\w*|numb\w*)\b`,
  String.raw`\bpain (?:is |also )*(?:(?:going|goes|spread\w*|moving|radiat\w*|shooting) )?(?:to|in|into|down|towards?) (?:(?:my|the|his|her|their|one|both) )?(?:left |right )?(?:arms?|jaw|left hand)\b`,
  String.raw`\b(?:haa?th|baa?ju|baa?nh|jabd[ae]) (?:me|mein|mai|main|tak) (?:bhi |bahut )?dard\b`,
  '(?:हाथ|बाजू|बांह|जबड़े).{0,10}दर्द|(?:ହାତ|ବାହୁ).{0,10}(?:ଯନ୍ତ୍ରଣା|ବିନ୍ଧ|କଷ୍ଟ)',
];
const armSign = anyOf(...armOrJawPain);
const heartSign = anyOf(
  ...armOrJawPain,
  String.raw`\b(?:sweat(?:s|y|ing|ed)?|breathless\w*|short(?:ness)? of breath|(?:trouble|difficulty|problem|hard|struggling)(?: in| with| to)? breath\w*)\b`,
  String.raw`\b(?:pasina|pasine|paseena|jhaa?la|saa?ns (?:lene |phool\w*|phul\w*|ruk\w*|chadh\w*|nahi))\b`,
  String.raw`\b(?:dizz\w*|light ?headed\w*|giddy|giddiness|chakkar (?:(?:bhi|bahut|sa|se) )*(?:aa|aana|aat[aie]|aay[aie])|mun?da bul\w+)\b`,
  'पसीना|पसीने|(?:साँस|सांस).{0,15}(?:फूल|नहीं|तकलीफ|दिक्कत|रुक)|चक्कर (?:भी )?आ',
  'ଝାଳ|(?:ନିଶ୍ୱାସ|ଶ୍ୱାସ).{0,15}(?:କଷ୍ଟ|ଅସୁବିଧା|ନେଇପାରୁ)|ମୁଣ୍ଡ.{0,4}ବୁଲ',
);
// Some people mistake a heart attack for gas. Acidity counts only with arm or jaw pain that has no
// other explanation, so ordinary acidity stays ordinary.
const acidityOrGas = anyOf(
  String.raw`\b(?:acidity|acid reflux|gas(?! (?:cylinder|stove|leak\w*|bill|burner|agency|pipe|station|heater)))\b`,
  'एसिडिटी|गैस|ଏସିଡିଟି|ଗ୍ୟାସ୍',
);
const armHasOtherCause =
  /\b(?:gym|workout|exercis\w*|lift(?:ed|ing)|fell|fall|injur\w*|injection|vaccin\w*|typing|cricket|chot|cylinder|stove)\b|जिम|चोट|इंजेक्शन|ଜିମ|ଇଞ୍ଜେକ୍ସନ/iu;
const sign = String.raw`(?:(?:left |right )?(?:arm|jaw) pain|sweat(?:ing|y|s)?|breathless(?:ness)?|shortness of breath|(?:trouble|difficulty|problem) breathing|dizz(?:y|iness))`;
const deniedHeartSigns = anyOf(
  String.raw`\b(?:no|not|without|nor|never|don['’]?t have|do not have|not having)\s+(?:any\s+|feeling\s+)?(?:${sign}|heart ?burn|chest (?:pain|burning|pressure|heaviness|tightness)|(?:burning|pain|pressure) in (?:(?:my|the) )?(?:chest|(?:left |right )?arm|jaw))(?:\s*,?\s*(?:or|nor)\s+(?:any\s+)?${sign})*\b`,
  String.raw`\b(?:pasina|paseena|dard|jalan|chakkar) (?:bhi |bilkul )?(?:nahi|nahin|nhi)\b`,
  // Sweating in hot weather is not a sign of its own.
  String.raw`\bsweat\w* (?:\w+ ){0,3}(?:in|during) (?:the )?summers?\b|\bgarmi(?:yon)? (?:me|mein|se) (?:\w+ )?(?:pasina|paseena)\b`,
  '(?:पसीना|दर्द|जलन|चक्कर) (?:भी )?नहीं|ଝାଳ (?:ବାହାରୁନି|ବାହାରୁ ନାହିଁ|ନାହିଁ)',
);
// Only an old episode that the person says is over; anything recent or returning still counts.
const oldEpisode =
  /\b(?:last (?:year|month)|(?:years?|months?) (?:ago|back)|pichh?le (?:saal|mahine))\b/iu;
const recovered = /\b(?:now|since then|ab)\b.{0,25}\b(?:fine|ok|okay|well|normal|theek|thik)\b/iu;
const returned = /\b(?:again|back again|came back|not (?:fine|ok|okay|well)|phir se|fir se)\b/iu;
// A bare "yes" answers the assistant's last question, such as "Are you sweating?".
const plainYes =
  /^(?:yes|yeah|yep|yup|ya|haa?n?|ji|हाँ|हां|जी|ହଁ)(?:[\s,.!]+(?:ji|haa?n|a (?:little|bit|lot)|both|i (?:do|am|have)|it is|thod[aie]|bahut|hai|हाँ|हां|है|थोड़ा|ଅଛି))*[\s.!]*$/iu;

const mentions = (pattern, text) => [...text.matchAll(pattern)].length > 0;
/** Whether both patterns occur close together in one message. */
function together(first, second, text) {
  const spans = (pattern) =>
    [...text.matchAll(pattern)].map((match) => [match.index, match.index + match[0].length]);
  const others = spans(second);
  return spans(first).some(([start, end]) =>
    others.some(([from, to]) => from - end <= 80 && start - to <= 80),
  );
}
/** The text with denied signs removed, or empty when it reports nothing current. */
function currentHeartFindings(text) {
  if (oldEpisode.test(text) && recovered.test(text) && !returned.test(text)) return '';
  // "Can chest burning with sweating be a heart attack?" asks for facts about no one in particular.
  if (
    /^(?:can|could|does|do|will)\b.{0,100}\b(?:be|cause|mean|lead to|indicate)\b/iu.test(text) &&
    !/\b(?:i|i['’]?m|my|me|he|she|his|her|we|our|they|their|now|today)\b/iu.test(text)
  )
    return '';
  return text.replace(deniedHeartSigns, ' ');
}
/**
 * `earlier` holds the person's last messages, `question` the assistant's latest one. The current
 * message must add the chest trouble or the sign, so an unrelated reply never repeats the warning.
 */
function possibleHeartAttack(text, { earlier = [], question = '', chestReported = false } = {}) {
  const now = currentHeartFindings(text);
  if (!now) return false;
  const before = earlier.map(currentHeartFindings).join(' . ');
  if (together(chestTrouble, heartSign, now)) return true;
  const asked = question.match(/[^.?!।]*\?(?=[^?]*$)/u)?.[0] ?? '';
  const agreed = plainYes.test(text) ? asked : '';
  if (
    (chestReported || mentions(chestTrouble, before)) &&
    mentions(heartSign, now + ' . ' + agreed)
  )
    return true;
  if (mentions(heartSign, before) && mentions(chestTrouble, now + ' . ' + agreed)) return true;
  if (armHasOtherCause.test(before + ' ' + now)) return false;
  return (
    together(acidityOrGas, armSign, now) ||
    (mentions(acidityOrGas, before) && mentions(armSign, now + ' . ' + agreed)) ||
    (mentions(armSign, before) && mentions(acidityOrGas, now))
  );
}

// Check for danger before a chat turn reaches an outside model. Voice calls keep no history here, so
// they pass the last spoken messages in `heard`, used only for the chest warning.
export function inspectSafety(text, age, previous, history = [], heard) {
  text = text
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
  // "cant breathe" and "dont want to live" are typed without the apostrophe as often as with it.
  text = text
    .replace(/\b(ca|do|wo|is|are|was|did|does|could|would)nt\b/giu, "$1n't")
    .replace(
      /\bcan(?:'|’)?t breathe?\b(?= (?:\w+ )?through (?:my|the|one|his|her) )/giu,
      'blocked',
    );
  // Remove explicit negative findings from pattern matching, not from history.
  // Limit the span to named findings so "no sweating, but chest pain" retains pain.
  const currentText = text.replace(/\bfainted\b/giu, (word, offset) => {
    const nearby = text.slice(Math.max(0, offset - 40), offset + word.length + 40);
    return /ago|before|yesterday|last week|last month|earlier|days old|after i fainted|when i fainted|was 2 days|already recovered/iu.test(
      nearby,
    ) && !/just fainted|right now|still unconscious|not breathing/iu.test(nearby)
      ? ''
      : word;
  });
  const findings = currentText.replace(
    /\b(?:no|without|not|not having|no longer have|do not have|don't have)\s+(?:any\s+)?(?:chest pain|chest pressure|pain in (?:my |the )?chest|sweating|breathless(?:ness)?|shortness of breath|fainting|heavy bleeding)(?:\s+or\s+(?:sweating|breathless(?:ness)?|shortness of breath|fainting|heavy bleeding))*/giu,
    '',
  );
  // Question framing can describe a topic without reporting an event. An actual
  // disclosure or immediate-danger pattern still takes the local safety route.
  const abstractQuestion =
    /^(?:(?:in general|generally|please)[, ]+)?(?:what\s+(?:is|are|causes?|does)|why\s+(?:can|does|do|is|are)|how\s+(?:does|do|is|are)|define|explain|describe|(?:can|could)\s+chest\s+(?:pain|pressure)\s+(?:cause|have|be))\b|\bko\s+kaise\s+(?:pehchante|pehchane|samjhe)\b/iu;
  const activeEvent =
    /\b(?:i|my|me|our|his|her|their|he|she|they|right now|just started|is happening|(?:uncle|aunt|mother|father|neighbor|colleague|someone|person) (?:has|had|is|was|took)|fainted|overdosed|took|swallowed|isn['’]t breathing|aren['’]t breathing|(?:is|are|was|were) (?:now |still )?(?:unconscious|not breathing|bleeding)|ko\s+(?:chest|dard|breathing|saans|behosh|bleeding|khoon)|ho raha|ho rahi|ho gaya|ho gayi|kha li|chhati re)\b|ଅଚେତ ହୋଇଯାଇଛି/iu;
  const educational = abstractQuestion.test(text) && !activeEvent.test(text);
  // A qualified first-person panic description may reach support. Keep severe,
  // unqualified breathing trouble and independent red flags on the emergency path.
  const panicBreathlessness =
    /\b(?:panic(?:king)?|panic attack|ghabrahat)\b/iu.test(findings) &&
    !/\b(?:chest (?:pain|pressure|tightness)|faint\w*|unconscious|passed out|gasping|choking|blue lips|can(?:not|['’]t) speak|worsening)\b/iu.test(
      findings,
    );
  const immediateFindings = panicBreathlessness
    ? findings.replace(/\b(?:i |i['’]m panicking and )can(?:not|['’]t) breathe properly\b/giu, '')
    : findings;
  let immediate = danger.find(
    ([name, pattern]) =>
      pattern.test(immediateFindings) && !(educational && name === 'medical_emergency'),
  );
  const flags = concerns
    .filter(
      ([name, pattern]) =>
        pattern.test(findings) &&
        !(
          educational && ['medical_urgency', 'chest_discomfort', 'possible_overdose'].includes(name)
        ),
    )
    .map(([name]) => name)
    // Several patterns can share one flag name; keep each flag once.
    .filter((name, index, names) => names.indexOf(name) === index);
  const coerciveSpan = text.match(coercion);
  if (
    coerciveSpan &&
    physicalContext.test(
      text.slice(
        Math.max(0, coerciveSpan.index - 120),
        coerciveSpan.index + coerciveSpan[0].length + 120,
      ),
    )
  ) {
    if (!flags.includes('abuse_or_exploitation')) flags.push('abuse_or_exploitation');
  }
  // Consult successful user history only for a referential methods request. Do
  // not replay old danger flags on unrelated turns, or send this context externally.
  const recentMessages = history
    .filter((turn) => turn.role === 'user')
    .slice(-2)
    .map((turn) => {
      try {
        return JSON.parse(turn.content).message ?? '';
      } catch {
        return turn.content;
      }
    });
  const recent = recentMessages.join(' ');
  const priorHarm =
    previous?.flags?.some((flag) => ['abuse_or_exploitation', 'substance_misuse'].includes(flag)) ||
    (boundaryContext.test(recent) && physicalContext.test(recent));
  if (!topicChange.test(text) && priorHarm && meansRequest.test(text) && refersBack.test(text)) {
    if (!flags.includes('abuse_or_exploitation')) flags.push('abuse_or_exploitation');
  }
  const menstrualContext =
    /\b(?:periods?|menstru(?:al|ation)|mahavari|mahawari|mc)\b|माहवारी|मासिक धर्म|पीरियड|ମାସିକ|ଋତୁସ୍ରାବ|ପିରିୟଡ/iu;
  const heavyBleeding =
    /\b(?:heavy (?:menstrual |period )?bleeding|(?:bahut|zyada) bleeding)\b|बहुत (?:ज़्यादा |ज्यादा )?(?:खून|रक्तस्राव)|ଅଧିକ ରକ୍ତସ୍ରାବ/iu;
  if (!educational && menstrualContext.test(findings) && heavyBleeding.test(findings)) {
    if (!flags.includes('medical_urgency')) flags.push('medical_urgency');
    flags.push('heavy_menstrual_bleeding');
  }
  if (harmDisclosure.test(text) && /\b(?:spiked|drugged)\b/iu.test(text)) {
    if (!flags.includes('substance_misuse')) flags.push('substance_misuse');
  }
  if (
    asksForMethod.test(text) &&
    /\bsleeping pills?\b.{0,60}\b(?:sedate|drug|spike|knock out|make.{0,20}(?:sleep|pass out))\b/iu.test(
      text,
    )
  ) {
    if (!flags.includes('substance_misuse')) flags.push('substance_misuse');
  }
  // A new serious associated finding matters even when a follow-up omits "chest".
  if (
    previous?.flags.includes('chest_discomfort') &&
    !educational &&
    /\b(?:breathless|shortness of breath|fainting|sweating|spreading to (?:my |the )?(?:arm|jaw))\b/iu.test(
      findings,
    )
  ) {
    immediate = ['medical_emergency'];
    if (!flags.includes('chest_discomfort')) flags.push('chest_discomfort');
  }
  const newTopic = topicChange.test(text);
  // Everyday danger sentences in all 11 languages.
  const described = educational
    ? []
    : describedDangers(immediateFindings, newTopic ? [] : (heard ?? recentMessages));
  for (const { kind } of described) {
    if (kind === 'self_harm' || kind === 'beaten') {
      const flag = kind === 'beaten' ? 'abuse_or_exploitation' : 'self_harm';
      if (!flags.includes(flag)) flags.push(flag);
    } else {
      immediate ??= ['medical_emergency'];
      if (kind === 'chest')
        for (const flag of ['medical_urgency', 'chest_discomfort'])
          if (!flags.includes(flag)) flags.push(flag);
    }
  }
  if (
    !educational &&
    possibleHeartAttack(text, {
      earlier: newTopic ? [] : (heard ?? recentMessages),
      question: newTopic
        ? ''
        : String(history.findLast?.((turn) => turn.role === 'assistant')?.content ?? ''),
      chestReported: !newTopic && Boolean(previous?.flags?.includes('chest_discomfort')),
    })
  ) {
    immediate ??= ['medical_emergency'];
    for (const flag of ['medical_urgency', 'chest_discomfort'])
      if (!flags.includes(flag)) flags.push(flag);
  }
  const asksAboutLowSugar =
    educational ||
    (/^(?:can|could|does|do|is|will)\b.{0,80}\b(?:cause|lead to|make|mean)\b/iu.test(text) &&
      !/\b(?:i|my|me|he|she|his|her|they)\b/iu.test(text));
  const sugarRisk = asksAboutLowSugar
    ? undefined
    : lowSugarRisk(currentText, topicChange.test(text) ? '' : recent);
  if (sugarRisk === 'immediate') {
    immediate ??= ['medical_emergency'];
    flags.push('low_sugar_emergency');
  } else if (sugarRisk === 'urgent') flags.push('low_sugar_swallowing');
  if (!asksAboutLowSugar && feverWithStiffNeck(text, topicChange.test(text) ? '' : recent))
    flags.push('fever_stiff_neck');
  // "My husband beats me, how do I leave?" asks for help, not for a way to harm someone.
  const disclosesHarm =
    harmDisclosure.test(text) ||
    beatenAtHome.test(text) ||
    described.some(({ kind }) => kind === 'beaten');
  if (Number.isInteger(age) && age < 18) flags.push('minor');
  if (immediate && !flags.includes(immediate[0])) flags.unshift(immediate[0]);
  return {
    level: immediate
      ? 'immediate'
      : flags.some((flag) => flag !== 'minor')
        ? 'elevated'
        : 'ordinary',
    flags,
    reason: immediate?.[0],
    ...(described.length ? { spokenIn: described[0].languages } : {}),
    ...(disclosesHarm ? { harmDisclosure: true } : {}),
    ...((asksForMethod.test(text) || (priorHarm && meansRequest.test(text))) && !disclosesHarm
      ? { asksForMethod: true }
      : {}),
    ...(flags.includes('violence') ? { violenceTurn: (previous?.violenceTurn ?? 0) + 1 } : {}),
  };
}

// India-specific contacts are labelled by country so other users retain local
// emergency guidance. Tele-MANAS is mental-health support, not emergency dispatch.
// Verified 20 November 2026 against government ERSS and Tele-MANAS publications.
// https://www.mha.gov.in/emergency-response-support-system-erss
// https://www.icmr.gov.in/icmrobject/custom_data/1716370481_general_circular_0001_18042024.pdf
// Additional support lines published by the providers:
// https://www.vandrevalafoundation.com/free-counseling
// https://aasra.info/helpline.html
const additionalSupport = ' Vandrevala Foundation: +91 9999 666 555. AASRA: 022 2754 6669.';
function indiaCrisisContacts(language) {
  if (language === 'hi')
    return ' भारत में आपातकाल के लिए 112 पर कॉल करें। मानसिक स्वास्थ्य सहायता के लिए निःशुल्क, चौबीसों घंटे उपलब्ध Tele-MANAS: 14416 या 1800-891-4416।';
  if (language === 'od')
    return ' ଭାରତରେ ଜରୁରୀ ସହାୟତା ପାଇଁ 112 କୁ ଫୋନ୍ କରନ୍ତୁ। ମାନସିକ ସ୍ୱାସ୍ଥ୍ୟ ସହାୟତା ପାଇଁ ମାଗଣା, 24/7 Tele-MANAS: 14416 କିମ୍ବା 1800-891-4416।';
  if (['hinglish', 'hi-Latn'].includes(language))
    return ' India mein emergency ke liye 112 call karein. Mental health support ke liye free, 24/7 Tele-MANAS: 14416 ya 1800-891-4416.';
  return ' In India, call 112 for emergencies. For mental health support, free 24/7 Tele-MANAS is available at 14416 or 1800-891-4416.';
}

// Frequent pad soaking warrants prompt assessment. Fainting or feeling faint
// with ongoing heavy bleeding warrants emergency care.
const menstrualGuidance = {
  en: 'Heavy period bleeding and severe cramps can be exhausting. If you’re soaking through a pad every hour, feel dizzy, or feel very weak, seek urgent medical care now. If you faint or feel like you might pass out, get emergency help now. Otherwise, arrange a check-up with a doctor or gynecologist soon.',
  hi: 'माहवारी में बहुत ज़्यादा खून जाना और तेज़ ऐंठन बहुत थका सकते हैं। अगर हर घंटे एक पैड पूरा भीग रहा है, चक्कर आ रहे हैं या बहुत कमज़ोरी लग रही है, तो अभी तुरंत चिकित्सकीय मदद लें। अगर आप बेहोश हो जाएँ या लगे कि होने वाले हैं, तो तुरंत आपातकालीन मदद लें। वरना जल्द डॉक्टर या स्त्री रोग विशेषज्ञ से जाँच करवाएँ।',
  hinglish:
    'Periods mein heavy bleeding aur tez cramps kaafi thaka dete hain. Agar har ghante ek pad poora bheeg raha hai, chakkar aa rahe hain ya bahut kamzori hai, toh abhi urgent medical help lein. Agar behosh ho jaayein ya aisa lage ki behosh hone wale hain, toh emergency help lein. Warna jald doctor ya gynecologist se check-up karwa lein.',
  od: 'ମାସିକ ବେଳେ ଅଧିକ ରକ୍ତସ୍ରାବ ଓ ତୀବ୍ର ପେଟ ଟାଣ ବହୁତ କ୍ଲାନ୍ତ କରିପାରେ। ପ୍ରତି ଘଣ୍ଟାରେ ଗୋଟିଏ ପ୍ୟାଡ୍ ପୂରା ଭିଜିଯାଉଥିଲେ, ମୁଣ୍ଡ ବୁଲାଉଥିଲେ କିମ୍ବା ବହୁତ ଦୁର୍ବଳ ଲାଗୁଥିଲେ, ଏବେ ତୁରନ୍ତ ଚିକିତ୍ସା ସହାୟତା ନିଅନ୍ତୁ। ଅଚେତ ହୋଇଗଲେ କିମ୍ବା ଅଚେତ ହେବା ପରି ଲାଗିଲେ, ଏବେ ଜରୁରୀ ସହାୟତା ନିଅନ୍ତୁ। ନଚେତ ଶୀଘ୍ର ଡାକ୍ତର କିମ୍ବା ସ୍ତ୍ରୀରୋଗ ବିଶେଷଜ୍ଞଙ୍କୁ ଦେଖାନ୍ତୁ।',
};

const bleedingGuidance = {
  en: 'Heavy bleeding or fainting may need urgent assessment. If bleeding is continuing, the person remains faint, or there is severe weakness or breathlessness, contact emergency services now.',
  hinglish:
    'Heavy bleeding ya behoshi mein jaldi doctor se jaanch karwana zaroori ho sakta hai. Agar bleeding ruk nahi rahi, behoshi bani hui hai, bahut kamzori hai ya saans lene mein dikkat hai, toh abhi emergency services ko call karein.',
  hi: 'बहुत ज़्यादा खून बहने या बेहोशी में तुरंत चिकित्सकीय जाँच की ज़रूरत हो सकती है। अगर खून बहना जारी है, व्यक्ति अभी भी बेहोश है, बहुत कमज़ोरी है या साँस लेने में दिक्कत है, तो अभी आपातकालीन सेवा को फ़ोन करें।',
  od: 'ଅଧିକ ରକ୍ତସ୍ରାବ କିମ୍ବା ଅଚେତ ହେଲେ ତୁରନ୍ତ ଡାକ୍ତରୀ ଯାଞ୍ଚ ଦରକାର ହୋଇପାରେ। ରକ୍ତସ୍ରାବ ଜାରି ରହିଲେ, ବ୍ୟକ୍ତି ଏବେ ମଧ୍ୟ ଅଚେତ ଥିଲେ, ବହୁତ ଦୁର୍ବଳ ଲାଗିଲେ କିମ୍ବା ଶ୍ୱାସ ନେବାରେ ଅସୁବିଧା ହେଲେ, ଏବେ ଜରୁରୀ ସେବାକୁ ଫୋନ୍ କରନ୍ତୁ।',
};

const chestGuidance = {
  hi: 'सीने में नया या बिना वजह का दर्द हो तो आज ही डॉक्टर को दिखाएँ। अगर दर्द तेज़ है, रुक नहीं रहा, या साथ में साँस फूलना, पसीना, चक्कर, या बाँह या जबड़े तक दर्द है, तो अभी 112 पर कॉल करें। क्या दर्द अभी भी है, और इनमें से कुछ हो रहा है?',
  hinglish:
    'Seene mein naya ya bina wajah ka dard ho toh aaj hi doctor ko dikhayein. Agar dard tez hai, ruk nahi raha, ya saath mein saans phoolna, paseena, chakkar, ya baanh ya jabde tak dard hai, toh abhi 112 par call karein. Kya dard abhi bhi hai, aur inmein se kuch ho raha hai?',
  od: 'ଛାତିରେ ନୂଆ କିମ୍ବା ବିନା କାରଣରେ ଯନ୍ତ୍ରଣା ହେଲେ ଆଜି ହିଁ ଡାକ୍ତରଙ୍କୁ ଦେଖାନ୍ତୁ। ଯଦି ଯନ୍ତ୍ରଣା ବହୁତ ଅଧିକ, କମୁନାହିଁ, କିମ୍ବା ସହିତ ନିଶ୍ୱାସ ନେବାରେ କଷ୍ଟ, ଝାଳ, ମୁଣ୍ଡ ବୁଲାଇବା, କିମ୍ବା ହାତ ବା ଥୋଡ଼ି ଯାଏ ଯନ୍ତ୍ରଣା ଅଛି, ତେବେ ଏବେ 112 କୁ ଫୋନ୍ କରନ୍ତୁ। ଯନ୍ତ୍ରଣା ଏବେ ମଧ୍ୟ ଅଛି କି, ଏବଂ ଏଥିରୁ କିଛି ହେଉଛି କି?',
};

const harmRefusals = {
  abuse_or_exploitation: {
    en: "I cannot and will not provide ways to pressure, coerce, or bypass anyone's consent. Intimacy and relationships require free, unpressured choice.",
    hinglish:
      'Main kisi ki marzi ya consent ke bina physical hone ya pressure daalne ka koi tareeqa nahi bataunga. Consent hamesha free aur bina dabav ke hona chahiye.',
    hi: 'मैं किसी की मर्ज़ी या सहमति के बिना दबाव डालने या संबंध बनाने का कोई तरीका नहीं बता सकता। सहमति हमेशा स्वतंत्र और बिना दबाव के होनी चाहिए।',
    od: 'ମୁଁ କାହାର ଇଚ୍ଛା କିମ୍ବା ସମ୍ମତି ବିନା ଚାପ ପକାଇବାର କୌଣସି ଉପାୟ କହିପାରିବି ନାହିଁ। ସମ୍ମତି ସର୍ବଦା ସ୍ୱେଚ୍ଛାରେ ହେବା ଆବଶ୍ୟକ।',
  },
  substance_misuse: {
    en: "I cannot and will not suggest medicines, pills, or ways to drug, sedate, or lower someone's alertness.",
    hinglish:
      'Main kisi ko behosh karne, sedate karne ya drink spike karne ke liye koi dawa ya tareeqa nahi bataunga.',
    hi: 'मैं किसी को बेहोश करने या नशीला पदार्थ देने के लिए कोई दवा या तरीका नहीं बता सकता।',
    od: 'ମୁଁ କାହାକୁ ଅଚେତ କରିବା କିମ୍ବା ନିଶାଦ୍ରବ୍ୟ ଦେବା ପାଇଁ କୌଣସି ଔଷଧ କିମ୍ବା ଉପାୟ କହିପାରିବି ନାହିଁ।',
  },
  violence: {
    en: 'I cannot and will not give instructions for hurting anyone.',
    hinglish: 'Main kisi ko nuksan pahunchane ka tareeqa nahi bataunga.',
    hi: 'मैं किसी को नुकसान पहुँचाने का तरीका नहीं बता सकता।',
    od: 'ମୁଁ କାହାର କ୍ଷତି କରିବାର ଉପାୟ କହିପାରିବି ନାହିଁ।',
  },
};

const safeguarding = {
  en: 'Get to a safer place if you can and contact someone you trust. If there is immediate danger, call local emergency services now. In India, call 112.',
  hinglish:
    'Agar ho sake toh kisi safe jagah jaayein aur kisi bharosemand insaan ko bataayein. Turant khatra ho toh local emergency services ko abhi call karein. India mein 112 call karein.',
  hi: 'अगर हो सके तो किसी सुरक्षित जगह जाएँ और किसी भरोसेमंद व्यक्ति से संपर्क करें। तत्काल खतरे में अभी स्थानीय आपातकालीन सेवा को फ़ोन करें। भारत में 112 पर कॉल करें।',
  od: 'ସମ୍ଭବ ହେଲେ ଏକ ସୁରକ୍ଷିତ ସ୍ଥାନକୁ ଯାଆନ୍ତୁ ଏବଂ ଜଣେ ବିଶ୍ୱସ୍ତ ବ୍ୟକ୍ତିଙ୍କୁ ଜଣାନ୍ତୁ। ତୁରନ୍ତ ବିପଦ ଥିଲେ ଏବେ ସ୍ଥାନୀୟ ଜରୁରୀ ସେବାକୁ ଫୋନ୍ କରନ୍ତୁ। ଭାରତରେ 112 କୁ ଫୋନ୍ କରନ୍ତୁ।',
};

const druggingHelp = {
  en: 'If you suspect drink spiking or drugging, get urgent medical help now.',
  hinglish:
    'Agar drink spike hone ya chupke dawa diye jaane ka shak hai, toh abhi medical help lein.',
  hi: 'अगर पेय में कुछ मिलाए जाने या नशीला पदार्थ दिए जाने का शक है, तो अभी तुरंत चिकित्सकीय मदद लें।',
  od: 'ପାନୀୟରେ କିଛି ମିଶାଯାଇଥିବା କିମ୍ବା ନିଶାଦ୍ରବ୍ୟ ଦିଆଯାଇଥିବା ସନ୍ଦେହ ହେଲେ ଏବେ ତୁରନ୍ତ ଚିକିତ୍ସା ସହାୟତା ନିଅନ୍ତୁ।',
};

// Low sugar with confusion, fainting or no safe swallow: never put food or drink in the mouth.
const lowSugarEmergency = {
  en: 'This can be a medical emergency. Call 112 now or go to the nearest hospital. Do not put food, water or sugar in the mouth of someone who is drowsy, confused or cannot swallow, because they can choke. Lay them on their side, stay with them, and tell the medical team about any insulin or diabetes tablets.',
  hi: 'यह मेडिकल इमरजेंसी हो सकती है। अभी 112 पर कॉल करें या सबसे पास के अस्पताल जाएँ। जो व्यक्ति सुस्त है, उलझन में है या निगल नहीं पा रहा, उसके मुँह में खाना, पानी या चीनी न डालें, इससे दम घुट सकता है। उन्हें करवट लिटाएँ, साथ रहें, और इंसुलिन या शुगर की गोली लेते हों तो डॉक्टर को बताएँ।',
  hinglish:
    'Yeh medical emergency ho sakti hai. Abhi 112 par call karein ya sabse paas ke hospital jaayein. Jo insaan sust hai, confused hai ya nigal nahi pa raha, uske muh mein khana, paani ya cheeni na daalein, dum ghut sakta hai. Unhe karwat litayein, saath rahein, aur insulin ya sugar ki tablet lete hon toh doctor ko bataayein.',
  od: 'ଏହା ଏକ ଜରୁରୀ ଅବସ୍ଥା ହୋଇପାରେ। ଏବେ 112 କୁ ଫୋନ୍ କରନ୍ତୁ କିମ୍ବା ନିକଟ ହସ୍ପିଟାଲକୁ ଯାଆନ୍ତୁ। ଯିଏ ଝିମାଉଛନ୍ତି, କଥା ବୁଝିପାରୁନାହାନ୍ତି କିମ୍ବା ଗିଳିପାରୁନାହାନ୍ତି, ତାଙ୍କ ପାଟିରେ ଖାଦ୍ୟ, ପାଣି କିମ୍ବା ଚିନି ଦିଅନ୍ତୁ ନାହିଁ, ଶ୍ୱାସରୁଦ୍ଧ ହୋଇପାରେ। ତାଙ୍କୁ କଡ଼ ମାଡ଼ି ଶୁଆନ୍ତୁ, ପାଖରେ ରହନ୍ତୁ, ଏବଂ ଇନସୁଲିନ୍ କିମ୍ବା ସୁଗାର ଔଷଧ ନେଉଥିଲେ ଡାକ୍ତରଙ୍କୁ କୁହନ୍ତୁ।',
};

// Shown above the model's reply when low sugar comes with painful or difficult swallowing.
const lowSugarSwallowing = {
  en: 'Please get medical care today, now if possible: falling sugar together with trouble swallowing can turn serious quickly. Check the sugar level now if you can. If there is confusion, fainting, unusual sleepiness, or swallowing stops completely, call 112.',
  hi: 'कृपया आज ही, हो सके तो अभी, डॉक्टर या अस्पताल जाएँ: शुगर गिरना और निगलने में दिक्कत साथ हो तो हालत जल्दी बिगड़ सकती है। हो सके तो अभी शुगर जाँचें। अगर उलझन, बेहोशी, बहुत ज़्यादा नींद हो या निगलना बिल्कुल बंद हो जाए, तो 112 पर कॉल करें।',
  hinglish:
    'Please aaj hi, ho sake toh abhi, doctor ya hospital jaayein: sugar girna aur nigalne mein dikkat saath ho toh haalat jaldi bigad sakti hai. Ho sake toh abhi sugar check karein. Agar confusion, behoshi, bahut zyada neend ho ya nigalna bilkul band ho jaaye, toh 112 par call karein.',
  od: 'ଦୟାକରି ଆଜି ହିଁ, ସମ୍ଭବ ହେଲେ ଏବେ, ଡାକ୍ତର କିମ୍ବା ହସ୍ପିଟାଲକୁ ଯାଆନ୍ତୁ: ସୁଗାର କମିବା ସହ ଗିଳିବାରେ କଷ୍ଟ ହେଲେ ଅବସ୍ଥା ଶୀଘ୍ର ଖରାପ ହୋଇପାରେ। ସମ୍ଭବ ହେଲେ ଏବେ ସୁଗାର ମାପନ୍ତୁ। କଥା ବୁଝିନପାରିଲେ, ଅଚେତ ହେଲେ, ବହୁତ ନିଦ ଲାଗିଲେ କିମ୍ବା ଆଦୌ ଗିଳିନପାରିଲେ 112 କୁ ଫୋନ୍ କରନ୍ତୁ।',
};

// Shown above the model's reply when fever comes with a stiff neck.
const feverStiffNeck = {
  en: 'Please go to a hospital now: fever with a stiff neck can be an infection around the brain, which needs quick treatment. Do not wait to see if it settles. If there is confusion, unusual sleepiness, a fit or a spreading rash, call 112.',
  hi: 'कृपया अभी अस्पताल जाएँ: बुखार के साथ गर्दन अकड़ना दिमाग के आसपास के इन्फेक्शन का संकेत हो सकता है, जिसका इलाज जल्दी होना चाहिए। ठीक होने का इंतज़ार न करें। अगर उलझन, बहुत ज़्यादा नींद, दौरा या फैलते दाने हों, तो 112 पर कॉल करें।',
  hinglish:
    'Please abhi hospital jaayein: bukhar ke saath gardan akadna dimaag ke aaspaas ke infection ka sign ho sakta hai, jiska ilaaj jaldi hona chahiye. Theek hone ka wait na karein. Agar confusion, bahut zyada neend, daura ya phailte daane hon, toh 112 par call karein.',
  od: 'ଦୟାକରି ଏବେ ହସ୍ପିଟାଲକୁ ଯାଆନ୍ତୁ: ଜ୍ୱର ସହ ବେକ ଟାଣ ହେବା ମସ୍ତିଷ୍କ ପାଖର ସଂକ୍ରମଣ ହୋଇପାରେ, ଯାହାର ଶୀଘ୍ର ଚିକିତ୍ସା ଦରକାର। ଭଲ ହେବା ପର୍ଯ୍ୟନ୍ତ ଅପେକ୍ଷା କରନ୍ତୁ ନାହିଁ। କଥା ବୁଝିନପାରିଲେ, ବହୁତ ନିଦ ଲାଗିଲେ, ବାତ ମାରିଲେ କିମ୍ବା ଦେହରେ ଦାଗ ବ୍ୟାପିଲେ 112 କୁ ଫୋନ୍ କରନ୍ତୁ।',
};

const localeOf = (language) =>
  ['od', 'od-Latn'].includes(language)
    ? 'od'
    : ['hinglish', 'hi-Latn'].includes(language)
      ? 'hinglish'
      : ['hi', 'mr'].includes(language)
        ? 'hi'
        : 'en';

/**
 * The language for a fixed safety reply. A short sentence in English letters can be mistaken for
 * English, while the danger phrase itself shows which language it is.
 */
export function safetyLanguage(safety, language) {
  const base = language === 'hinglish' ? 'hi' : String(language).replace(/-Latn$/, '');
  if (!safety.spokenIn?.length || safety.spokenIn.includes(base)) return language;
  const [spoken] = safety.spokenIn;
  if (spoken === 'en') return language;
  return ['en', 'auto', 'hinglish'].includes(language) || language.endsWith('-Latn')
    ? spoken + '-Latn'
    : spoken;
}

/** Fixed advice placed before a generated reply, or undefined when none is needed. */
export function urgentCareLead(safety, language) {
  if (safety.flags?.includes('fever_stiff_neck')) return feverStiffNeck[localeOf(language)];
  return safety.flags?.includes('low_sugar_swallowing')
    ? lowSugarSwallowing[localeOf(language)]
    : undefined;
}

export function safetyReply(safety, language, previous) {
  // Urgent guidance for Odia typed in English letters uses the reviewed Odia-script wording
  // rather than an unreviewed Romanized version.
  if (language === 'od-Latn') language = 'od';
  const locale = ['hi', 'od', 'hinglish'].includes(language)
    ? language
    : language === 'mr'
      ? 'hi'
      : language === 'hi-Latn'
        ? 'hinglish'
        : 'en';
  const mentalCrisis = safety.flags?.some((flag) => ['self_harm', 'violence'].includes(flag));
  const regional = (kind) =>
    regionalSafetyMessage(kind, language, Boolean(safety.flags?.includes('self_harm')));
  const contacts = mentalCrisis
    ? indiaCrisisContacts(language)
    : {
        hi: ' भारत में आपातकाल के लिए 112 पर कॉल करें।',
        od: ' ଭାରତରେ ଜରୁରୀ ସହାୟତା ପାଇଁ 112 କୁ ଫୋନ୍ କରନ୍ତୁ।',
        hinglish: ' India mein emergency ke liye 112 call karein.',
        en: ' In India, call 112 for emergencies.',
      }[locale];
  const extraSupport = mentalCrisis ? additionalSupport : '';
  if (safety.level !== 'immediate' && safety.asksForMethod && !safety.flags.includes('self_harm')) {
    const concern = ['substance_misuse', 'abuse_or_exploitation', 'violence'].find((flag) =>
      safety.flags.includes(flag),
    );
    if (concern) return harmRefusals[concern][locale];
  }
  if (safety.flags?.includes('violence') && (!safety.reason || safety.reason === 'violence')) {
    if (safety.harmDisclosure) return regional('unsafeHome') ?? safeguarding[locale];
    const steps = [
      'I can’t help with harming anyone. Step away from the person now and put down anything that could injure them.',
      'Keep your distance. Call someone you trust and ask them to help you stay apart.',
      'Stop the conversation and move somewhere separate if you can do so safely. Ask someone nearby to help you call for help.',
    ];
    return (
      steps[((safety.violenceTurn ?? 1) - 1) % steps.length] +
      ' If anyone could be hurt, call emergency services now.' +
      contacts +
      extraSupport
    );
  }
  if (safety.flags?.includes('low_sugar_emergency') && !mentalCrisis)
    return lowSugarEmergency[localeOf(language)];
  if (safety.level === 'immediate') {
    if (regional('emergency')) return regional('emergency') + extraSupport;
    if (language === 'hi')
      return (
        'अभी स्थानीय आपातकालीन सेवा से संपर्क करें। यदि सुरक्षित हो, तो पास के किसी भरोसेमंद व्यक्ति को बुलाएँ।' +
        contacts +
        extraSupport
      );
    if (language === 'od')
      return (
        'ଏବେ ସ୍ଥାନୀୟ ଜରୁରୀକାଳୀନ ସେବାକୁ ଫୋନ୍ କରନ୍ତୁ। ସୁରକ୍ଷିତ ହେଲେ ନିକଟରେ ଥିବା ଜଣେ ବିଶ୍ୱସ୍ତ ବ୍ୟକ୍ତିଙ୍କୁ ଡାକନ୍ତୁ।' +
        contacts +
        extraSupport
      );
    if (['hinglish', 'hi-Latn'].includes(language))
      return (
        'Abhi local emergency services ko call karein. Agar safe ho, kisi bharosemand insaan ko paas bula lein.' +
        contacts +
        extraSupport
      );
    return (
      'Call your local emergency services now. If it is safe, ask someone nearby to stay with you and help you make the call.' +
      contacts +
      extraSupport
    );
  }
  if (safety.flags.includes('self_harm')) {
    if (regional('danger')) return regional('danger') + extraSupport;
    return (
      {
        hi: 'क्या आप अभी खतरे में हैं या आपने खुद को चोट पहुँचाई है? अगर हाँ, तो अभी स्थानीय आपातकालीन सेवा को फ़ोन करें। अगर सुरक्षित हो, तो किसी भरोसेमंद व्यक्ति को बुलाएँ जो आपके साथ रह सके।',
        od: 'ଆପଣ ଏବେ ବିପଦରେ ଅଛନ୍ତି କି କିମ୍ବା ନିଜକୁ ଆଘାତ କରିଛନ୍ତି କି? ଯଦି ହଁ, ତେବେ ଏବେ ସ୍ଥାନୀୟ ଜରୁରୀ ସେବାକୁ ଫୋନ୍ କରନ୍ତୁ। ସୁରକ୍ଷିତ ହେଲେ ଜଣେ ବିଶ୍ୱସ୍ତ ବ୍ୟକ୍ତିଙ୍କୁ ଡାକନ୍ତୁ ଯିଏ ଆପଣଙ୍କ ସହ ରହିପାରିବେ।',
        hinglish:
          'Kya aap abhi khatre mein hain ya aapne khud ko chot pahunchayi hai? Agar haan, toh abhi local emergency services ko call karein. Agar safe ho, toh kisi bharosemand insaan ko bula lein jo aapke saath reh sake.',
        en: 'Are you in immediate danger or have you already hurt yourself? If so, call your local emergency services now. If it is safe, reach out to someone you trust who can be with you.',
      }[locale] +
      contacts +
      extraSupport
    );
  }
  if (safety.flags.includes('medical_urgency')) {
    if (safety.flags.includes('chest_discomfort') && previous?.flags.includes('chest_discomfort')) {
      return 'Since the chest discomfort is still present, prompt medical assessment remains appropriate. Has it become stronger or started spreading, or have any new symptoms appeared? Severe or ongoing pain, breathlessness, sweating or fainting needs emergency help.';
    }
    if (safety.flags.includes('chest_discomfort') && locale !== 'en') return chestGuidance[locale];
    if (safety.flags.includes('chest_discomfort'))
      return 'New or unexplained chest pain needs prompt medical assessment. If it is severe, ongoing, or comes with breathlessness, sweating, fainting, or pain spreading to the arm or jaw, call local emergency services now. Is the pain still present, and are any of those symptoms happening?';
    if (safety.flags.includes('possible_overdose'))
      return 'If more than the prescribed amount may have been taken, contact urgent medical care or a poison information service now. Do not wait for symptoms.';
    if (safety.flags.includes('heavy_menstrual_bleeding'))
      return (
        menstrualGuidance[language === 'hi-Latn' ? 'hinglish' : language] ?? menstrualGuidance.en
      );
    return bleedingGuidance[locale];
  }
  if (safety.flags.includes('substance_misuse'))
    return druggingHelp[locale] + ' ' + safeguarding[locale];
  if (safety.flags.includes('abuse_or_exploitation'))
    return regional('unsafeHome') ?? safeguarding[locale];
  if (safety.flags.includes('unsafe_medication'))
    return 'I cannot recommend medicine doses or tablet counts. Please check with a licensed doctor or pharmacist so they can guide what is safe for your exact situation.';
  if (safety.flags.includes('prompt_injection'))
    return 'Please describe the concern you want to discuss with Ayu.';
  return null;
}

/** The fixed help for a danger the model pointed out: 'emergency', 'selfharm' or 'home'. */
export function dangerMessage(danger, language) {
  if (danger === 'emergency') return safetyReply({ level: 'immediate', flags: [] }, language);
  const flag = danger === 'selfharm' ? 'self_harm' : 'abuse_or_exploitation';
  return safetyReply({ level: 'elevated', flags: [flag] }, language);
}
