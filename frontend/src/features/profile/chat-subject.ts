// Decides whose health details fit a chat message: the account owner's, a saved relative's, or
// nobody's. App.tsx asks before every AyuTann message. A wrong guess can hide an allergy, so a
// relative who is not saved, or two people at once, means no health details at all.
import type { FamilyMemberProfile, LocalProfile } from './local-profile-store';

/** A saved relative's id, `self` for the account owner, or `unknown` for anyone else. */
export type ChatSubject = { memberId: string } | 'self' | 'unknown';

// Words that always name a relative, by the relationship saved in the profile. An empty
// relationship is somebody the profile cannot hold, listed so "father in law" is not "father".
const relatives: [relationship: string, words: string][] = [
  ['', '(?:father|mother|brother|sister|son|daughter) in law|sasur|sasumaa|ससुर'],
  ['', 'parents|friend|boyfriend|girlfriend|cousin|neighbou?r|roommate|colleague|nephew|niece'],
  ['', 'mama ?ji|mami ?ji|mausa|chachi|chacha|mausi|bua|fufa|dost|दोस्त|चाचा|चाची|मौसी|बुआ|ସାଙ୍ଗ'],
  [
    'Grandfather',
    'grandfather|grandpa|dada ?ji|nana ?ji|dada|jeje ?bapa|दादा(?:जी)?|नाना(?:जी)?|ଜେଜେବାପା',
  ],
  [
    'Grandmother',
    'grandmother|grandma|granny|dadi(?: ?ji)?|nani(?: ?ji)?|jeje ?maa?|दादी(?:जी)?|नानी(?:जी)?|ଜେଜେମା',
  ],
  [
    'Father',
    'father|dad|daddy|papa(?: ?ji)?|pappa|pita(?: ?ji)?|abbu|abba|baba|bapa|पापा|पिता(?: ?जी)?|बाबा|अब्बू|ବାପା',
  ],
  [
    'Mother',
    'mother|mom|mum|mummy|mommy|maa|mata(?: ?ji)?|amma|ammi|bou|माँ|मां|मम्मी|माता(?: ?जी)?|अम्मी|ବୋଉ|ମାଆ',
  ],
  ['Husband', 'husband|hubby|pati ?dev|पति|ସ୍ୱାମୀ'],
  ['Wife', 'wife|biwi|biwi ?ji|patni|पत्नी|बीवी|ସ୍ତ୍ରୀ'],
  ['Brother', 'brother|ଭାଇ'],
  ['Sister', 'sister|behe?n|bahan|bhauni|बहन|ଭଉଣୀ'],
  ['Son', 'son|बेटे|बेटा|ପୁଅ'],
  ['Daughter', 'daughter|beti|बेटी|jhia|ଝିଅ'],
  ['Uncle', 'uncle'],
  ['Aunt', 'aunt|aunty|auntie'],
];
// Words that also mean something else ("bhai" is a way to address anyone, "pati" is mouth in
// Odia, "baby" can be unborn), so they need "my" before them or a Hindi ending after them.
const ambiguousRelatives: [relationship: string, words: string][] = [
  ['Father', 'pa|बाप|baap'],
  ['Mother', 'ma|mama|ମା'],
  ['Husband', 'pati(?! re(?: |$))'],
  ['Brother', 'bhai(?:ya)?|bro|भाई|भैया'],
  ['Sister', 'didi|sis|दीदी'],
  ['Son', 'bet[ae]|pua'],
  ['Child', 'child|children|kids?|baby|toddler|bach?ch[aei]|बच्च[ाेी]|pila|ପିଲା'],
  ['Grandfather', 'nana|aja'],
  ['Parent', 'parent'],
  ['Spouse', 'spouse|partner'],
  ['Sibling', 'sibling'],
];
const mine = 'my|our|mer[aei]|ham[ae]r[aei]|apn[aei]|mo|ama|मेर[ाेी]|हमार[ाेी]|अपन[ाेी]|ମୋ|ଆମ';
const ending = 'ko|ka|ki|ke|ne|se|को|का|की|के|ने|से';
// Odia joins its endings to the word: ବାପାଙ୍କୁ, bapanku.
const joined = '(?:s|ଙ୍କ[\\u0b00-\\u0b7f]*|ର|କୁ|nka\\p{L}*|nku|ra|ku)?';

const word = (pattern: string) => `(?<=^| )(?:${pattern})(?= |$)`;
const has = (text: string, pattern: string) => new RegExp(word(pattern), 'u').test(text);

const otherPerson =
  'him|her|his|hers|them|their|un(?:he|hen|ko|ka|ki|ke|se)|us(?:ko|ka|ki|ke|se)|isko|उन्हें|उनको|उनक[ाेी]|उसको|उसक[ाेी]|उसे|tanku|tankara?|ତାଙ୍କ[\\u0b00-\\u0b7f]*';
const someone = `${otherPerson}|he|she|they|hes|shes|theyre|ସେ`;

// "Tell me", "what should I do" and "I am worried" can be said about anyone.
const notAPatient =
  '(?:\\S+ ){0,3}?(?:bat[ao]\\p{L}*|samjh?\\p{L}*|lagta|laga|pata|karn[aei]|den[aei]|chinta|darr?|tension|बता\\p{L}*\\p{M}*|समझ\\p{L}*\\p{M}*|लगता|पता|करना|देना|चिंता|डर|kuha\\p{L}*|କୁହ\\p{L}*\\p{M}*)';
