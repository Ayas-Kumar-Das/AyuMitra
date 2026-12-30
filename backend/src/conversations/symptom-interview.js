// Guides AyuTann through one health problem: one easy question at a time, usually three or four
// in all, then a short final answer in five labelled parts. It also reads the tap-to-answer
// choices the model offers with a question. The conversation manager uses it on every turn.
import { containsIdentifiers } from '../ai/attachment-redaction.js';
import { hasBlockedReplyContent } from './reply-validation.js';

/** Questions to aim for. People describe things differently, so this is a target, not a limit. */
const questionTarget = 4;
/** After this many questions it stops asking and says which cause fits best so far. */
const questionCeiling = 7;

// What it looks like, what to do now, when to see a doctor, which test, which doctor.
const finalLabels = {
  en: ['What it looks like', 'What to do now', 'See a doctor if', 'Which test', 'Which doctor'],
  'hi-Latn': [
    'Kya lag raha hai',
    'Abhi kya karein',
    'Doctor ko kab dikhayein',
    'Kaun sa test',
    'Kaun se doctor',
  ],
  hi: ['क्या लग रहा है', 'अभी क्या करें', 'डॉक्टर को कब दिखाएँ', 'कौन सा टेस्ट', 'कौन से डॉक्टर'],
  mr: ['काय वाटतंय', 'आता काय करावं', 'डॉक्टरांना कधी दाखवावं', 'कोणती टेस्ट', 'कोणते डॉक्टर'],
  od: ['କ’ଣ ଲାଗୁଛି', 'ଏବେ କ’ଣ କରିବେ', 'ଡାକ୍ତରଙ୍କୁ କେବେ ଦେଖାଇବେ', 'କେଉଁ ଟେଷ୍ଟ', 'କେଉଁ ଡାକ୍ତର'],
  'od-Latn': [
    'Kana laguchi',
    'Ebe kana karibe',
    'Daktar nku kebe dekhaibe',
    'Keun test',
    'Keun daktar',
  ],
};
const notSure = {
  en: 'Not sure',
  'hi-Latn': 'Pata nahi',
  hi: 'पता नहीं',
  mr: 'माहीत नाही',
  od: 'ଜାଣିନି',
  'od-Latn': 'Jani nahi',
};
const styleOf = (language) => (language === 'hinglish' ? 'hi-Latn' : language);

const choicesTag = /\s*\[choices:\s*([^\]]*)\]\s*/giu;
/** Structured form of the tap-to-answer choices. */
export const choicesJsonSchema = {
  type: 'array',
  maxItems: 4,
  items: { type: 'string' },
  description:
    'Two to four very short answers the user can tap for the question in answer, in the same language and script, each under 5 words, for example Burning, Pricking, Heavy. Do not add a not-sure option. [] when answer asks nothing.',
};
/** Writes structured choices as the hidden tag, so both reply formats are read the same way. */
export const choicesAsTag = (choices) =>
  Array.isArray(choices) && choices.length
    ? ' [choices: ' + choices.map((row) => String(row).replace(/[[\]|]/gu, ' ')).join(' | ') + ']'
    : '';

