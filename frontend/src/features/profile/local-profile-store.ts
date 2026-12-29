// Saves the local profile and opted-in chat history in this browser. App reads both
// assistants' preferences here and prepares limited optional health context for AyuTann.

/** Stores explicitly consented local test profiles and compact, device-only chat archives. */
import type { Module } from '../../services/api';
import { accountsOn } from '../../services/accountClient';
import {
  closeVault,
  removeVaultChat,
  saveVaultChat,
  saveVaultProfile,
  vaultChats,
  vaultProfile,
} from '../account/account-vault';
export type BmiCategory =
  'Underweight' | 'Normal' | 'Overweight' | 'Obesity Class I' | 'Obesity Class II+';
export interface HealthMeasurements {
  heightUnit: 'cm' | 'ft_in';
  heightCm: number | null;
  heightFt: number | null;
  heightIn: number | null;
  weightKg: number | null;
  additionalNotes: string;
}
export interface FamilyMemberProfile extends HealthMeasurements {
  id: string;
  name: string;
  gender: 'Male' | 'Female' | 'Non-binary';
  relationship: string;
  /** Full years, so 0 for a baby. */
  age: number | null;
  /** Extra months on top of the years, asked only up to the age of 5. */
  ageMonths?: number | null;
  /** A parent or guardian allowed AyuTann to use this child's health details. */
  guardianConsent?: boolean;
  ongoingMedications: string[];
  conditions: string[];
  surgeries: string[];
  allergies: string[];
}
export interface ClinicalTakeaway {
  id: string;
  text: string;
  savedAt: string;
  sourceIds: string[];
}
export const emptyMeasurements: HealthMeasurements = {
  heightUnit: 'cm',
  heightCm: null,
  heightFt: null,
  heightIn: null,
  weightKg: null,
  additionalNotes: '',
};
/** Converts either height unit to metres; invalid or incomplete measurements have no BMI. */
export function calculateBmi(
  unit: 'cm' | 'ft_in',
  cm: number | null,
  ft: number | null,
  inch: number | null,
  kg: number | null,
): { bmi: number; category: BmiCategory } | null {
  const height =
    unit === 'cm'
      ? cm
      : ft !== null && inch !== null && ft >= 0 && inch >= 0 && inch < 12
        ? (ft * 12 + inch) * 2.54
        : null;
  if (
    height === null ||
    !Number.isFinite(height) ||
    height < 30 ||
    height > 300 ||
    kg === null ||
    !Number.isFinite(kg) ||
    kg < 1 ||
    kg > 700
  )
    return null;
  const raw = kg / (height / 100) ** 2;
  if (raw < 5 || raw > 150) return null;
  return {
    bmi: Math.round(raw * 10) / 10,
    category:
      raw < 18.5
        ? 'Underweight'
        : raw < 25
          ? 'Normal'
          : raw < 30
            ? 'Overweight'
            : raw < 35
              ? 'Obesity Class I'
              : 'Obesity Class II+',
  };
}
export interface LocalProfile extends HealthMeasurements {
  familyMembers: FamilyMemberProfile[];
  tannSummaries: ClinicalTakeaway[];

  version: 1;
  id: string;
  name: string;
  email: string;
  age: number | null;
  gender: 'Female' | 'Male' | 'Non-binary' | 'Prefer not to say';
  language: 'en' | 'hinglish' | 'hi' | 'od';
  ongoingMedications: string[];
  conditions: string[];
  surgeries: string[];
  allergies: string[];
  healthConsent: boolean;
  historyConsent: boolean;
  onboarded: boolean;
}
export interface LocalThread {
  id: string;
  title?: string;
  module: Module;
  updatedAt: number;
  messages: {
    role: 'user' | 'assistant';
    text: string;
    citationIds?: string[];
    thumbnails?: string[];
    documents?: { name: string; pageCount?: number }[];
  }[];
}
const profileKey = 'ayu-local-profile-v1',
  historyKey = 'ayu-local-chats-v1';
export const monthsUntilAge = 5;
export const isChild = (member: { age: number | null }) => member.age !== null && member.age < 18;
/** "8 months", "1 year 3 months", "Newborn" or plain years for everyone older. */
export function ageText({ age, ageMonths }: Pick<FamilyMemberProfile, 'age' | 'ageMonths'>) {
  if (age === null) return '';
  const months = age <= monthsUntilAge ? ageMonths : null;
  if (months === null || months === undefined)
    return age === 0 ? 'Under 1 year' : age === 1 ? '1 year' : age + ' years';
  const part = (count: number, word: string) =>
    count ? count + ' ' + word + (count === 1 ? '' : 's') : '';
  return [part(age, 'year'), part(months, 'month')].filter(Boolean).join(' ') || 'Newborn';
}
export const adult = (profile: LocalProfile | null) =>
  profile?.age !== null && profile?.age !== undefined && profile.age >= 18;