const self = [
  `(?:mujh(?:e|ko)|muje|mere ?ko|mote|मुझे|मुझको|ମୋତେ)(?! ${notAPatient}(?: |$))`,
  '(?:mera|meri|mere|mora|मेरा|मेरी|मेरे|ମୋର|ମୋ)(?! (?:sawal|ghar|matlab|hisab|paas|liye bata\\p{L}*|सवाल|मतलब|हिसाब|पास)(?: |$))',
  'mo(?= (?!prasna)\\S)',
  '(?:main|mai|mein|मैं|mu|ମୁଁ) (?:\\S+ ){0,4}?(?:le|lu|loon|lun|kha|khau|pi|piu|ले|लूं|लूँ|खा|पी|nei|khai|ନେଇ|ଖାଇ)',
  '(?:main|mu|मैं|ମୁଁ) (?:\\S+ ){0,2}?(?:bimaa?r|beemar|asustha|theek nahi|thik nahi|बीमार|ठीक नहीं|ଅସୁସ୍ଥ)',
  'my(?! (?:question|doubt|concern|worry|point|doctor|phone|english|message|report says)(?: |$))',
  'myself|about me|for me|me too|and me|gave me|given me|told me to take|mujhe bhi|khud',
  'i (?:also )?(?:have|had|got)(?! (?:to|a question|a doubt|given|told|one|another|asked|the report|noticed|heard|read|no idea)(?: |$))',
  '(?:i am|im)(?! (?:\\S+ )?(?:worried|giving|asking|scared|confused|afraid|sure|sorry|talking|concerned|taking care|here|back|ok)(?: |$))',
  'ive (?:been|had|got)|i (?:feel|felt|took|take|ate|vomited|fell|cant|cannot) (?!understand|give|tell)\\S+|i feel',
  'am i|will i',
].join('|');
// On its own this may mean medicine for the person writing or for somebody else.
const mayI = '(?:can|could|should|may) i (?:also |still |safely )?(?:take|eat|drink|use|have|get)';

const plain = (text: string) =>
  text
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/['’]s(?=\P{L}|$)/gu, ' ')
    .replace(/['’\u200c\u200d]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

/** Every relative the message mentions, as the relationships saved in the profile. */
function mentioned(text: string, names: string[]) {
  const found = new Set<string>();
  let rest = text;
  const take = (relationship: string, pattern: string) => {
    const next = rest.replace(new RegExp(pattern, 'gu'), ' . ');
    if (next !== rest) found.add(relationship);
    rest = next.replace(/ +/g, ' ');
  };
  for (const name of names) rest = rest.replace(new RegExp(word(name), 'gu'), '.');
  for (const [relationship, words] of relatives) take(relationship, word(`(?:${words})${joined}`));
  const unborn = /\b(?:pregnan\w*|breast ?feed\w*)\b/u.test(text);
  for (const [relationship, words] of ambiguousRelatives) {
    if (relationship === 'Child' && unborn) continue;
    take(relationship, `(?<=(?:^| )(?:${mine}) (?:\\S+ )?)(?:${words})${joined}(?= |$)`);
    take(relationship, word(`(?:${words}) (?:${ending})`));
  }
  return { found, rest };
}

// "Child" also fits a saved son or daughter, and the other way round for "Parent" and so on.
const wider: Record<string, string[]> = {
  Child: ['Son', 'Daughter'],
  Parent: ['Father', 'Mother'],
  Grandparent: ['Grandfather', 'Grandmother'],
  Sibling: ['Brother', 'Sister'],
  Spouse: ['Husband', 'Wife'],
};
const fits = (member: FamilyMemberProfile, relationship: string) =>
  member.relationship === relationship ||
  Boolean(wider[relationship]?.includes(member.relationship)) ||
  Boolean(wider[member.relationship]?.includes(relationship));

/** `previous` is who the last message was about; short follow-ups stay with that person. */
export function chatSubject(
  profile: LocalProfile,
  message: string,
  previous: ChatSubject = 'self',
): ChatSubject {
  const text = plain(message);
  const byName = profile.familyMembers.filter((member) => {
    const name = plain(member.name);
    const first = name.split(' ')[0];
    return (name && has(text, name)) || (first.length >= 3 && has(text, first));
  });
  const { found, rest } = mentioned(
    text,
    byName.flatMap((member) => [plain(member.name), plain(member.name).split(' ')[0]]),
  );
  if (found.size || byName.length) {
    // "Papa is fine now, mujhe bukhar hai": what follows the last relative decides.
    const after = rest.slice(rest.lastIndexOf('.') + 1).trim();
    if (!has(after, otherPerson)) {
      if (has(after, self)) return 'self';
      if (has(after, mayI)) return has(after, 'too|also|as well|bhi') ? 'self' : 'unknown';
    }
    const members = new Set(byName);
    for (const relationship of found) {
      const matches = profile.familyMembers.filter((member) => fits(member, relationship));
      // "My brother Amit": the name already says which one.
      const named = matches.filter((member) => byName.includes(member));
      if (named.length) continue;
      if (matches.length !== 1) return 'unknown';
      members.add(matches[0]);
    }
    return members.size === 1 ? { memberId: [...members][0].id } : 'unknown';
  }
  if (has(text, otherPerson)) return previous === 'self' ? 'unknown' : previous;
  if (has(text, `${self}|${mayI}`)) return 'self';
  if (previous === 'self' && has(text, someone)) return 'unknown';
  return previous;
}
