// Filters optional profile details for a chat turn, removing identifying or disallowed fields.
// The conversation manager uses it to give eligible AyuTann turns limited health context while
// keeping that context out of AyuMann.

/** Validates local test profile context and enforces assistant-specific consent boundaries. */
import { z } from 'zod';
const tags = z.array(z.string().trim().min(1).max(80)).max(10).default([]);
const measurements = {
  heightCm: z.number().min(30).max(300).nullable().optional(),
  weightKg: z.number().min(1).max(700).nullable().optional(),
  bmi: z.number().min(5).max(150).nullable().optional(),
  bmiCategory: z
    .enum(['Underweight', 'Normal', 'Overweight', 'Obesity Class I', 'Obesity Class II+'])
    .nullable()
    .optional(),
  additionalNotes: z.string().trim().max(500).optional().default(''),
};
const subject = z
  .object({
    relationship: z.string().trim().min(1).max(60),
    age: z.number().int().min(0).max(120).nullable(),
    ageMonths: z.number().int().min(0).max(11).optional(),
    // A parent or guardian allowed this child's health details to be used.
    guardianConsent: z.boolean().optional(),
    gender: z.enum(['Female', 'Male', 'Non-binary', 'Prefer not to say']),
    ...measurements,
    ongoingMedications: tags,
    conditions: tags,
    surgeries: tags,
    allergies: tags,
  })
  .strip();
export const userProfileSchema = z
  .object({
    name: z.string().trim().max(60).default(''),
    age: z.number().int().min(0).max(120).nullable(),
    gender: z.enum(['Female', 'Male', 'Non-binary', 'Prefer not to say']),
    // Kept for older saved profiles; replies follow each message, not this field.
    language: z.enum(['en', 'hinglish', 'hi', 'od']).optional(),
    healthConsent: z.boolean().default(false),
    ...measurements,
    ongoingMedications: tags,
    conditions: tags,
    surgeries: tags,
    allergies: tags,
    activeSubject: subject.optional(),
  })
  .strip();
const identifier =
  /@|https?:\/\/|\b(?:phone|address|passport|aadhaar|aadhar|patient id|mrn|my name|named|called)\b|\d(?:[\s()+-]*\d){5,}/iu;
// Reject identifier-bearing free text, including the supplied person's name, recursively.
function anonymize(value, name) {
  if (typeof value === 'string')
    return identifier.test(value) || (name && value.toLowerCase().includes(name.toLowerCase()))
      ? ''
      : value;
  if (Array.isArray(value)) return value.map((item) => anonymize(item, name)).filter(Boolean);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, anonymize(item, name)]),
    );
  return value;
}
/** A child's health details need a parent's permission; an unknown age never passes. */
function permittedRelative({ guardianConsent, ...relative }) {
  if (relative.age >= 18) return relative;
  const { relationship, age, ageMonths, gender } = relative;
  const who = { relationship, age, ...(ageMonths === undefined ? {} : { ageMonths }), gender };
  if (age === null || guardianConsent !== true) return who;
  // The usual BMI groups are for adults only.
  const { bmi, bmiCategory, ...details } = relative;
  return { ...details, ...who };
}
export function permittedUserProfile(
  input,
  module,
  allowPrivate = false,
  { hosted = false, allowHostedUserInput = false } = {},
) {
  if (!allowPrivate) return undefined;
  const parsed = userProfileSchema.safeParse(input);
  if (!parsed.success) return undefined;
  const { name, age, gender, language, healthConsent, ...health } = parsed.data;
  if (hosted) {
    if (allowHostedUserInput !== true || healthConsent !== true || age === null || age < 18)
      return undefined;
    const identity = { name: '', age, gender, language, healthConsent: true };
    if (module === 'mann') return identity;
    if (module !== 'tann') return undefined;
    const clean = anonymize(health, name);
    // The account owner's own snapshot never goes along with a relative's turn.
    return clean.activeSubject
      ? { ...identity, activeSubject: permittedRelative(clean.activeSubject) }
      : { ...identity, ...clean };
  }
  if (module === 'mann') return { name, age, gender, language };
  if (module !== 'tann' || !healthConsent || age === null || age < 18) return undefined;
  if (health.activeSubject)
    return {
      name,
      age,
      gender,
      language,
      activeSubject: permittedRelative(health.activeSubject),
    };
  return { name, age, gender, language, ...health };
}
