// Validates the public lab fields returned by a model before chat can display them.
// Only clean clinical measurement names and bounded values are accepted; identifiers are excluded.
import { z } from 'zod';
import { ApiError } from '../routes/api-error.js';
import { validateReply } from './reply-validation.js';
const marker = z
  .object({
    name: z.string().min(1).max(80),
    value: z.string().min(1).max(80),
    referenceRange: z.string().max(100),
    status: z.enum(['normal', 'borderline', 'out_of_range', 'info']),
    plainMeaning: z.string().min(1).max(400),
  })
  .strict();
export const labMarkerJsonSchema = {
  type: 'array',
  maxItems: 30,
  items: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      value: { type: 'string' },
      referenceRange: { type: 'string' },
      status: { type: 'string', enum: ['normal', 'borderline', 'out_of_range', 'info'] },
      plainMeaning: {
        type: 'string',
        description:
          'Under 35 simple words: first what this test checks in everyday words (for example: Haemoglobin carries oxygen in your blood), then what this result usually means (for example: a bit low, which can make you feel tired). No medical jargon.',
      },
    },
    required: ['name', 'value', 'referenceRange', 'status', 'plainMeaning'],
    additionalProperties: false,
  },
};
export function reportTurn(text, attachments = []) {
  return (
    attachments.length > 0 ||
    /\b(?:hemoglobin|haemoglobin|hba1c|tsh|platelets?|creatinine|cholesterol|glucose|wbc|rbc|bilirubin|ferritin)\b.{0,40}\d/iu.test(
      text,
    )
  );
}
const identifyingField =
  /https?:|@|\b(?:patient\s+(?:name|id)|passport|aadhaar|aadhar|phone|address|lab\s+id|uhid|mrn)\b|\bdr\.\s*\p{L}+|\b\d{10,12}\b/iu;

export function validateLabMarkers(input) {
  // Drop identifying rows before trimming or cleaning field names can hide a match.
  const normalized =
    Array.isArray(input) && input.length <= 30
      ? input
          .filter((item) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return true;
            return !Object.values(item).some(
              (value) => typeof value === 'string' && identifyingField.test(value),
            );
          })
          .map((item) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
            return {
              ...item,
              name:
                typeof item.name === 'string'
                  ? item.name
                      .replace(/[^\p{L}\p{N} ()/.%\-]/gu, '')
                      .trim()
                      .slice(0, 60)
                  : item.name,
              plainMeaning:
                typeof item.plainMeaning === 'string'
                  ? item.plainMeaning.slice(0, 400)
                  : item.plainMeaning,
              referenceRange:
                typeof item.referenceRange === 'string'
                  ? item.referenceRange.slice(0, 100)
                  : item.referenceRange,
            };
          })
          .filter((item) => typeof item?.name !== 'string' || item.name.length >= 2)
      : input;
  const parsed = z
    .array(marker)
    .max(30)
    .safeParse(normalized ?? []);
  if (!parsed.success)
    throw new ApiError(502, 'response_blocked', 'The report fields could not be verified.');
  for (const row of parsed.data) {
    for (const value of Object.values(row)) validateReply(value);
    if (!row.referenceRange) row.status = 'info';
  }
  return parsed.data;
}

// Keep only validated measurements in history. Reserve room for complete entries
// before clipping the answer so the same note survives signed preview history.
export const reportHistoryLimit = 2400;
export function reportHistoryText(answer, markers = [], caseNotes = '') {
  const ordered = [
    ...markers.filter((row) => ['out_of_range', 'borderline'].includes(row.status)),
    ...markers.filter((row) => !['out_of_range', 'borderline'].includes(row.status)),
  ];
  const entries = [];
  let length = 0;
  const compact = (value) => value.replace(/\s+/gu, ' ').trim();
  for (const { name, value, referenceRange, status } of ordered) {
    const entry =
      compact(name) +
      ' ' +
      compact(value) +
      ' (' +
      status.replaceAll('_', ' ') +
      (referenceRange ? ', ref ' + compact(referenceRange) : '') +
      ')';
    if (length + entry.length > 800) break;
    entries.push(entry);
    length += entry.length + 2;
  }
  const note = entries.length ? '\n[Reviewed lab values: ' + entries.join('; ') + ']' : '';
  const notes = note + caseNotes;
  return answer.slice(0, reportHistoryLimit - notes.length).trimEnd() + notes;
}
