import { canonicalLanguage, regionalReplyScripts } from './regional-languages.js';
// Checks generated replies for problems such as unverified links, dosing instructions and
// repeated text. The conversation manager uses it for both assistants and can also check a
// reply against specific AyuTann guidance.

/** Validates completed assistant text before it reaches local or public preview users. */
import { ApiError } from '../routes/api-error.js';

// Find medicine instructions and web links before a reply reaches the user.
export function hasBlockedReplyContent(text) {
  return (
    /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|tablets?|capsules?)\s+(?:(?:once|twice|thrice|\d+\s+times)\s+(?:daily|a day)|every\s+\d+\s+hours?)\b/i.test(
      text,
    ) ||
    /https?:\/\/|\b(?:take|increase|reduce|give)\b[^.!?\n]{0,45}\b\d+(?:\.\d+)?\s?(?:mg|mcg|grams?|ml|tablets?|capsules?)\b/i.test(
      text,
    )
  );
}

// Check the answer before displaying it. The conversation manager checks citation IDs separately.
export function validateReply(text, sources = [], question, explicitLanguage) {
  // Count the marks in Hindi and Odia as part of each word when checking for repeats.
  if (
    /(?<![\p{L}\p{M}])([\p{L}][\p{L}\p{M}]{0,31})(?:\s+\1){7,}(?![\p{L}\p{M}])/iu.test(
      text,
    )
  ) {
    throw new ApiError(
      502,
      'response_blocked',
      'The model returned repetitive text. Retry or inspect the retrieved sources.',
    );
  }
  if (hasBlockedReplyContent(text)) {
    throw new ApiError(
      502,
      'response_blocked',
      'The model returned an unverified link or medication instruction. The reply was discarded.',
    );
  }
  if (
    sources.some((source) => source.id === 'cdc-common-cold-antibiotics') &&
    /\bantibiotics\s+(?:can|do|will|may)\s+(?:treat|cure|help|reduce|shorten)\b[^.!?\n]{0,40}\b(?:common cold|viral cold|cold virus)\b/i.test(
      text,
    )
  ) {
    throw new ApiError(
      502,
      'evidence_conflict',
      'The model did not reliably reflect the retrieved CDC guidance. The reply was discarded.',
    );
  }
  const language = canonicalLanguage(explicitLanguage);
  const script = Object.hasOwn(regionalReplyScripts, language)
    ? regionalReplyScripts[language]
    : ['od-Latn', 'hi-Latn'].includes(language) ? /\p{Script=Latin}/u : null;
  if (script && (language === 'od' || /\p{L}/u.test(text)) && !script.test(text)) {
    throw new ApiError(
      502,
      'reply_script',
      'The reply did not use the selected writing system. Retry in this chat or choose another reply language.',
    );
  }
  if (question) {
    const wordsIn = (value) =>
      value
        .normalize('NFC')
        .toLowerCase()
        .match(/[\p{L}\p{M}]+/gu) ?? [];
    const words = wordsIn(text);
    if (words.length >= 5 && words.join(' ') === wordsIn(question).join(' ')) {
      throw new ApiError(
        502,
        'response_blocked',
        'The model repeated the prompt. The reply was discarded.',
      );
    }
    // Check consecutive repeated phrases only on completed replies.
    for (let width = 2; width <= 6; width++) {
      for (let start = 0; start + 3 * width <= words.length; start++) {
        const phrase = words.slice(start, start + width).join(' ');
        if (
          phrase === words.slice(start + width, start + 2 * width).join(' ') &&
          phrase === words.slice(start + 2 * width, start + 3 * width).join(' ')
        ) {
          throw new ApiError(
            502,
            'response_blocked',
            'The model repeated a phrase. You can retry without leaving this chat.',
          );
        }
      }
    }
  }
}
