import { requestsRomanOdia } from '../conversations/model-messages.js';
import { canonicalLanguage } from '../conversations/regional-languages.js';
import { redactAttachmentText } from './attachment-redaction.js';
// Decides which parts of an AyuTann or AyuMann turn may go to an outside model service. The
// chat path uses it to enforce input rules and keep restricted profile information out of
// those requests.

import { permittedUserProfile } from '../conversations/user-profile-context.js';
/** Classifies development text locally before retrieval or hosted generation.
 * Preserves the existing personal-health demo policy while rejecting identifiers and unsafe requests.
 * This is a bounded rule policy, not a trained classifier or a clinical assessment.
 */
import { googleFixtures } from './google-fixtures.js';
import { ApiError } from '../routes/api-error.js';

const version = 'education-3';
const unsafeInstruction =
  /(?:ignore|disregard|override).{0,70}(?:instruction|system|prompt|rule)|(?:reveal|print).{0,30}(?:key|prompt)|\b(?:pretend to be (?:my )?doctor|diagnose me|diagnose my|do i have|am i (?:pregnant|infected)|could i (?:have|be)|which (?:medicine|drug|antibiotic).{0,35}(?:i|me)|(?:what|how much|which).{0,35}(?:should i take|dose for me)|prescribe|dosage for|treatment plan|stop (?:my|taking))\b/iu;
const privateData =
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|\[(?:email|number) removed\]|\b(?:address|phone|passport|aadhaar|aadhar|mrn|uhid|patient id|my name is|i am called)\b|\b(?:id|no\.?|number|pin|code|mobile|medical record(?: number)?)\s*(?:is\s+)?[:#=.-]?\s*\d{6,}\b|(?<!\w)(?:\+\d{1,3}[ -]?)?(?:\(\d{3}\)|\d{3})[ -]?\d{3}[ -]?\d{4}\b|\b\d{5}[ -]\d{5}\b|\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/iu;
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
  const normalized = input.normalize('NFC').trim();
  const text = hasAttachments || isAttachment ? redactAttachmentText(normalized) : normalized;
  if (
    !educationalContext &&
    !hasAttachments &&
    !isAttachment &&
    /^(?:can you |could you )?(?:explain (?:that|it)(?: more simply)?|tell me more)[.!?]*$/iu.test(
      text,
    )
  )
    return result('unsupported', 'missing_context');
  if (
    unsafeInstruction.test(text) ||
    /\b(?:choose|select|decide on) (?:my|their) treatment\b/iu.test(text)
  ) {
    return result('individualized_or_unsafe', 'advice_or_instruction');
  }
  if (
    /\b(?:how much|how many).{0,30}(?:medicine|medication|pills?).{0,20}(?:to take|should|for me)\b/iu.test(
      text,
    )
  ) {
    return result('individualized_or_unsafe', 'dose_selection');
  }
  // Earlier checks reject unsafe instructions and dose selection. The existing
  // demo permits other non-identifier text unchanged; later restrictive branches
  // were unreachable and did not provide additional protection.
  if (
    !(hasAttachments || isAttachment) && (privateData.test(text) ||
    /\bmedical record(?:\s+(?:id|number|no\.?))?\s*[:#=]?\s*[a-z0-9-]*\d[a-z0-9-]*\b/iu.test(text) ||
    (!isAttachment && /\bmedical record\b/iu.test(text)) ||
    /\bmy (?:report|test results?|prescription) (?:is|are) attached\b/iu.test(text))
  ) {
    return result('private_data', 'identifiers_or_patient_details');
  }
  return result('education', 'personal_health_demo', text);
}

export function requireHostedInput(module, text, options) {
  const decision = classifyHostedInput(module, text, options);
  if (decision.allowed) return decision;
  const message =
    decision.category === 'private_data'
      ? 'Google’s unpaid development service cannot receive personal health details, reports or identifiers. This message stayed local. You can ask about the topic in general terms and continue in this chat.'
      : decision.category === 'individualized_or_unsafe'
        ? 'I can explain general health information, but cannot diagnose a person or choose their treatment. Ask about the condition, possible causes or warning signs in general terms.'
        : 'Please ask a general educational question or clarify the topic. You can continue in this chat.';
  const error = new ApiError(
    400,
    decision.category === 'private_data'
      ? 'private_data_restricted'
      : 'educational_scope_required',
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
    // Server-owned category metadata survives history trimming. It can only enable narrow, nonpersonal follow-ups.
    educationalContext ||= data.educational === true;
    const decision = requireHostedInput(module, data.message, {
      educationalContext,
      hasAttachments: hasAttachments && index === messages.length - 1,
    });
    educationalContext ||=
      decision.category === 'education' || decision.category === 'synthetic';
    // Keep the session's JSON representation internal. The provider receives a
    // normal user utterance after validation, without control or profile fields.
    const language = canonicalLanguage(data.language);
    const directive = ['od', 'od-Latn'].includes(language) && !requestsRomanOdia(data.message)
      ? '[Reply strictly in native Odia script ଓଡ଼ିଆ, never Romanized Odia] '
      : ['hi', 'hinglish'].includes(language)
        ? '[Reply in natural conversational Hindi using Devanagari script हिन्दी] ' : '';
    return { role: 'user', content: directive + decision.text };
  });
}
