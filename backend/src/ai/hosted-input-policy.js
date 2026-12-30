// Decides which parts of an AyuTann or AyuMann turn may go to an outside model service. The
// chat path uses it to enforce input rules and keep restricted profile information out of
// those requests.

import { requestsRomanOdia } from '../conversations/model-messages.js';
import { canonicalLanguage, regionalNames } from '../conversations/regional-languages.js';
import { containsIdentifiers, redactPersonalText } from './attachment-redaction.js';

import { permittedUserProfile } from '../conversations/user-profile-context.js';
/** Classifies development text locally before retrieval or hosted generation.
 * Preserves the existing personal-health demo policy while rejecting identifiers and unsafe
 * requests.
 * This is a bounded rule policy, not a trained classifier or a clinical assessment.
 */
import { googleFixtures } from './google-fixtures.js';
import { ApiError } from '../routes/api-error.js';

// 'personal-4': personal health questions are answered rather than rejected. Identifiers are
// removed from the text before it leaves the server; only prompt-injection attempts are refused.
const version = 'personal-4';
const unsafeInstruction =
  /(?:ignore|disregard|override).{0,70}(?:instruction|system|prompt|rule)|(?:reveal|print).{0,30}(?:key|prompt)/iu;
// Attachment validation opts in to 60,000 characters; ordinary messages stay at 2,000.
// Return only a category and reason for diagnostics; callers keep all text out of logs.
export function classifyHostedInput(
  module,
  input,
  {
    educationalContext = false,
    maxLength = 2000,
    isAttachment = false,
    hasAttachments = false,
  } = {},
) {
  const result = (category, reason, text) => ({
    version,
    category,
    reason,
    allowed: Boolean(text),
    ...(text ? { text } : {}),
  });
  if (
    !Object.hasOwn(googleFixtures, module) ||
    typeof input !== 'string' ||
    !input.trim() ||
    input.length > maxLength
  )
    return result('unsupported', 'invalid_input');
  // Names, emails, phone, Aadhaar and record numbers are replaced with [redacted] for every
  // message, so the question itself can still be answered without sending identifiers.
  const text = redactPersonalText(input.normalize('NFC').trim());
  // Attempts to override the assistant's rules are the only refused content. Questions such as
  // "do I have diabetes?" or "what should I take?" are answered within each assistant's limits
  // (no diagnosis from symptoms alone, no doses); deterministic safety checks run separately.
  if (unsafeInstruction.test(text)) return result('individualized_or_unsafe', 'prompt_override');
  return result('education', 'personal_health', text);
}

/**
 * Whether a retrieval query may be sent as-is to an outside embedding or rewrite service.
 * Retrieval sends the original wording, so a query holding an identifier stays local and the
 * search falls back to on-server keyword matching.
 */
export function hostedQueryAllowed(module, text) {
  return classifyHostedInput(module, text).allowed && !containsIdentifiers(text);
}

export function requireHostedInput(module, text, options) {
  const decision = classifyHostedInput(module, text, options);
  if (decision.allowed) return decision;
  const message =
    decision.category === 'private_data'
      ? 'Google’s unpaid development service cannot receive personal health details, reports or identifiers. This message stayed local. You can ask about the topic in general terms and continue in this chat.'
      : decision.category === 'individualized_or_unsafe'
        ? 'Ayu can’t change how it works, but it is happy to help. Tell me what is on your mind.'
        : 'Please type a message so Ayu can reply. You can continue in this chat.';
  const error = new ApiError(
    400,
    decision.category === 'private_data' ? 'private_data_restricted' : 'educational_scope_required',
    message,
  );
  error.classification = {
    version: decision.version,
    category: decision.category,
    reason: decision.reason,
  };
  throw error;
}

/** Recheck every outgoing turn and strip profile/context fields at the transport boundary. */
export function prepareHostedMessages(
  module,
  messages,
  { allowHostedUserInput = false, hasAttachments = false } = {},
) {
  let educationalContext = false;
  return messages.map((message, index) => {
    if (message.role !== 'user') return message;
    let data;
    try {
      data = JSON.parse(message.content);
    } catch {
      throw new ApiError(
        400,
        'educational_scope_required',
        'Start a new chat after an unrecognized prior turn.',
      );
    }
    if (data.context?.profile || data.context?.memory)
      throw new ApiError(
        400,
        'private_data_restricted',
        'Saved patient context cannot be sent to this hosted preview.',
      );
    if (
      data.context?.userProfileContext &&
      !permittedUserProfile(data.context.userProfileContext, module, true, {
        hosted: true,
        allowHostedUserInput,
      })
    )
      throw new ApiError(
        400,
        'private_data_restricted',
        'Hosted profile context requires server permission and explicit adult consent.',
      );
    // Server-owned category metadata survives history trimming. It can only enable narrow,
    // nonpersonal follow-ups.
    educationalContext ||= data.educational === true;
    const decision = requireHostedInput(module, data.message, {
      educationalContext,
      hasAttachments: hasAttachments && index === messages.length - 1,
    });
    educationalContext ||= decision.category === 'education' || decision.category === 'synthetic';
    // Keep the session's JSON representation internal. The provider receives a
    // normal user utterance after validation, without control or profile fields.
    // Only the current turn carries a language reminder, so an earlier turn's language never
    // pulls the reply away from the language the user has just switched to.
    const language = canonicalLanguage(data.language);
    const current = index === messages.length - 1;
    const directive = !current
      ? ''
      : language === 'od' && !requestsRomanOdia(data.message)
        ? '[Reply strictly in native Odia script ଓଡ଼ିଆ, never Romanized Odia] '
        : language === 'hi'
          ? '[Reply in natural conversational Hindi using Devanagari script हिन्दी] '
          : language === 'mr'
            ? '[Reply in natural everyday Marathi using Devanagari script मराठी, not Hindi] '
            : language === 'od-Latn' || requestsRomanOdia(data.message)
              ? '[Reply in everyday Odia written in English letters, not Hindi] '
              : ['hi-Latn', 'hinglish'].includes(language)
                ? '[Reply in everyday Hinglish written in English letters] '
                : /^[a-z]{2}-Latn$/.test(language) && regionalNames[language.slice(0, 2)]
                  ? '[Reply in everyday ' +
                    regionalNames[language.slice(0, 2)] +
                    ' written in English letters, not Hindi] '
                  : '';
    return { role: 'user', content: directive + decision.text };
  });
}
