import { conversationLanguages } from '../conversations/regional-languages.js';
// Checks incoming account and chat data against each route’s allowed fields and values.

import { z } from 'zod';
import { ApiError } from './api-error.js';

const short = z.string().trim().min(1).max(120);
const date = z.iso
  .date()
  .refine((value) => value <= new Date().toISOString().slice(0, 10));
const unknown = z.enum(['unknown', 'not_applicable', 'prefer_not_to_say']);
const optionalDetail = (schema) => z.union([schema, unknown, z.null()]).optional();
const measurement = (max) =>
  z.strictObject({ value: z.number().positive().max(max), date: date.optional() });
const facts = z.array(z.strictObject({ value: short, date: date.optional() })).max(20);
const language = z.enum(conversationLanguages);
const module = z.enum(['tann', 'mann']);
const approval = z.strictObject({
  content: z.string().trim().min(1).max(1000),
  approved: z.literal(true),
  share: z.boolean().default(false),
});

const details = z.strictObject({
  name: optionalDetail(short),
  relationship: optionalDetail(short),
  age: optionalDetail(z.number().int().min(0).max(125)),
  dateOfBirth: optionalDetail(date),
  genderIdentity: optionalDetail(short),
  sexRelatedInfo: optionalDetail(short),
  height: optionalDetail(measurement(300)),
  weight: optionalDetail(measurement(700)),
  conditions: optionalDetail(facts),
  allergies: optionalDetail(facts),
  medications: optionalDetail(facts),
  surgeries: optionalDetail(facts),
  history: optionalDetail(facts),
});
const authorization = z.strictObject({
  granted: z.boolean(),
  basis: z.enum(['adult_permission', 'legal_guardian']),
});

export const schemas = {
  id: z.uuid(),
  details,
  family: z.strictObject({
    kind: z.enum(['adult', 'minor']),
    details,
    authorization: authorization.optional(),
  }),
  profilePatch: z.strictObject({
    details: details.optional(),
    authorization: authorization.optional(),
  }),
  settings: z.strictObject({
    language: language.optional(),
    formOfAddress: short.nullable().optional(),
    voice: z
      .string()
      .regex(/^[a-z][a-z0-9_-]{0,39}$/)
      .nullable()
      .optional(),
    selfExpression: short.nullable().optional(),
    memoryEnabled: z.boolean().optional(),
    crossModuleContextEnabled: z.boolean().optional(),
    tannProfileEnabled: z.boolean().optional(),
    mannProfileEnabled: z.boolean().optional(),
  }),
  start: z.strictObject({
    module,
    mode: z.enum(['normal', 'temporary']).default('temporary'),
    profileId: z.uuid(),
    language: language.optional(),
  }),
  select: z.strictObject({
    profileId: z.uuid().optional(),
    language: language.optional(),
  }),
  send: z.strictObject({
    text: z.string().trim().min(1).max(2000),
    useSavedContext: z.boolean().default(false),
  }),
  end: z.strictObject({ summary: approval.optional() }),
  memory: approval.extend({ profileId: z.uuid(), module }),
  approval,
};

export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields = [
      ...new Set(result.error.issues.map((issue) => issue.path[0]).filter(Boolean)),
    ];
    throw new ApiError(
      400,
      'invalid_request',
      fields.length ? 'Check fields: ' + fields.join(', ') : 'Invalid request.',
    );
  }
  return result.data;
}
