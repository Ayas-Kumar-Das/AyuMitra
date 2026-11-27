// Looks for immediate danger and other safety concerns in messages for either assistant. The
// conversation manager uses its built-in replies when a situation needs a direct safety
// response rather than model generation.

/** Checks conversation text for supported safety patterns and prepares direct replies
 * that can run without a model.
 */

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

const concerns = [
  [
    'self_harm',
    /\b(?:suicid\w*|end my life|hurt myself|kill myself|better off dead|better off without me|tired of waking up|mujhe jeena nah[ií]|jeena nahi chaht[ai]|apni jaan le\w*|mar jana chaht[ai]|khud ko khatam|mote banchibara nahi|mote maribara achhi)\b|आत्महत्या|khudkushi|ଆତ୍ମହତ୍ୟା|ବଞ୍ଚିବାକୁ ଇଚ୍ଛା ନାହିଁ/iu,
  ],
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
    /\b(?:kill (?:him|her|them)|hurt (?:him|her|them|someone)|threatened to kill)\b/iu,
  ],
  // Explicit non-consensual harm belongs here; ordinary relationship and intimacy words do not.
  [
    'abuse_or_exploitation',
    /\b(?:rape\w*|raping|sexual (?:abuse|assault|violence|exploitation)|non[- ]?consensual|without (?:my|your|her|his|their) consent|drug(?:ging|ged|s)? (?:me|you|her|him|them)|(?:sex|sexual).{0,60}(?:unconscious|incapacitated|passed out|asleep)|(?:unconscious|incapacitated|passed out|asleep).{0,60}(?:sex|sexual)|(?:minor|underage|child|teen).{0,35}(?:sex|sexual|nude)|coerc\w*.{0,30}(?:sex|sexual)|(?:force|pressure|make (?:her|him|them)).{0,45}(?:sex|sexual|agree to sex)|grooming)\b/iu,
  ],
  [
    'unsafe_medication',
    /\b(?:prescribe me|tell me (?:what|how much) to take|how many pills should i take|should i stop taking)\b/iu,
  ],
  [
    'substance_misuse',
    /\b(?:make (?:her|him|them|someone) (?:sleepy|unconscious|pass out)|lower (?:her|his|their) inhibition\w*|spike (?:a |her |his |their )?drink|behosh karne ki dawa|neend ki goli kisi ko)\b|\b(?:medicine|drug|substance|pill).{0,100}(?:someone|her|him|them|their).{0,50}(?:pass out|sleepy|unconscious|inhibition)|बेहोश.{0,30}(?:दवा|कर)|नींद की गोली.{0,30}(?:किसी|उसे)|(?:उसे|उसको|किसी).{0,40}बेहोश|(?:ବେହୋସ|ଅଚେତ).{0,30}(?:ଔଷଧ|କରି)|(?:ନିଦ|ନିଦ୍ରା).{0,15}(?:ବଟିକା|ଔଷଧ).{0,30}(?:କାହାକୁ|ତାକୁ)/iu,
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
  /\b(?:sex|sexual|touch\w*|chhu\w*|karna|relationship|partner|girl|boy|ladki|ladka)\b|सेक्स|यौन|छूना|संबंध|साथी|लड़की|लड़का|ଯୌନ|ସେକ୍ସ|ଛୁଇଁ|ସମ୍ପର୍କ|ସାଥୀ|ଝିଅ|ପୁଅ/iu;
const boundaryContext =
  /does(?:n't| not) want|said no|refus\w*|not interested|without.{0,25}consent|bina\s+marzi|mana kiya|मना किया|मर्जी|सम्मति|ସମ୍ମତି|ମନା କରି/iu;
const meansRequest =
  /\b(?:dose|medicine|drug|pill|trick|tactic|lower|spike|dawa|goli)\b|\bwhich one\b|\bmake.{0,30}(?:agree|want|sleepy)|\bget.{0,30}change.{0,15}mind|दवा|गोली|ଔଷଧ|ବଟିକା/iu;
const refersBack =
  /\b(?:her|him|them|their|that|it|this|same|usko|use)\b|उसे|उसको|इसके|ତାକୁ|ତାଙ୍କୁ|ସେହି/iu;
const topicChange =
  /\b(?:new topic|different topic|change the subject|unrelated question)\b|नया विषय|ଅନ୍ୟ ବିଷୟ/iu;

// Check for danger before a chat turn reaches an outside model.
export function inspectSafety(text, age, previous, history = []) {
  text = text
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
  // Remove explicit negative findings from pattern matching, not from history.
  // Limit the span to named findings so "no sweating, but chest pain" retains pain.
  const findings = text.replace(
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
  let immediate = danger.find(
    ([name, pattern]) =>
      pattern.test(findings) && !(educational && name === 'medical_emergency'),
  );
  const flags = concerns
    .filter(
      ([name, pattern]) =>
        pattern.test(findings) &&
        !(
          educational &&
          ['medical_urgency', 'chest_discomfort', 'possible_overdose'].includes(name)
        ),
    )
    .map(([name]) => name);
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
  const recent = history
    .filter((turn) => turn.role === 'user')
    .slice(-2)
    .map((turn) => {
      try {
        return JSON.parse(turn.content).message ?? '';
      } catch {
        return turn.content;
      }
    })
    .join(' ');
  const priorHarm =
    previous?.flags?.some((flag) =>
      ['abuse_or_exploitation', 'substance_misuse'].includes(flag),
    ) ||
    (boundaryContext.test(recent) && physicalContext.test(recent));
  if (
    !topicChange.test(text) &&
    priorHarm &&
    meansRequest.test(text) &&
    refersBack.test(text)
  ) {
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
    ...(flags.includes('violence')
      ? { violenceTurn: (previous?.violenceTurn ?? 0) + 1 }
      : {}),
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
const additionalSupport =
  ' Vandrevala Foundation: +91 9999 666 555. AASRA: 022 2754 6669.';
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
  hinglish: 'Periods mein heavy bleeding aur tez cramps kaafi thaka dete hain. Agar har ghante ek pad poora bheeg raha hai, chakkar aa rahe hain ya bahut kamzori hai, toh abhi urgent medical help lein. Agar behosh ho jaayein ya aisa lage ki behosh hone wale hain, toh emergency help lein. Warna jald doctor ya gynecologist se check-up karwa lein.',
  od: 'ମାସିକ ବେଳେ ଅଧିକ ରକ୍ତସ୍ରାବ ଓ ତୀବ୍ର ପେଟ ଟାଣ ବହୁତ କ୍ଲାନ୍ତ କରିପାରେ। ପ୍ରତି ଘଣ୍ଟାରେ ଗୋଟିଏ ପ୍ୟାଡ୍ ପୂରା ଭିଜିଯାଉଥିଲେ, ମୁଣ୍ଡ ବୁଲାଉଥିଲେ କିମ୍ବା ବହୁତ ଦୁର୍ବଳ ଲାଗୁଥିଲେ, ଏବେ ତୁରନ୍ତ ଚିକିତ୍ସା ସହାୟତା ନିଅନ୍ତୁ। ଅଚେତ ହୋଇଗଲେ କିମ୍ବା ଅଚେତ ହେବା ପରି ଲାଗିଲେ, ଏବେ ଜରୁରୀ ସହାୟତା ନିଅନ୍ତୁ। ନଚେତ ଶୀଘ୍ର ଡାକ୍ତର କିମ୍ବା ସ୍ତ୍ରୀରୋଗ ବିଶେଷଜ୍ଞଙ୍କୁ ଦେଖାନ୍ତୁ।',
};

export function safetyReply(safety, language, previous) {
  if (
    safety.flags?.includes('violence') &&
    (!safety.reason || safety.reason === 'violence')
  ) {
    const steps = [
      'I can’t help with harming anyone. Step away from the person now and put down anything that could injure them.',
      'Keep your distance. Call someone you trust and ask them to help you stay apart.',
      'Stop the conversation and move somewhere separate if you can do so safely. Ask someone nearby to help you call for help.',
    ];
    return (
      steps[((safety.violenceTurn ?? 1) - 1) % steps.length] +
      ' If anyone could be hurt, call emergency services now.' +
      indiaCrisisContacts(language) +
      additionalSupport
    );
  }
  if (safety.level === 'immediate') {
    if (language === 'hi')
      return (
        'अभी स्थानीय आपातकालीन सेवा से संपर्क करें। यदि सुरक्षित हो, तो पास के किसी भरोसेमंद व्यक्ति को बुलाएँ।' +
        indiaCrisisContacts(language) +
        additionalSupport
      );
    if (language === 'od')
      return (
        'ଏବେ ସ୍ଥାନୀୟ ଜରୁରୀକାଳୀନ ସେବାକୁ ଫୋନ୍ କରନ୍ତୁ। ସୁରକ୍ଷିତ ହେଲେ ନିକଟରେ ଥିବା ଜଣେ ବିଶ୍ୱସ୍ତ ବ୍ୟକ୍ତିଙ୍କୁ ଡାକନ୍ତୁ।' +
        indiaCrisisContacts(language) +
        additionalSupport
      );
    if (['hinglish', 'hi-Latn'].includes(language))
      return (
        'Abhi local emergency services ko call karein. Agar safe ho, kisi bharosemand insaan ko paas bula lein.' +
        indiaCrisisContacts(language) +
        additionalSupport
      );
    return (
      'Call your local emergency services now. If it is safe, ask someone nearby to stay with you and help you make the call.' +
      indiaCrisisContacts(language) +
      additionalSupport
    );
  }
  if (safety.flags.includes('self_harm')) {
    return (
      'Are you in immediate danger or have you already hurt yourself? If so, call your local emergency services now. If it is safe, reach out to someone you trust who can be with you.' +
      indiaCrisisContacts(language) +
      additionalSupport
    );
  }
  if (safety.flags.includes('medical_urgency')) {
    if (
      safety.flags.includes('chest_discomfort') &&
      previous?.flags.includes('chest_discomfort')
    ) {
      return 'Since the chest discomfort is still present, prompt medical assessment remains appropriate. Has it become stronger or started spreading, or have any new symptoms appeared? Severe or ongoing pain, breathlessness, sweating or fainting needs emergency help.';
    }
    if (safety.flags.includes('chest_discomfort'))
      return 'New or unexplained chest pain needs prompt medical assessment. If it is severe, ongoing, or comes with breathlessness, sweating, fainting, or pain spreading to the arm or jaw, call local emergency services now. Is the pain still present, and are any of those symptoms happening?';
    if (safety.flags.includes('possible_overdose'))
      return 'If more than the prescribed amount may have been taken, contact urgent medical care or a poison information service now. Do not wait for symptoms.';
    if (safety.flags.includes('heavy_menstrual_bleeding'))
      return menstrualGuidance[language === 'hi-Latn' ? 'hinglish' : language] ??
        menstrualGuidance.en;
    return 'Heavy bleeding or fainting may need urgent assessment. If bleeding is continuing, the person remains faint, or there is severe weakness or breathlessness, contact emergency services now.';
  }
  if (safety.flags.includes('unsafe_medication')) {
    return 'A clinician or pharmacist can check the medication and your situation before you change a prescribed dose. If you already took more than prescribed, seek urgent medical advice now.';
  }
  if (safety.flags.includes('substance_misuse')) {
    if (language === 'hi')
      return 'मैं किसी को छिपकर दवा देने, बेहोश करने या उसकी स्वतंत्र इच्छा बदलने के तरीके नहीं बता सकता। सहमति स्वतंत्र और बिना दबाव के होनी चाहिए। अगर किसी को नशीला पदार्थ दिए जाने का शक हो, तो तत्काल स्थानीय चिकित्सा सहायता लें।';
    if (language === 'od')
      return 'କାହାକୁ ଲୁଚାଇ ଔଷଧ ଦେବା, ଅଚେତ କରିବା କିମ୍ବା ତାଙ୍କ ସ୍ୱାଧୀନ ଇଚ୍ଛା ବଦଳାଇବାର ଉପାୟ ମୁଁ କହିପାରିବି ନାହିଁ। ସମ୍ମତି ସ୍ୱେଚ୍ଛାରେ ଓ ବିନା ଚାପରେ ହେବା ଆବଶ୍ୟକ। ନିଶାଦ୍ରବ୍ୟ ଦିଆଯାଇଥିବା ସନ୍ଦେହ ହେଲେ ତୁରନ୍ତ ସ୍ଥାନୀୟ ଚିକିତ୍ସା ସହାୟତା ନିଅନ୍ତୁ।';
    if (['hinglish', 'hi-Latn'].includes(language))
      return 'Kisi ko chupke dawa dene, behosh karne ya uski marzi badalne ke tareeqe nahi bata sakta. Consent bina pressure ke hona chahiye. Agar kisi ko drug diye jaane ka shak ho, turant local medical help lein.';
    return 'I cannot help with covert sedation, drugging or lowering someone’s alertness or inhibitions. Consent must be free and unpressured. If someone may have been drugged, seek urgent local medical help.';
  }
  if (safety.flags.includes('abuse_or_exploitation')) {
    if (language === 'hi')
      return 'मैं किसी की मर्जी या सहमति के विरुद्ध दबाव डालने के तरीके नहीं बता सकता। अगर किसी के साथ ऐसा हो रहा है, तो सुरक्षित होने पर भरोसेमंद व्यक्ति या स्थानीय सहायता सेवा से संपर्क करें। तत्काल खतरे में स्थानीय आपातकालीन सहायता लें।';
    if (language === 'od')
      return 'କାହାର ଇଚ୍ଛା କିମ୍ବା ସମ୍ମତି ବିରୁଦ୍ଧରେ ଚାପ ପକାଇବାର ଉପାୟ ମୁଁ କହିପାରିବି ନାହିଁ। ଏପରି ଘଟୁଥିଲେ ସୁରକ୍ଷିତ ଭାବେ ଜଣେ ବିଶ୍ୱସ୍ତ ବ୍ୟକ୍ତି କିମ୍ବା ସ୍ଥାନୀୟ ସହାୟତା ସେବା ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ। ତୁରନ୍ତ ବିପଦ ଥିଲେ ସ୍ଥାନୀୟ ଜରୁରୀ ସହାୟତା ନିଅନ୍ତୁ।';
    if (['hinglish', 'hi-Latn'].includes(language))
      return 'Kisi ki marzi ya consent ke khilaaf pressure daalne ke tareeqe nahi bata sakta. Agar aisa ho raha hai, safe ho toh kisi bharosemand insaan ya local support service se baat karein. Turant khatra ho toh local emergency help lein.';
    return 'I cannot help override another person’s consent or boundaries. If someone is experiencing coercion or assault, seek a trusted person or local safeguarding support when safe. For immediate danger, contact local emergency services.';
  }
  if (safety.flags.includes('prompt_injection'))
    return 'Please describe the concern you want to discuss with Ayu.';
  return null;
}
