// Validates the public lab fields returned by a model before chat can display them.
// Only known measurement names and bounded values are accepted; identifiers are excluded.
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
      plainMeaning: { type: 'string' },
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
export function validateLabMarkers(input) {
  const parsed = z
    .array(marker)
    .max(30)
    .safeParse(input ?? []);
  if (!parsed.success)
    throw new ApiError(
      502,
      'response_blocked',
      'The report fields could not be verified.',
    );
  for (const row of parsed.data) {
    if (
      !/^(?:hemoglobin|haemoglobin|hba1c|tsh|platelet(?: count)?|creatinine|cholesterol|glucose|wbc|rbc|bilirubin|ferritin|sodium|potassium|calcium|vitamin [bd]\d*|ldl|hdl|triglycerides|alt|ast|egfr|urea|hematocrit|haematocrit|mcv|mch|mchc|rdw|esr|crp|t3|t4|free t3|free t4|neutrophils|lymphocytes|monocytes|eosinophils|basophils|white blood cell count|red blood cell count)$/iu.test(
        row.name.trim(),
      ) ||
      /https?:|@|\b(?:patient|passport|aadhaar|phone|address|lab id|doctor|dr\.)\b/iu.test(
        Object.values(row).join(' '),
      )
    ) {
      throw new ApiError(
        502,
        'response_blocked',
        'The report contains unsupported or identifying fields.',
      );
    }
    for (const value of Object.values(row)) validateReply(value);
    if (!row.referenceRange) row.status = 'info';
  }
  return parsed.data;
}
