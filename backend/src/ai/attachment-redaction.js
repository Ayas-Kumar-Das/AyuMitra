// Removes identifiers from report text while retaining clinical readings and dates.
export function redactAttachmentText(input) {
  return input
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu, '[redacted]')
    .replace(/\b(?:my name is|i am called)[ \t]+[^.\r\n]+/giu, '[redacted]')
    .replace(
      /\b(?:patient[ \t]*name|name)[ \t]*[:=][ \t]*[^\n\r]*?(?=[ \t]+\b(?:age|sex|gender|date|dob|medical record(?:[ \t]*(?:number|no|id))?|uhid|mrn|patient[ \t]*id|hemoglobin|haemoglobin|platelet|test|result)\b|[\r\n]|$)/giu,
      '[redacted]',
    )
    .replace(
      /\b(?:medical record(?:[ \t]*(?:number|no|id))?|uhid|mrn|patient[ \t]*id|lab[ \t]*id|hospital[ \t]*id|passport(?:[ \t]*(?:no|number))?|aadha?ar(?:[ \t]*(?:no|number))?)[ \t]*[:=#-]?[ \t]*[a-z0-9][a-z0-9/-]*/giu,
      '[redacted]',
    )
    .replace(
      /\b(?:phone|mobile|tel)[ \t]*[:=]?[ \t]*(?:\+91[ -]?)?\d[\d ()-]{8,16}\d/giu,
      '[redacted]',
    )
    .replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[redacted]')
    .replace(/(?<!\w)(?:\+91[ -]?)?\d{10}\b/g, '[redacted]')
    .replace(/\b[A-Z]\d{7}\b/g, '[redacted]')
    .replace(/\b(?:address|residential address)[ \t]*[:=][ \t]*[^\r\n]*/giu, '[redacted]')
    .replace(/\b(?:pin(?:[ \t]*code)?|postal code)[ \t]*[:=-]?[ \t]*\d{6}\b/giu, '[redacted]');
}

/**
 * Removes identifiers from a typed chat message before it leaves the server.
 * Report rules apply first; chat messages additionally drop links, labelled ID or contact
 * numbers ("ID#123456", "my number is 123456") and separated phone numbers ("555-010-1234").
 * Unlabelled readings such as "platelet count 150000" are kept so the question still makes sense.
 */
export function redactPersonalText(input) {
  return redactAttachmentText(input)
    .replace(/https?:\/\/\S+/giu, '[redacted]')
    .replace(
      /\b(?:id|no\.?|number|pin|code|mobile|contact)\s*(?:is\s+)?[:#=.-]?\s*\d{5,}\b/giu,
      '[redacted]',
    )
    .replace(/(?<!\w)(?:\+\d{1,3}[ -]?)?(?:\(\d{3}\)|\d{3})[ -]\d{3}[ -]\d{4}\b/gu, '[redacted]')
    .replace(/\b\d{5}[ -]\d{5}\b/gu, '[redacted]')
    .replace(/\b(?:mrn|uhid|passport)[ \t]+[a-z]*\d[a-z0-9-]*/giu, '[redacted]');
}

/** True when a message contains something `redactPersonalText` would remove. */
export const containsIdentifiers = (input) => redactPersonalText(input) !== input;