const cleanTags = (value: unknown) =>
  Array.isArray(value)
    ? value
        .filter((x) => typeof x === 'string')
        .map((x) => x.trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 10)
    : [];
function measurements(value: Partial<HealthMeasurements>): HealthMeasurements {
  const numeric = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
  return {
    heightUnit: value.heightUnit === 'ft_in' ? 'ft_in' : 'cm',
    heightCm: numeric(value.heightCm, 30, 300),
    heightFt: numeric(value.heightFt, 0, 9),
    heightIn: numeric(value.heightIn, 0, 11.99),
    weightKg: numeric(value.weightKg, 1, 700),
    additionalNotes: String(value.additionalNotes || '')
      .trim()
      .slice(0, 500),
  };
}
export function sanitizeProfile(p: LocalProfile): LocalProfile {
  const safe: LocalProfile = {
    ...p,
    ...measurements(p),
    age:
      typeof p.age === 'number' && Number.isInteger(p.age) && p.age >= 0 && p.age <= 120
        ? p.age
        : null,
    familyMembers: [],
    tannSummaries: [],
    healthConsent: Boolean(p.healthConsent) && adult(p),
    name: String(p.name).trim().slice(0, 60),
    email: String(p.email).slice(0, 120),
  };
  safe.healthConsent = Boolean(p.healthConsent) && adult(safe);
  // Adult chats are kept on the device; Temporary Chat is the one way to leave a chat unsaved.
  safe.historyConsent = adult(safe);
  for (const field of ['ongoingMedications', 'conditions', 'surgeries', 'allergies'] as const)
    safe[field] = cleanTags(p[field]);
  if (adult(safe)) {
    safe.familyMembers = (Array.isArray(p.familyMembers) ? p.familyMembers : [])
      .filter(
        (m) =>
          m &&
          typeof m.id === 'string' &&
          typeof m.name === 'string' &&
          ['Male', 'Female', 'Non-binary'].includes(m.gender),
      )
      .slice(0, 20)
      .map((m) => {
        const member = {
          ...m,
          ...measurements(m),
          name: m.name.trim().slice(0, 60),
          relationship: String(m.relationship || 'Relative').slice(0, 60),
          age:
            typeof m.age === 'number' && Number.isInteger(m.age) && m.age >= 0 && m.age <= 120
              ? m.age
              : null,
        };
        for (const field of ['ongoingMedications', 'conditions', 'surgeries', 'allergies'] as const)
          member[field] = member.age !== null ? cleanTags(m[field]) : [];
        if (member.age === null) Object.assign(member, emptyMeasurements);
        member.ageMonths =
          member.age !== null &&
          member.age <= monthsUntilAge &&
          Number.isInteger(m.ageMonths) &&
          m.ageMonths! >= 0 &&
          m.ageMonths! <= 11
            ? m.ageMonths
            : null;
        member.guardianConsent = isChild(member) && m.guardianConsent === true;
        return member;
      });
    safe.tannSummaries = (Array.isArray(p.tannSummaries) ? p.tannSummaries : [])
      .filter(
        (t) =>
          t &&
          typeof t.id === 'string' &&
          typeof t.text === 'string' &&
          typeof t.savedAt === 'string',
      )
      .slice(-100)
      .map((t) => ({
        ...t,
        text: t.text.slice(0, 8000),
        sourceIds: cleanTags(t.sourceIds),
      }));
  } else {
    Object.assign(safe, emptyMeasurements);
    safe.healthConsent = false;
    safe.ongoingMedications = [];
    safe.conditions = [];
    safe.surgeries = [];
    safe.allergies = [];
  }
  return safe;
}
/** Signing out hides the saved device profile without deleting it. */
export function readActiveLocalProfile(): LocalProfile | null {
  if (accountsOn) return readLocalProfile();
  try {
    return localStorage.getItem('ayu-local-signed-in-v1') === 'false' ? null : readLocalProfile();
  } catch {
    return null;
  }
}
export function setLocalSignedIn(value: boolean) {
  if (accountsOn) return;
  localStorage.setItem('ayu-local-signed-in-v1', String(value));
}
export function readLocalProfile(): LocalProfile | null {
  return accountsOn ? checkedProfile(vaultProfile()) : readDeviceProfile();
}
/** The profile kept by this browser from before accounts existed. */
export function readDeviceProfile() {
  try {
    return checkedProfile(JSON.parse(localStorage.getItem(profileKey) || 'null'));
  } catch {
    return null;
  }
}
function checkedProfile(p: LocalProfile | null): LocalProfile | null {
  try {
    if (
      !p ||
      p.version !== 1 ||
      typeof p.id !== 'string' ||
      typeof p.name !== 'string' ||
      !['Female', 'Male', 'Non-binary', 'Prefer not to say'].includes(p.gender) ||
      !['en', 'hinglish', 'hi', 'od'].includes(p.language) ||
      !(p.age === null || (Number.isInteger(p.age) && p.age >= 0 && p.age <= 120))
    )
      return null;
    return sanitizeProfile(p);
  } catch {
    return null;
  }
}
export function saveLocalProfile(p: LocalProfile) {
  const safe = sanitizeProfile(p);
  localStorage.setItem(profileKey, JSON.stringify(safe));
  if (!safe.historyConsent) clearLocalChats();
  return safe;
}
/** Saves to the signed-in account, and finishes only when the server has it. */
export async function saveAccountProfile(p: LocalProfile) {
  const safe = sanitizeProfile(p);
  if (!adult(safe)) throw new Error('AyuMitra accounts are for people aged 18 and over.');
  await saveVaultProfile(safe);
  return safe;
}
export function readLocalChats(): LocalThread[] {
  return accountsOn ? vaultChats() : readDeviceChats();
}
/** The chats kept by this browser from before accounts existed. */
export function readDeviceChats(): LocalThread[] {
  try {
    const rows = JSON.parse(localStorage.getItem(historyKey) || '[]');
    return Array.isArray(rows)
      ? rows
          .filter(
            (r) =>
              r &&
              typeof r.id === 'string' &&
              ['tann', 'mann'].includes(r.module) &&
              Array.isArray(r.messages),
          )
          .sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0))
          .slice(-25)
      : [];
  } catch {
    return [];
  }
}
export function saveLocalThread(profile: LocalProfile | null, thread: LocalThread) {
  if (!adult(profile) || !profile?.historyConsent) return;
  const chats = readLocalChats();
  const title =
    thread.title ??
    chats.find((r) => r.id === thread.id)?.title ??
    thread.messages[0]?.text.trim().slice(0, 80) ??
    'Saved chat';
  if (accountsOn) {
    saveVaultChat({ ...thread, title });
    return true;
  }
  const rows = chats.filter((r) => r.id !== thread.id);
  return writeLocalChats([...rows, { ...thread, title }]);
}

