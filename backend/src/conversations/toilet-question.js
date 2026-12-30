// Asks "pee or potty?" when someone describes a toilet problem without saying which one. The
// conversation manager sends this fixed question before any search or model call, because the
// two point to very different illnesses.
import { unclearToiletProblem } from '../knowledge/everyday-symptom-words.js';

const questions = {
  en: {
    text: 'Sorry you are having this trouble. I want to be sure I understand you: is the problem with pee (urine) or with potty (motion)?',
    choices: ['Pee', 'Potty', 'Both'],
  },
  'hi-Latn': {
    text: 'Aapki pareshani samajh rahi hoon. Bas ek baat pakki kar loon: dikkat peshab mein hai ya potty (latrine) mein?',
    choices: ['Peshab', 'Potty', 'Dono'],
  },
  hi: {
    text: 'आपकी परेशानी समझ रही हूँ। बस एक बात पक्की कर लूँ: दिक्कत पेशाब में है या पॉटी (लैट्रिन) में?',
    choices: ['पेशाब', 'पॉटी', 'दोनों'],
  },
  mr: {
    text: 'तुमचा त्रास समजतोय. फक्त एक गोष्ट नक्की करायची आहे: त्रास लघवीचा आहे की शौचाचा?',
    choices: ['लघवी', 'शौच', 'दोन्ही'],
  },
  od: {
    text: 'ଆପଣଙ୍କ ଅସୁବିଧା ବୁଝୁଛି। ଗୋଟିଏ କଥା ଜାଣିବାକୁ ଚାହେଁ: ଅସୁବିଧା ପରିସ୍ରାରେ ନା ଝାଡ଼ାରେ?',
    choices: ['ପରିସ୍ରା', 'ଝାଡ଼ା', 'ଦୁଇଟି'],
  },
  'od-Latn': {
    text: 'Apananka asubidha bujhuchi. Gotie katha janibaku chahen: asubidha parisra re na jhada re?',
    choices: ['Parisra', 'Jhada', 'Duiti'],
  },
};
const alreadyAsked = new Set(Object.values(questions).map((row) => row.text));

/**
 * The question to send, or undefined when the meaning is clear, was already asked, or another
 * language is spoken (`toiletInstruction` then lets the model ask it).
 */
export function toiletQuestion(text, language, history = [], earlier = []) {
  const wasAsked = history.some(
    (turn) =>
      turn.role === 'assistant' &&
      [...alreadyAsked].some((question) => String(turn.content).startsWith(question)),
  );
  if (wasAsked || !unclearToiletProblem(text, earlier)) return undefined;
  return questions[language === 'hinglish' ? 'hi-Latn' : language];
}

/** Prompt line for languages without a fixed question, or when the person was not sure. */
export const toiletInstruction = (text, earlier = []) =>
  unclearToiletProblem([...earlier, text].join(' . '))
    ? '\nThe user said toilet or bathroom without saying whether it is urine or stool. Do not assume loose motions or constipation. If you have not asked yet, ask only whether it is pee or potty.'
    : '';
