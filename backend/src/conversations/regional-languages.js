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

// Recover Odia and Hindi from speech that the provider labeled English or unknown.
export function indicativeSpeechCode(text, hint) {
  if (/\p{Script=Oriya}/u.test(text)) return 'od-IN';
  if (/\p{Script=Devanagari}/u.test(text)) return hint === 'mr-IN' ? hint : 'hi-IN';
  if (regionalScript(text)) return;
  if (/\b(?:khaila|bele|banti|au|deha|laguni|heithaipare|paani|piuchi|dina|khaini|mun|semane|sodili|asileni|chaadidele|jinsa|anibaku|jaithili|dekhili|thileni|padi|thilaa|nuskha|batantu|luvan|luna|kichi|ebe|emiti|peta|sangare|katuchi|hata|tuma|apana|mora|petare|poda|heuchi|tanti|shukhila|laguchi|kana|heithiba|bheta|bhala|munda|bindhuchi|karibi|kasta|aaji|aji|tike|tikie|asubidha|bujhiparuni|mundabindha|jhadapada|parisra|poduchi)\b/iu.test(text)) return 'od-IN';
  if (/\b(?:jara|thanda)\b/iu.test(text) && !/\b(?:batao|nahi|hai|ho|raha|rahi|mein|kya|tum|aap|mujhe)\b/iu.test(text)) return 'od-IN';
  if (/\b(?:sakahaari|shakahari|khana|bol|kaun|konsa|kaunsa|wala|wali|wale|bataiye|bataye|aur|rhi|han|haan|ji|accha|acha|theek|thik|sharir|sardi|khansi|gala|pareshan|kapde|fek|fenk|ho|tum|aap|nahi|nhi|aisa|kuch|khaya|thoda|pet|mein|jalan|raha|rahi|hai|hain|mujhe|mera|meri|yaar|kya|kaise|bahut|bohot|dard|bukhar|ulti|goli|dawa|kyun|kyunki|lekin|phir|bhi|jara|batao)\b/iu.test(text)) return 'hi-IN';
}

// Converts Roman spellings locally when the optional provider conversion is unavailable.
// This phonetic fallback preserves numbers, punctuation and common medicine brands.
export function romanToNative(text, code) {
  if (!['od-IN', 'hi-IN'].includes(code)) return text;
  const vowels = { aa:['आ','ा'], ai:['ऐ','ै'], au:['औ','ौ'], ee:['ई','ी'], oo:['ऊ','ू'], a:['अ',''], i:['इ','ि'], u:['उ','ु'], e:['ए','े'], o:['ओ','ो'] };
  const consonants = { kh:'ख', gh:'घ', chh:'छ', ch:'च', jh:'झ', th:'थ', dh:'ध', ph:'फ', bh:'भ', sh:'श', k:'क', g:'ग', c:'च', j:'ज', t:'त', d:'द', n:'न', p:'प', b:'ब', m:'म', y:'य', r:'र', l:'ल', v:'व', w:'व', s:'स', h:'ह', f:'फ', z:'ज', q:'क', x:'क्स' };
  const dictionary = { mujhe:'मुझे', thoda:'थोड़ा', hai:'है', nahi:'नहीं', mein:'में', haan:'हाँ' };
  const odia = { aji:'ଆଜି', aaji:'ଆଜି', heuchi:'ହେଉଛି', tike:'ଟିକେ', ebe:'ଏବେ', mora:'ମୋର', bhala:'ଭଲ', kichi:'କିଛି', laguchi:'ଲାଗୁଛି' };
  return text.replace(/[a-z]+/gi, (word) => {
    if (/^(?:pan|dolo|crocin|paracetamol|combiflam)$/i.test(word) || word === 'D') return word;
    if (code === 'od-IN' && odia[word.toLowerCase()]) return odia[word.toLowerCase()];
    let source = word.toLowerCase(), result = '', consonant = false;
    if (dictionary[source]) result = dictionary[source];
    else while (source) {
      const vowel = Object.keys(vowels).find(key => source.startsWith(key));
      if (vowel) {
        result += vowels[vowel][consonant ? 1 : 0]; consonant = false; source = source.slice(vowel.length); continue;
      }
      const key = Object.keys(consonants).find(key => source.startsWith(key));
      if (key) {
        if (consonant) result += '्';
        result += consonants[key]; consonant = true; source = source.slice(key.length);
      } else { result += 'अ'; source = source.slice(1); consonant = false; }
    }
    return code === 'od-IN' ? [...result].map(letter => {
      const point = letter.codePointAt(0);
      return point >= 0x0900 && point <= 0x095f ? String.fromCodePoint(point + 0x200) : letter;
    }).join('') : result;
  });
}