function writeLocalChats(threads: LocalThread[]) {
  const stripFiles = (text: string) =>
    text.replace(
      /data:[\w.+-]+\/[\w.+-]+(?:;[\w-]+=[^;,\s]+)*;base64,[a-z0-9+/_=-]+/giu,
      '[Attachment]',
    );
  const compact = threads.slice(-25).map(({ id, title, module, updatedAt, messages }) => ({
    id,
    title: title && stripFiles(title),
    module,
    updatedAt,
    messages: messages
      .filter((m) => m && typeof m.text === 'string')
      .map((m) => ({
        role: m.role,
        text: stripFiles(m.text),
        ...(m.role === 'user' && m.documents
          ? {
              documents: m.documents.slice(0, 5).map((document) => ({
                name: stripFiles(document.name).slice(0, 100),
                pageCount: document.pageCount,
              })),
            }
          : {}),
        ...(m.citationIds ? { citationIds: m.citationIds } : {}),
        ...(m.role === 'user' && m.thumbnails
          ? {
              thumbnails: m.thumbnails
                .filter(
                  (src) =>
                    typeof src === 'string' &&
                    src.length <= 30000 &&
                    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/u.test(src),
                )
                .slice(0, 2),
            }
          : {}),
      })),
  }));
  try {
    localStorage.setItem(historyKey, JSON.stringify(compact));
    return true;
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'QuotaExceededError') return false;
    try {
      localStorage.setItem(
        historyKey,
        JSON.stringify(compact.slice(-Math.max(1, Math.floor(compact.length / 2)))),
      );
      return true;
    } catch {
      return false;
    }
  }
}
export function clearLocalChats() {
  if (!accountsOn) clearDeviceChats();
}
function clearDeviceChats() {
  localStorage.removeItem(historyKey);
  localStorage.removeItem(threadTitlesKey);
}
/** Removes what this browser kept from before accounts, once it has moved to an account. */
export function forgetDeviceData() {
  localStorage.removeItem(profileKey);
  clearDeviceChats();
}
export function deleteLocalAccount() {
  if (accountsOn) {
    closeVault();
    return;
  }
  for (const key of Object.keys(localStorage))
    if (key.startsWith('ayu-')) localStorage.removeItem(key);
  for (const key of Object.keys(sessionStorage))
    if (key.startsWith('ayu-')) sessionStorage.removeItem(key);
}
export function newLocalProfile(
  name = 'Test User',
  email = 'test@example.invalid',
  age: number | null = null,
): LocalProfile {
  return {
    ...emptyMeasurements,
    familyMembers: [],
    tannSummaries: [],
    version: 1,
    id: crypto.randomUUID(),
    name,
    email,
    age,
    gender: 'Prefer not to say',
    language: 'en',
    ongoingMedications: [],
    conditions: [],
    surgeries: [],
    allergies: [],
    healthConsent: age !== null && age >= 18,
    historyConsent: false,
    onboarded: false,
  };
}

