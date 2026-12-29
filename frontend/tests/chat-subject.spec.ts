// The agreed list of whose health details AyuTann may use for each message.
import { test, expect } from '@playwright/test';
import { chatSubject, type ChatSubject } from '../src/features/profile/chat-subject';
import type { LocalProfile } from '../src/features/profile/local-profile-store';

const member = (id: string, name: string, relationship: string) => ({ id, name, relationship });
const profile = {
  familyMembers: [member('f', 'Ramesh Das', 'Father'), member('s', 'Rohan', 'Son')],
} as unknown as LocalProfile;
const papa: ChatSubject = { memberId: 'f' };
const show = (subject: ChatSubject) =>
  typeof subject === 'object' ? { f: 'papa', s: 'son' }[subject.memberId] : subject;
const check = (previous: ChatSubject, expected: string, messages: string[]) => {
  for (const text of messages)
    expect.soft(show(chatSubject(profile, text, previous)), text).toBe(expected);
};

test('talking about yourself after papa switches back to you', () => {
  check(papa, 'self', [
    'mujhe sir dard hai',
    'mujhe doctor ne Augmentin di hai, kya main le sakta hoon?',
    'my stomach hurts',
    'what about me, can I take Combiflam?',
    'mera pet dard kar raha hai',
    'ab meri baat karo',
    'I have fever',
    'papa theek hai ab, mujhe bukhar hai',
    'papa is fine now. my head hurts',
    'forget papa, I have a headache',
    'Ramesh is fine, I have fever',
    'meri maa theek hai, mujhe bukhar hai',
    'papa ko khansi hai aur mujhe bhi khansi hai',
    'he is fine now, I have a headache',
    'is Combiflam safe for me?',
    'main theek nahi hoon',
    'mu asustha',
    "I've been coughing",
    'I am allergic to penicillin?',
    'I feel dizzy',
    'can I take Combiflam?',
    'mujhe bhi khansi hai',
    'papa ko sugar hai, kya mujhe bhi ho sakta hai?',
    'my father has diabetes, am I at risk?',
    'my father has diabetes, can I get it too?',
    'मुझे सिर दर्द है',
    'मेरा पेट दर्द कर रहा है',
    'क्या मैं यह दवा ले सकता हूँ',
    'ମୋତେ ଜ୍ୱର ହେଉଛି',
    'ମୋର ମୁଣ୍ଡ ବିନ୍ଧୁଛି',
    'mote jwara heuchi',
    'mo munda bindhuchi',
    'bhai mujhe bukhar hai',
    'mo pati re gha heichi',
    'doctor gave me Augmentin, he said it is fine',
  ]);
});

test('short follow-ups and general questions stay with papa', () => {
  check(papa, 'papa', [
    'since Monday, at night',
    'yes',
    'unko saans lene me takleef hai',
    'he also has fever',
    'can I give him Combiflam?',
    'should I take him to hospital?',
    'mujhe batao kya karna chahiye',
    'mujhe kya karna chahiye',
    'what should I do?',
    'I am worried',
    'I have a question',
    'I got the report today',
    'I have given Dolo',
    'main bahut pareshan hoon',
    'he is 72',
    'saans nahi aa rahi',
    'उनको खांसी भी है',
    'ତାଙ୍କୁ କାଶ ବି ହେଉଛି',
  ]);
});

test('every everyday word for father or a saved name finds papa', () => {
  for (const previous of ['self', { memberId: 's' }] as ChatSubject[])
    check(previous, 'papa', [
      'papa ko khansi hai',
      'mere pitaji ko bukhar hai',
      'mere pita ji ko bukhar hai',
      'my father has fever',
      "my dad's knee hurts, can he take Combiflam?",
      'baba ko bukhar hai',
      'mo bapa nku jwara',
      'mo bapanku jwara heuchi',
      'पापा को बुखार है',
      'मेरे पिताजी को बुखार है',
      'ମୋ ବାପାଙ୍କୁ ଜ୍ୱର',
      'Ramesh has a cough',
      'papa ko khansi hai, mujhe batao kya karu',
      'My father is ill, should I take him to hospital?',
    ]);
  check('self', 'son', ['my son has fever', 'mere bete ko bukhar hai', 'my child has a rash']);
});

test('someone who is not saved, or two people at once, gets nobody’s details', () => {
  for (const previous of ['self', papa] as ChatSubject[])
    check(previous, 'unknown', [
      'meri maa ko bukhar hai',
      'mata ji ko bukhar hai',
      'mo bou nku jwara',
      'ମୋ ବୋଉଙ୍କୁ ଜ୍ୱର',
      'माँ को बुखार है',
      'my father in law has fever',
      'my friend has fever',
      'mere bhai ko chot lagi hai',
      'papa and mummy both have fever',
      'my wife is pregnant',
      // Medicine for papa, or for the person writing? Not clear, so nobody's.
      'my father has knee pain, can I use this gel?',
    ]);
  check('self', 'unknown', ['he has fever', 'unko bukhar hai']);
  check('unknown', 'unknown', ['since Monday', 'can she take Combiflam?']);
  check('unknown', 'self', ['mujhe sir dard hai']);
});

test('ordinary questions of your own stay yours', () => {
  check('self', 'self', [
    'Can I take Combiflam for a headache?',
    'fever since 2 days',
    'sir dard hai',
    'saans nahi aa rahi',
    'what is a normal BP?',
    'I am pregnant, is it safe for my baby?',
    'ma pet dard',
    'aja mo munda bindhuchi',
  ]);
});
