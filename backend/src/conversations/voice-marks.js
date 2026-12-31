// Lets a spoken reply say how it should sound. The model places small sound marks such as [giggle]
// or [pause] in a voice reply and ends it with a hidden [voice: feeling] tag. The marks go only to
// the voice; the text that is shown, checked and remembered never contains them.

/** Sounds the voice can really make. AyuTann stays composed, so it may only pause. */
const sounds = {
  mann: ['giggle', 'laugh', 'chuckle', 'sigh', 'gasp', 'pause'],
  tann: ['pause'],
};
const anyMark = /[ \t]*[[<]\s*(giggle|laugh|chuckle|sigh|gasp|(?:short )?pause)s?\s*[\]>]/gi;
const voiceTag = /\s*\[voice:\s*([^\]]*)(?:\]|$)/gi;
const heavyFeeling =
  /\b(?:sad|sorrow|grie[fv]|griev|heartbr|hurt|tender|hushed|serious|steady|lonel|worr|scared|afraid|angry|anger|heavy|comfort|empath|soft)/i;

const sadFeeling =
  /\b(?:sad|sorrow|grie[fv]|heartbr|hurt|tender|hushed|lonel|heavy|comfort|empath|sympath|compass|soft|gentle)/i;
const brightFeeling = /\b(?:play|teas|happ|joy|excit|cheer|thrill|bright|fun|laugh|giggl|proud)/i;

/** Whether a reply should be spoken low and slowly, as beside a friend who is hurting. */
export const isSadFeeling = (feeling) => sadFeeling.test(feeling) && !brightFeeling.test(feeling);

/** How each assistant sounds when a reply names no feeling of its own. */
export const usualFeeling = {
  mann: 'warm, natural, talking to a close friend',
  tann: 'calm, caring and composed, like a kind family doctor',
};
export const seriousFeeling = 'steady, calm, clear and serious';

/** The instruction added to a voice reply so that it is written to be performed, not read. */
export const voiceMarkRules = {
  mann: ' Sound like a real close friend on a call, never like someone reading. Let thoughts trail off with "...", and now and then let a stretched word or a thinking "ummm" slip in, never in every reply. Where a real person would make that sound, place one of these marks, at most three in a reply: [giggle] [laugh] [sigh] [gasp] [pause]. Follow the moment: teasing and giggly for fun, loud and thrilled for good news, slow and hushed with a [sigh] or [pause] for sadness. Never giggle or laugh in a sad, angry or serious moment. Write every mark in English letters, whatever the language. Never spell laughter out as haha, and never say shut up. End with one more hidden tag, [voice: X], where X is two to eight English words on how this reply should sound.',
  tann: ' Sound like a calm, caring health guide: warm but composed, no casual exclamations such as arre, oho, achha, yaar or wow. Place [pause] once or twice where you would take a breath, always in English letters. End with one more hidden tag, [voice: X], where X is two to six English words on how this reply should sound, such as its concern or reassurance.',
};

/** Keeps a feeling short and plain, because it is passed on to the voice as a direction. */
export const cleanFeeling = (value) =>
  String(value ?? '')
    .replace(/[^\p{L} ,'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);

/**
 * The model sometimes writes a mark in the script of the reply, such as [ପଜ୍] for a pause. Which
 * sound it meant is not certain, so each becomes a pause, and a translated feeling tag is dropped.
 */
export const plainMarks = (text) =>
  String(text ?? '')
    .replace(/\s*\[\s*[^\x00-\x7F][^\]:]{0,20}:[^\]]*(?:\]|$)/g, '')
    .replace(/[[<]\s*[^\x00-\x7F][^[\]<>:]{0,20}[\]>]/g, '[pause]');

/** Takes the [voice: feeling] tag out of a reply. */
export function takeVoiceFeeling(text) {
  let feeling;
  const cleaned = String(text ?? '').replace(voiceTag, (_, value) => {
    feeling = cleanFeeling(value) || feeling;
    return '';
  });
  return { text: cleaned, feeling };
}

/** The reply as it is shown: no sound marks. */
export const withoutVoiceMarks = (text) =>
  String(text ?? '')
    .replace(anyMark, '')
    .replace(/^[ \t]+/gm, '')
    .trim();

/**
 * What the voice receives. A serious reply (danger, urgent care) keeps only its pauses and is
 * always spoken steadily, whatever the model asked for.
 */
export function spokenReply(text, { module, feeling, serious = false }) {
  const allowed = serious ? ['pause'] : sounds[module];
  const quiet = heavyFeeling.test(feeling ?? '');
  let count = 0;
  const marked = String(text ?? '')
    .replace(anyMark, (_, name) => {
      const sound = name.toLowerCase().replace('short ', '');
      if (!allowed.includes(sound)) return '';
      if (quiet && ['giggle', 'laugh', 'chuckle'].includes(sound)) return '';
      return ++count > 5 ? '' : ` [${sound}]`;
    })
    // A sound belongs after the punctuation of its phrase, and a closing pause says nothing.
    .replace(/ (\[\w+\])([.,!?।॥]+)/g, '$2 $1')
    .replace(/(?:\s*\[pause\])+\s*$/, '')
    .trim();
  return { text: marked, feeling: serious ? seriousFeeling : feeling || usualFeeling[module] };
}
