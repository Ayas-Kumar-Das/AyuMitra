// Keeps regional language names and speech tags consistent for both assistants.
// Speech hints guide the reply; they never replace the user's original transcript.
export const regionalNames = {
  en: 'English',
  hi: 'Hindi',
  od: 'Odia',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
  gu: 'Gujarati',
  kn: 'Kannada',
  ml: 'Malayalam',
  pa: 'Punjabi',
};
export const regionalCodes = Object.keys(regionalNames).map((code) => code + '-IN');
// Every regional language can also arrive typed in English letters ('ta-Latn' is Tamil typed
// like "enakku kaichal irukku"); replies then use English letters too.
export const romanizedCodes = Object.keys(regionalNames)
  .filter((code) => code !== 'en')
  .map((code) => code + '-Latn');
export const conversationLanguages = [
  'auto',
  ...Object.keys(regionalNames),
  'hinglish',
  ...romanizedCodes,
  ...regionalCodes,
];
export function canonicalLanguage(code) {
  return regionalCodes.includes(code) ? code.slice(0, -3) : code;
}
export function regionalScript(text) {
  for (const [language, pattern] of [
    ['od', /\p{Script=Oriya}/u],
    ['bn', /\p{Script=Bengali}/u],
    ['ta', /\p{Script=Tamil}/u],
    ['te', /\p{Script=Telugu}/u],
    ['gu', /\p{Script=Gujarati}/u],
    ['kn', /\p{Script=Kannada}/u],
    ['ml', /\p{Script=Malayalam}/u],
    ['pa', /\p{Script=Gurmukhi}/u],
  ])
    if (pattern.test(text)) return language;
}

export const regionalReplyScripts = {
  en: /\p{Script=Latin}/u,
  hi: /\p{Script=Devanagari}/u,
  mr: /\p{Script=Devanagari}/u,
  od: /\p{Script=Oriya}/u,
  bn: /\p{Script=Bengali}/u,
  ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u,
  gu: /\p{Script=Gujarati}/u,
  kn: /\p{Script=Kannada}/u,
  ml: /\p{Script=Malayalam}/u,
  pa: /\p{Script=Gurmukhi}/u,
};

// Recover Odia and Hindi from speech that the provider labeled English or unknown.
export function indicativeSpeechCode(text, hint) {
  if (/\p{Script=Oriya}/u.test(text)) return 'od-IN';
  if (/\p{Script=Devanagari}/u.test(text)) return hint === 'mr-IN' ? hint : 'hi-IN';
  if (regionalScript(text)) return;
  if (
    /\b(?:khaila|bele|banti|sabu|chalichi|dinaru|ghara|karibaku|tame|tume|kahila|seita|pacharuchi|asibe|heiba|kemiti|tahele|jauchi|thika|deha|laguni|heithaipare|paani|piuchi|dina|khaini|mun|semane|sodili|asileni|chaadidele|jinsa|anibaku|jaithili|dekhili|thileni|padi|thilaa|batantu|luvan|luna|kichi|ebe|emiti|peta|sangare|katuchi|hata|tuma|apana|mora|petare|poda|heuchi|tanti|shukhila|laguchi|kana|heithiba|bheta|bhala|munda|bindhuchi|karibi|kasta|aaji|aji|tike|tikie|asubidha|bujhiparuni|mundabindha|jhadapada|parisra|poduchi|kuhantu|kuha|kuhibe|kahantu|achhi|achi|mu|mote|mate|tumaku|tamaku|kain|kahinki|kouthi|ketebele|kete|sakalu|sakhalu|kali|ratiru|dinu|hela|heba|hauchi|karuchi|jibaku|chahunchi|iccha|ichha|chhada|chaada|chhadi|tanka|tanku|mane|lagila|asuchi|kahuchi|byatha|jwara|paruni|hauni|heuni|kahibi|janichi|janini|khusi|dukhi)\b/iu.test(
      text,
    )
  )
    return 'od-IN';
  // Shared words like "na", "bhi" and "thik" cannot identify Odia on their own.
  // Weigh them alongside Odia cues before falling through to Hindi.
  const odiaCue = /\b(?:au|kn)\b/iu.test(text);
  const sharedCue = /\b(?:bhi|naa?|samasya|dekha|thik|nuskha|jara|thanda)\b/iu.test(text);
  const hindiCue =
    /\b(?:batao|nahi|hai|ho|raha|rahi|mein|kya|tum|aap|mujhe|unko|inhe|unhe)\b/iu.test(text);
  if (!hindiCue && (odiaCue || (sharedCue && hint === 'od-IN'))) return 'od-IN';
  if (/\b(?:jara|thanda)\b/iu.test(text) && !hindiCue) return 'od-IN';
  if (
    /\b(?:ke|ki|ka|se|ko|paas|jana|chahiye|karo|kar|gaya|gayi|tha|thi|kal|sakta|sakti|wo|woh|yeh|hum|tumhe|aapko|mujhko|toh|neend|sar|karu|samajh|samjhao|samjha|baat|chalo|bina|marzi|kisi|tareeqa|tarika|hone|karna|karne|paet|zyada|jaldi|abhi|iske|iska|iski|baare|mai|btao|koi|aise|waise|unki|unke|dikha|dekho|pehle|baad|rha|rhe|hu|hoon|sakahaari|shakahari|khana|bol|kaun|konsa|kaunsa|wala|wali|wale|bataiye|bataye|aur|rhi|han|haan|ji|accha|acha|theek|thik|sharir|sardi|khansi|gala|pareshan|kapde|fek|fenk|ho|tum|aap|nahi|nhi|aisa|kuch|khaya|thoda|pet|mein|jalan|raha|rahi|hai|hain|mujhe|mera|meri|yaar|kya|kaise|bahut|bohot|dard|bukhar|ulti|goli|dawa|kyun|kyunki|lekin|phir|bhi|jara|batao|unko|inhe|unhe|ilaj|kab|khudko|hoga)\b/iu.test(
      text,
    )
  )
    return 'hi-IN';
}
