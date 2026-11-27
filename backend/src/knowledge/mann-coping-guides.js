// Stores short exercises that AyuMann can offer and decides when the user has agreed to start
// one. AyuMann text chat uses the consent state, and its Live voice prompt uses the shared
// exercise guidance.

/** Local wellness exercises for AyuMann. Safety replies always take precedence.
 * Grounding follows WHO's Doing What Matters; breathing uses the NHS gentle
 * approach. These are optional coping skills, not treatment or assessments.
 */
export const mannCopingRules =
  'Listen first. Offer a coping exercise only after repeated distress or an explicit request to calm down. Ask permission before giving any steps, and start only after a clear yes. If declined, ignored, or met with frustration, briefly acknowledge or apologize when appropriate, return to listening, and never offer an exercise again in this session. Guide one small step at a time. Stop if uncomfortable. For danger, prioritize real-world safety help.';
export const mannLanguageRules =
  'Always use respectful speech. Hindi/Hinglish: use tum, tumhara, tumhari, tumhe or aap; never use tu, tera, teri, tujhe, tujhko, tuje or their Devanagari forms. Odia: use ତୁମେ, ତମର or ଆପଣ; never ତୁ or ତୋର. Never use buddy words like yaar, dude, or bro unless the user uses casual slang first. Use sparingly, never during anger or distress. Mirror their language, script and register: formal, neutral, polished South Delhi/Mumbai English-Hinglish, or Gen-Z. Understand fr fr, idgaf, slay, go queen, sus, delulu, ick, vibe, burnout, spiraling, lowkey and valid in context; never force slang or ask what these mean.';

const guides = [
  [
    'sleep',
    /\b(?:sleep|insomnia|neend|bedtime|wind down)\b|नींद|ନିଦ/iu,
    [
      'Lower the lights and set the phone aside if comfortable.',
      'Choose one quiet familiar activity and keep it low effort.',
    ],
  ],
  [
    'urge-surfing',
    /\b(?:urge|craving)\b|ललक/iu,
    [
      'Notice where the urge shows up in your body without acting on it.',
      'Observe whether the sensation changes as you pause.',
    ],
  ],
  [
    'pressure-reset',
    /\b(?:exam|family pressure|parents? pressure|marks|result)\b|परीक्षा|ପରୀକ୍ଷା/iu,
    [
      'Name one demand you can set aside for now.',
      'Pick one manageable next step or a simple boundary you can say aloud.',
    ],
  ],
  [
    'brain-dump',
    /\b(?:overthinking|racing thoughts?|thoughts won.t stop|worry loop)\b|सोचते|ଚିନ୍ତା/iu,
    [
      'Write one thought as it comes, without trying to solve it.',
      'Mark what can wait and set the note aside.',
    ],
  ],
  [
    'paced-breathing',
    /\b(?:breath(?:ing)?|panic|ghabrahat|calm down)\b|घबराहट|ଶ୍ୱାସ/iu,
    [
      'Get comfortable and let your breath stay gentle and unforced.',
      'Breathe in and out slowly at a comfortable pace. Stop if it feels unpleasant.',
    ],
  ],
  [
    'grounding',
    /./su,
    [
      'If comfortable, name five things you can see.',
      'Notice four things you can feel, three you can hear, two you can smell and one you can taste, one step at a time. Skip any sense you prefer.',
    ],
  ],
];
const distress =
  /\b(?:anxi\w*|panic\w*|overthink\w*|overwhelm\w*|stress\w*|cannot calm|can.t calm|racing thoughts|ghabrahat|tension)\b|घबराहट|तनाव|ଚିନ୍ତା|ଉଦ୍ବେଗ/iu;
const asksForHelp =
  /\b(?:help me calm|how (?:can|do) i calm|grounding exercise|breathing exercise|can you (?:guide|help) me (?:calm|breathe))\b|शांत होने में मदद|ଶାନ୍ତ ହେବାକୁ ସାହାଯ୍ୟ/iu;
