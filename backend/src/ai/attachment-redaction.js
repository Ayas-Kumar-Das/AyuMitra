// Removes identifiers from report text while retaining clinical readings and dates.
export function redactAttachmentText(input) {
  return input
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu, '[redacted]')
    .replace(/\b(?:my name is|i am called)[ \t]+[^.\r\n]+/giu, '[redacted]')
    .replace(/\b(?:patient[ \t]*name|name)[ \t]*[:=][ \t]*[^\n\r]*?(?=[ \t]+\b(?:age|sex|gender|date|dob|medical record(?:[ \t]*(?:number|no|id))?|uhid|mrn|patient[ \t]*id|hemoglobin|haemoglobin|platelet|test|result)\b|[\r\n]|$)/giu, '[redacted]')
    .replace(/\b(?:medical record(?:[ \t]*(?:number|no|id))?|uhid|mrn|patient[ \t]*id|lab[ \t]*id|hospital[ \t]*id|passport(?:[ \t]*(?:no|number))?|aadha?ar(?:[ \t]*(?:no|number))?)[ \t]*[:=#-]?[ \t]*[a-z0-9][a-z0-9/-]*/giu, '[redacted]')
    .replace(/\b(?:phone|mobile|tel)[ \t]*[:=]?[ \t]*(?:\+91[ -]?)?\d[\d ()-]{8,16}\d/giu, '[redacted]')
    .replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[redacted]')
    .replace(/(?<!\w)(?:\+91[ -]?)?\d{10}\b/g, '[redacted]')
    .replace(/\b[A-Z]\d{7}\b/g, '[redacted]')
    .replace(/\b(?:address|residential address)[ \t]*[:=][ \t]*[^\r\n]*/giu, '[redacted]')
    .replace(/\b(?:pin(?:[ \t]*code)?|postal code)[ \t]*[:=-]?[ \t]*\d{6}\b/giu, '[redacted]');
}
