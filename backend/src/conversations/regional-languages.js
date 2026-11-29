// Keeps regional language names and speech tags consistent for both assistants.
// Speech hints guide the reply; they never replace the user's original transcript.
export const regionalNames = {
  en: 'English', hi: 'Hindi', od: 'Odia', bn: 'Bengali', ta: 'Tamil', te: 'Telugu',
  mr: 'Marathi', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi',
};
export const regionalCodes = Object.keys(regionalNames).map((code) => code + '-IN');
export const conversationLanguages = [
  'auto', ...Object.keys(regionalNames), 'hinglish', 'hi-Latn', 'od-Latn', ...regionalCodes,
];
export function canonicalLanguage(code) {
  return regionalCodes.includes(code) ? code.slice(0, -3) : code;
}
export function regionalScript(text) {
  for (const [language, pattern] of [
    ['od', /\p{Script=Oriya}/u], ['bn', /\p{Script=Bengali}/u],
    ['ta', /\p{Script=Tamil}/u], ['te', /\p{Script=Telugu}/u],
    ['gu', /\p{Script=Gujarati}/u], ['kn', /\p{Script=Kannada}/u],
    ['ml', /\p{Script=Malayalam}/u], ['pa', /\p{Script=Gurmukhi}/u],
  ]) if (pattern.test(text)) return language;
}

export const regionalReplyScripts = {
  en: /\p{Script=Latin}/u, hi: /\p{Script=Devanagari}/u, mr: /\p{Script=Devanagari}/u,
  od: /\p{Script=Oriya}/u, bn: /\p{Script=Bengali}/u, ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u, gu: /\p{Script=Gujarati}/u, kn: /\p{Script=Kannada}/u,
  ml: /\p{Script=Malayalam}/u, pa: /\p{Script=Gurmukhi}/u,
};
