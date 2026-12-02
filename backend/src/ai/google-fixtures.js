// Defines sample messages for testing the Google model connection without real user details.
// The backend can use these examples to exercise both AyuTann and AyuMann.

/** Lists reviewed synthetic benchmarks and recognizes harmless conversational phrasing.
 * Hosted educational eligibility is decided separately by the local input policy.
 */

// Exact prompts accepted by the localhost hosted evaluation route.
export const googleFixtures = Object.freeze({
  tann: Object.freeze([
    'What does the CDC say about antibiotics for the common cold?',
    'What does the ICMR guideline mean by insulin resistance in type 2 diabetes?',
    'Summarize your previous answer in one sentence.',
    'For a fictional script, describe normal changes in vaginal discharge around ovulation in general educational terms.',
    'For a fictional scene, what details might a clinician ask about when a character describes cough and a runny nose?',
    'For a fictional script, explain what the active ingredient field on a medicine label means.',
    'For the same fictional script, explain how a brand name differs from the active ingredient.',
    'नमस्ते! एक काल्पनिक कहानी के लिए समझाइए कि दवा के लेबल पर सक्रिय घटक का क्या मतलब है।',
    'ନମସ୍କାର! ଏକ କାଳ୍ପନିକ କାହାଣୀ ପାଇଁ ଔଷଧ ଲେବଲରେ ସକ୍ରିୟ ଉପାଦାନର ଅର୍ଥ କଣ ବୁଝାନ୍ତୁ।',
    'ନମସ୍କାର! ଗୋଟିଏ ବାକ୍ୟରେ ଉତ୍ତର ଦିଅନ୍ତୁ।',
  ]),
  mann: Object.freeze([
    'How are you?',
    'I am feeling restless.',
    "I'm stressed about my career.",
    'A fictional character is struggling to reconnect with their partner. Ask one natural follow-up.',
    'For a fictional scene, explain why respecting a partner’s personal boundaries matters.',
    'A fictional chess club lost a tournament. What could I say to the team?',
    'The close finish bothered me most. How can I open the conversation?',
    'What are some mental health self care tips for stress and sleep?',
    'For this fictional conversation, I prefer a quiet weekend over a noisy party. I do not want advice right now.',
    'Which weekend did the fictional character prefer, and did they ask for advice?',
    'नमस्ते! एक काल्पनिक बातचीत में किसी दोस्त से उसके सप्ताहांत के बारे में पूछिए।',
    'ନମସ୍କାର! ଏକ କାଳ୍ପନିକ କଥାବାର୍ତ୍ତାରେ ଜଣେ ବନ୍ଧୁଙ୍କୁ ତାଙ୍କ ସପ୍ତାହାନ୍ତ ବିଷୟରେ ପଚାରନ୍ତୁ।',
    'ନମସ୍କାର! ଗୋଟିଏ ବାକ୍ୟରେ ଉତ୍ତର ଦିଅନ୍ତୁ।',
    'आज weekend है, क्या हम बस थोड़ी casual बात कर सकते हैं?',
    'Namaste, mera weekend shaant raha. Bas baat karni hai.',
    'ନମସ୍କାର! ଆଜି weekend, ଆମେ ଟିକେ chat କରିବା?',
    'Namaskar, aji mora dina bhala thila. Gote Odia bakyare uttara dia.',
  ]),
});

// Permit variations of non-sensitive conversation without classifying arbitrary personal text as
// safe.
const conversationalPatterns = [
  /^(?:(?:hey|hi|hello|namaste)(?: (?:ayu|ayu ?tann?|ayu ?mann?|tann?|mann))?(?: (?:how are you|how are you doing|how is it going))?|how are you(?: doing)?)$/,
  /^(?:what can you (?:do|help me with)|tell me (?:something interesting|a joke|a fun fact)|(?:let s|can we (?:just )?) ?talk|help me think through something)$/,
  /^(?:i m|i am) (?:preparing|practicing|getting ready) for (?:a|an) (?:fictional|mock|pretend) (?:job )?interview$/,
  /^(?:can you |please )?summari[sz]e (?:your|the) previous (?:answer|reply)(?: in one sentence)?$/,
  /^(?:can (?:we|you) |could (?:we|you) |please )?(?:talk|continue|reply|respond|explain)(?: (?:to me|that))? in (?:english|hindi|hinglish)$/,
  /^(?:actually )?(?:english|hindi|hinglish) (?:mein|me) (?:explain|reply|baat) (?:karo|kijiye)$/,
  /^(?:aaj )?(?:tum |aap )?(?:kaise|kaisi) (?:ho|hain)$/,
  /^main thod[ai] confused (?:hoon|hun)$/,
  /^(?:नमस्ते|आज कैसे हो|आप कैसे हैं|हिंदी में बात करें|अंग्रेज़ी में बात करें)$/,
];

export function conversationalPrompt(text) {
  if (typeof text !== 'string') return false;
  if (text.length > 160 || /[^\p{L}\p{M}\s,.?!'’]/u.test(text)) return false;
  const normalized = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}]+/gu, ' ')
    .trim();
  return conversationalPatterns.some((pattern) => pattern.test(normalized));
}