/** Removes the hidden choices from a reply. They are kept only beside an actual question. */
export function takeChoices(reply, language) {
  let found = [];
  const text = String(reply ?? '')
    .replace(choicesTag, (_, list) => {
      found = list.split('|');
      return ' ';
    })
    // A reply cut off at its length limit can end inside the tag.
    .replace(/\s*\[choices:[^\]]*$/iu, '')
    .trim();
  const unsure =
    /^(?:not sure|don['’]?t know|pata nahi|पता नहीं|माह[ीि]त नाही|ଜାଣିନି|jani ?nahi|jani ?ni)$/iu;
  const choices = [
    ...new Set(
      found.map((row) =>
        row
          .replace(/\s+/gu, ' ')
          .trim()
          .replace(/[.,;]$/u, ''),
      ),
    ),
  ]
    .filter(
      (row) =>
        row &&
        [...row].length <= 40 &&
        !unsure.test(row) &&
        !containsIdentifiers(row) &&
        !hasBlockedReplyContent(row),
    )
    .slice(0, 4);
  if (choices.length < 2 || !text.includes('?')) return { text };
  return { text, choices: [...choices, notSure[styleOf(language)] ?? notSure.en] };
}

/** Puts the known headings in bold on their own lines when the model forgot to. */
export function tidyFinalAnswer(text, language) {
  const labels = finalLabels[styleOf(language)] ?? finalLabels.en;
  const escaped = labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
  const heading = new RegExp(
    '[ \\t]*\\n*[ \\t]*(?:#{1,4} *)?(?:\\*\\*)?(?<![\\p{L}\\p{M}])(' +
      escaped.join('|') +
      ')(?:\\*\\*)? ?:(?:\\*\\*)?\\s*',
    'gu',
  );
  if ([...String(text).matchAll(heading)].length < 3) return text;
  return String(text)
    .replace(heading, (_, label) => '\n\n**' + label + ':** ')
    .trim();
}
const isFinalAnswer = (text) => (String(text).match(/^\*\*[^*\n]{2,60}:\*\*/gmu) ?? []).length >= 3;

/** Where this problem stands: what was already asked, and whether it was already answered. */
export function interviewProgress(history = []) {
  let asked = [];
  let answered = false;
  for (const turn of history) {
    if (turn.role !== 'assistant') continue;
    const text = String(turn.content).replace(/\s*\[[^\]]*\]/gu, '');
    if (isFinalAnswer(text)) {
      asked = [];
      answered = true;
      continue;
    }
    const question = text
      .split(/(?<=[.!?।])\s+|\n+/u)
      .filter((part) => part.trim().endsWith('?'))
      .at(-1);
    if (question) asked.push(question.trim().slice(0, 160));
  }
  return { asked, answered };
}

/** Tells the model what this turn should do: ask one more easy question, or finish. */
export function interviewInstruction({ asked, answered }, { language, spoken, serious } = {}) {
  const labels = finalLabels[styleOf(language)];
  const finish = spoken
    ? 'a final answer in a few short spoken sentences: what it most likely is and why, what to do now, when to see a doctor and which kind, and last the test that would help, if any'
    : 'the final answer: exactly five parts, each on its own line starting with its heading in bold, one or two short sentences each: ' +
      (labels ?? finalLabels.en).map((label) => '**' + label + ':**').join(' ') +
      (labels ? '' : ' (headings translated into the reply language)') +
      '. Part 1 names the everyday cause that explains the most signs, best-ranked in your causes, with only signs the user actually said, then what else it could be; never choose a disease just because a guideline mentions it; the records cover only some illnesses. Part 2 gives simple home care and, if useful, the type of medicine to ask a chemist about, never a medicine name. Only if they said they take a medicine that may be the cause, such as a painkiller with stomach burning, say to ask the doctor or chemist before taking any more of it; otherwise do not mention their medicines. Part 3 gives plain signs and a time limit, including what needs hospital today; for stomach pain or burning always name blood in vomit and black stool. Part 4 explains the useful test from the checked list below in two to four short sentences; if no list is given or none fits, it says no test is needed now. Part 5 names the kind of doctor in plain words, or says none is needed yet. No question and no choices with it';
  const repeats = asked.length
    ? ' You already asked: ' +
      JSON.stringify(asked.slice(-8)) +
      '. Never ask about the same sign again, even in other words. If they were not sure, move on to a different sign they can easily notice.'
    : '';
  // Someone who needs a hospital now must not be kept chatting.
  if (serious)
    return (
      (repeats ? '\n' + repeats.trim() : '') +
      (asked.length >= 2
        ? ' You have asked enough. Ask nothing more and offer no choices. In two or three short sentences tell them kindly to go to the hospital now and what to take along.'
        : '')
    );
  const vague =
    ' If their reply was vague, unsure or off the point, do not guess: ask about something easy to notice, such as what it feels like, when it gets worse or what they were doing.';
  const step =
    asked.length >= questionCeiling
      ? 'You have asked enough. Give ' + finish + ', and say honestly that it is not fully clear.'
      : asked.length >= questionTarget - 1
        ? 'You have asked ' +
          asked.length +
          ' questions. If one cause now fits clearly better than the rest, stop asking and give ' +
          finish +
          '. Only if two causes still fit about equally, name both, say which is ahead, and ask the one question that separates them.' +
          vague
        : (asked.length < 2
            ? 'If the user has already said where it is, how it feels, how long it has lasted and what makes it worse, give '
            : 'If the cause is already clear, or the next answer would not change the advice, give ') +
          finish +
          '. Otherwise say what fits best so far and why, then ask exactly one short question, the one whose answer separates the likely causes most.' +
          vague;
  return (
    '\nFor a described health problem, this turn: if any sign needs a hospital now, say that first in two or three sentences, ask at most one question and skip the rest. Otherwise ' +
    (answered && !asked.length
      ? 'you already gave the final answer with its headings; never write those headings or repeat that advice again for this problem. Reply in two to four short sentences. If the newest message changes the most likely cause or how urgent it is, say what changes, what it most likely is now and what to do. If it only adds to the same picture, say what it adds and the one thing to do about it. Ask one question only if it is truly unclear now. Thanks or a side question gets a short normal reply.'
      : step) +
    repeats +
    ' Ignore this for greetings, general knowledge, medicine or report questions, and start fresh for a different problem.'
  );
}