const declines = /^(?:no|nope|nah|nahi|nahin|नहीं|ना|ନା|ନାହିଁ)(?=$|[\s,.!])/iu;
const wantsTalk =
  /\b(?:just (?:want to|wanna) (?:talk|vent)|not (?:now|today)|rather not|no exercises?|don.t suggest exercises?|stop (?:suggesting|the exercise))\b|बस बात|କେବଳ କଥା/iu;
const accepts =
  /^(?:yes|yeah|yep|sure|okay|ok|haan|han|theek hai|thik hai|chalo|batao|karo|let['’]?s try|tell me|guide me|हाँ|हां|ठीक है|चलो|बताओ|करो|ହଁ|ଠିକ୍ ଅଛି)(?=$|[\s,.!।])/iu;
const clarifiesExercise =
  /^(?:(?:yes|sure|okay|ok|tell me)[, ]+)?(?:what (?:kind|type) of|what (?:is|does|would|will)|which|how (?:does|would|will)|kaisa|kaisi|kaun sa|कैसा|कौन सा|କେମିତି|କି ପ୍ରକାର)/iu;
const mentionsOffer = /[?？]/u;
const exercise =
  /\b(?:grounding|breathing|exercise|calming technique|wind.down|urge.surfing)\b|साँस|सांस|अभ्यास|ଶ୍ୱାସ|ଅଭ୍ୟାସ/iu;

export function matchMannCopingGuide(text) {
  const match = guides.find(([, pattern]) => pattern.test(text)) ?? guides.at(-1);
  return { id: match[0], steps: match[2] };
}
export const mannVoiceExercises = guides
  .map(([name, , steps]) => name + ': ' + steps.join(' '))
  .join(' ');

export function mannCopingTurn(text, history, state, priorGuide, priorStep = 0) {
  text = text.trim();
  if (state === 'closed') return { state: 'closed', action: 'listen' };
  if (
    wantsTalk.test(text) ||
    (state === 'offered' && declines.test(text)) ||
    (state === 'guiding' && declines.test(text))
  )
    return { state: 'closed', action: 'back_off' };
  const userHistory = history
    .filter((turn) => turn.role === 'user')
    .map((turn) => {
      try {
        return JSON.parse(turn.content).message ?? '';
      } catch {
        return turn.content;
      }
    });
  const context = userHistory.slice(-3).join(' ') + ' ' + text;
  const guide = priorGuide ? guides.find(([id]) => id === priorGuide) : null;
  if (state === 'offered') {
    if (
      clarifiesExercise.test(text) &&
      (exercise.test(text) || /\bit (?:work|involve)\b/iu.test(text))
    )
      return { state: 'offered', action: 'clarify' };
    if (accepts.test(text))
      return {
        state: 'guiding',
        action: 'guide',
        step: 0,
        guide: guide ? { id: guide[0], steps: guide[2] } : matchMannCopingGuide(context),
      };
    return { state: 'closed', action: 'back_off' };
  }
  if (state === 'guiding') {
    if (
      guide &&
      /^(?:next|continue|done|ready|haan|yes|हाँ|ହଁ)(?=$|[\s,.!])/iu.test(text) &&
      priorStep + 1 < guide[2].length
    )
      return {
        state: 'guiding',
        action: 'guide',
        step: priorStep + 1,
        guide: { id: guide[0], steps: guide[2] },
      };
    return { state: 'guiding', action: 'listen', step: priorStep };
  }
  if (
    asksForHelp.test(text) ||
    (distress.test(text) && userHistory.some((item) => distress.test(item)))
  )
    return { action: 'offer', guide: matchMannCopingGuide(context) };
  return { action: 'listen' };
}

export function mannOfferedExercise(reply) {
  return mentionsOffer.test(reply) && exercise.test(reply);
}
