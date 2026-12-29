// Recognizes messages that are only small talk, so AyuTann can answer "hi" or "ok thanks"
// without searching the medical library. The whole message must match the agreed list: one
// extra word ("hi, I have fever") and it is searched as usual.

const phrases = (list) => list.join('|').replaceAll(' ', '\\s+');

const social = phrases([
  // Hello
  'hi+|hello+|hey+|namaste|namaskar|namaskaram|नमस्ते|नमस्कार|ନମସ୍ତେ|ନମସ୍କାର',
  // Time of day
  '(?:good|gud) (?:morning|afternoon|evening|night)|shubh (?:ratri|prabhat)|शुभ (?:रात्रि|प्रभात)|ଶୁଭ ରାତ୍ରି',
  // Thanks
  '(?:thanks|thank (?:you|u)|thx|thnx)(?: (?:so|very) much| a lot)?',
  '(?:bahut )?(?:dhanyavaa?d|dhanyabaa?d|shukriya)|(?:बहुत )?(?:धन्यवाद|शुक्रिया)|ଧନ୍ୟବାଦ',
  // Goodbye
  '(?:bye )?bye|see (?:you|u)(?: (?:later|soon))?|take care|alvida|अलविदा',
  // Chit-chat
  'how (?:are|r) (?:you|u)|(?:aap |tum )?kais[ei] (?:ho|hain?)|(?:आप |तुम )?कैस[ेी] (?:हो|हैं)|kemiti achh?a(?:nti)?|କେମିତି ଅଛ(?:ନ୍ତି)?',
]);

// These can also answer a question ("Is it on the right side?" "Hmm"), so they count as small
// talk only when the assistant's last message asked nothing.
const agreement = phrases([
  'ok+|okay|th?eek hai|thik hai|ठीक है|ach?cha|achh?a|अच्छा|hm+',
  'nice|great|very good|(?:bahut )?badh?iya|(?:बहुत )?बढ़िया',
  'friendlyemoji',
]);

const address = 'ayu|ayutann|ayumitra|doctor|doc|dr|sir|madam|maam|ji|जी';
const wholly = (list) =>
  new RegExp(`^(?:(?:${address})\\s+)*(?:${list})(?:\\s+(?:${list}|${address}))*$`, 'u');
const anySocial = new RegExp(`(?:^|\\s)(?:${social})(?=\\s|$)`, 'u');
const allSmallTalk = wholly(`${social}|${agreement}`);

/**
 * True when nothing in the message needs the medical library.
 * `lastReply` is the assistant's previous message, or '' at the start of a chat.
 */
export function isSmallTalk(text, lastReply = '') {
  const plain = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/(?:👍|👌|🙏|😊|🙂|😀|😄|👋)[\u{1f3fb}-\u{1f3ff}\ufe0f]*/gu, ' friendlyemoji ')
    .replace(/['’]/gu, '')
    .replace(/\p{P}+/gu, ' ')
    .trim();
  // "hiiii" and "goood": try stretched letters both single and double.
  const matched = ['$1', '$1$1']
    .map((letters) => plain.replace(/(\p{L})\1{2,}/gu, letters))
    .find((words) => allSmallTalk.test(words));
  if (!matched) return false;
  if (anySocial.test(matched)) return true;
  // "Theek hai?" asks whether something is fine; "theek hai" after a statement just agrees.
  return !/[?？]/u.test(text) && !/[?？]/u.test(lastReply);
}