/** The details that may go with an AyuTann question. A child's need a parent's permission. */
export function clinicalPayload(p: LocalProfile | FamilyMemberProfile) {
  const child = 'relationship' in p && isChild(p);
  const years = {
    age: p.age,
    gender: p.gender,
    ...(child && p.ageMonths != null ? { ageMonths: p.ageMonths } : {}),
  };
  if (child && !p.guardianConsent) return years;
  const result = calculateBmi(p.heightUnit, p.heightCm, p.heightFt, p.heightIn, p.weightKg);
  const cm =
    p.heightUnit === 'cm'
      ? p.heightCm
      : p.heightFt !== null && p.heightIn !== null
        ? (p.heightFt * 12 + p.heightIn) * 2.54
        : null;
  return {
    ...years,
    ...(child ? { guardianConsent: true } : {}),
    heightCm: cm !== null && cm >= 30 && cm <= 300 ? cm : null,
    weightKg: p.weightKg,
    // The usual BMI groups are for adults only.
    bmi: child ? null : (result?.bmi ?? null),
    bmiCategory: child ? null : (result?.category ?? null),
    ongoingMedications: p.ongoingMedications,
    conditions: p.conditions,
    surgeries: p.surgeries,
    allergies: p.allergies,
    additionalNotes: p.additionalNotes,
  };
}

const threadTitlesKey = 'ayu-local-chat-titles-v1';
/** Reads explicitly chosen titles independently of transcript retention. */
export function readLocalThreadTitles(): Record<string, string> {
  if (accountsOn)
    return Object.fromEntries(vaultChats().map((chat) => [chat.id, chat.title ?? '']));
  try {
    const titles: unknown = JSON.parse(localStorage.getItem(threadTitlesKey) ?? '{}');
    if (!titles || typeof titles !== 'object' || Array.isArray(titles)) return {};
    return Object.fromEntries(
      Object.entries(titles).filter(([, title]) => typeof title === 'string'),
    );
  } catch {
    return {};
  }
}
/** Persists only an explicit title and updates a matching browser archive. */
export function renameLocalThread(id: string, title: string) {
  const clean = title.trim().slice(0, 80);
  if (!clean) return;
  if (accountsOn) {
    const chat = vaultChats().find((item) => item.id === id);
    if (chat) saveVaultChat({ ...chat, title: clean });
    return;
  }
  const titles = Object.entries(readLocalThreadTitles()).filter(([key]) => key !== id);
  localStorage.setItem(
    threadTitlesKey,
    JSON.stringify(Object.fromEntries([...titles, [id, clean]].slice(-80))),
  );
  const threads = readLocalChats();
  if (threads.some((thread) => thread.id === id))
    writeLocalChats(
      threads.map((thread) => (thread.id === id ? { ...thread, title: clean } : thread)),
    );
}

/** Removes one local archive and its explicit title. */
export function deleteLocalThread(id: string) {
  if (accountsOn) {
    removeVaultChat(id);
    return;
  }
  writeLocalChats(readLocalChats().filter((thread) => thread.id !== id));
  const titles = readLocalThreadTitles();
  delete titles[id];
  localStorage.setItem(threadTitlesKey, JSON.stringify(titles));
}
