// Provides editable profile fields and privacy settings for the signed-in profile screens. The
// app uses those choices to control what AyuTann or AyuMann can use in chat.

/** Validates and saves profile details and onboarding preferences supplied by the user. */

import { useRef, useState, type FormEvent } from 'react';
import { ActionFeedback, useAction } from '../../components/ActionFeedback';
import {
  languages,
  type Details,
  type Fact,
  type PrivateValue,
  type Settings,
} from '../../services/api';

const personalKeys = [
  'dateOfBirth',
  'genderIdentity',
  'sexRelatedInfo',
  'height',
  'weight',
] as const;
const factKeys = [
  'conditions',
  'allergies',
  'medications',
  'surgeries',
  'history',
] as const;
const privateValues = ['unknown', 'prefer_not_to_say', 'not_applicable'] as const;
type FieldKey =
  | 'name'
  | 'relationship'
  | (typeof personalKeys)[number]
  | (typeof factKeys)[number];
type Fields = Record<FieldKey, string>;
const factLabels = {
  conditions: 'Known conditions',
  allergies: 'Allergies',
  medications: 'Current medicines',
  surgeries: 'Prior surgeries',
  history: 'Other relevant history',
};
const optionalDefault = 'prefer_not_to_say';
const isPrivateValue = (value: unknown): value is PrivateValue =>
  privateValues.some((option) => option === value) || value === null;

export function isComplete(details?: Details) {
  return (
    !!details?.name?.trim() &&
    !isPrivateValue(details.name) &&
    [...personalKeys, ...factKeys].every((key) => key in details)
  );
}

function read(details: Details, name = ''): Fields {
  const format = (key: FieldKey) => {
    const value = details[key];
    if (isPrivateValue(value) || value === undefined) return '';
    if (Array.isArray(value))
      return value.length ? value.map((item) => item.value).join('\n') : 'None';
    if (typeof value === 'object') return String(value.value);
    return value;
  };
  const values = {} as Fields;
  for (const key of ['name', 'relationship', ...personalKeys, ...factKeys] as const)
    values[key] = format(key);
  values.name ||= name;
  return values;
}

function clean(values: Fields, original: Details, family: boolean): Details {
  const previous = read(original);
  const build = (key: (typeof factKeys)[number]): Fact[] | PrivateValue => {
    if (values[key] === previous[key] && original[key] !== undefined)
      return original[key];
    const parts = values[key]
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (!parts.length) return optionalDefault;
    if (parts.length === 1) {
      if (/^none$/i.test(parts[0])) return [];
      if (/^unknown$/i.test(parts[0])) return 'unknown';
      if (/^prefer not to say$/i.test(parts[0])) return optionalDefault;
    }
    if (parts.length > 20 || parts.some((value) => value.length > 120)) {
      throw new Error(
        factLabels[key] + ' accepts up to 20 entries of 120 characters each.',
      );
    }
    const existing = original[key];
    return parts.map((value) =>
      Array.isArray(existing)
        ? (existing.find((fact) => fact.value === value) ?? { value })
        : { value },
    );
  };
  const optional = (key: (typeof personalKeys)[number]) => {
    if (values[key] === previous[key] && original[key] !== undefined)
      return original[key];
    const value = values[key].trim();
    if (!value || /^prefer not to say$/i.test(value)) return optionalDefault;
    if (/^unknown$/i.test(value)) return 'unknown';
    if (key === 'height' || key === 'weight') return { value: Number(value) };
    return value;
  };
  if (!values.name.trim() || isPrivateValue(values.name.trim()))
    throw new Error('Enter a name for this profile.');
  if (family && !values.relationship.trim())
    throw new Error('Enter this person’s relationship to you.');
  return {
    name: values.name.trim(),
    ...(family && { relationship: values.relationship.trim() }),
    dateOfBirth: optional('dateOfBirth') as Details['dateOfBirth'],
    genderIdentity: optional('genderIdentity') as Details['genderIdentity'],
    sexRelatedInfo: optional('sexRelatedInfo') as Details['sexRelatedInfo'],
    height: optional('height') as Details['height'],
    weight: optional('weight') as Details['weight'],
    conditions: build('conditions'),
    allergies: build('allergies'),
    medications: build('medications'),
    surgeries: build('surgeries'),
    history: build('history'),
  };
}

export const privacySettings = [
  [
    'memoryEnabled',
    'Allow approved memory',
    'Save facts you explicitly approve in your account.',
  ],
  [
    'crossModuleContextEnabled',
    'Allow shared context across modules',
    'Ayu can use individually shared notes across modules for the self profile.',
  ],
  [
    'tannProfileEnabled',
    'Allow AyuTann to use health details',
    'Apply only when you choose to use saved context in chat.',
  ],
  [
    'mannProfileEnabled',
    'Allow AyuMann to use health details',
    'Apply only when you choose to use saved context in chat.',
  ],
] as const;
type PrivacyKey = (typeof privacySettings)[number][0];
export type OnboardingSettings = Pick<Settings, PrivacyKey | 'language'>;

export function LanguageSelect({
  value,
  onChange,
}: {
  value: Settings['language'];
  onChange: (value: Settings['language']) => void;
}) {
  return (
    <label>
      Conversation language
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Settings['language'])}
      >
        {Object.entries(languages).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PrivacyFields({
  value,
  onChange,
}: {
  value: OnboardingSettings;
  onChange: (key: PrivacyKey, value: boolean) => void;
}) {
  return (
    <div className="switch-list grid gap-[.6rem]">
      {privacySettings.map(([key, label, hint]) => (
        <label key={key} className="switch-line">
          <input
            type="checkbox"
            checked={value[key]}
            onChange={(e) => onChange(key, e.target.checked)}
          />
          <span>
            {label}
            <small>{hint}</small>
          </span>
        </label>
      ))}
    </div>
  );
}

export function ProfileEditor({
  details,
  family = false,
  initialName = '',
  settings,
  onSave,
}: {
  details: Details;
  family?: boolean;
  initialName?: string;
  settings?: Settings;
  onSave: (details: Details, preferences?: OnboardingSettings) => Promise<void>;
}) {
  const [fields, setFields] = useState(() => read(details, initialName));
  const [step, setStep] = useState(0);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const [prefs, setPrefs] = useState<OnboardingSettings | undefined>(
    () =>
      settings && {
        language: settings.language,
        memoryEnabled: settings.memoryEnabled,
        crossModuleContextEnabled: settings.crossModuleContextEnabled,
        tannProfileEnabled: settings.tannProfileEnabled,
        mannProfileEnabled: settings.mannProfileEnabled,
      },
  );
  const feedback = useAction();
  const last = prefs ? 2 : 1;
  const titles = ['Personal details', 'Health details', 'Language and privacy'];
  const modify = (key: FieldKey, value: string) =>
    setFields((previous) => ({ ...previous, [key]: value }));
  function moveStep(target: number) {
    setStep(target);
    requestAnimationFrame(() => stepHeading.current?.focus({ preventScroll: true }));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step < last) {
      moveStep(step + 1);
      return;
    }
    await feedback.run(
      () => onSave(clean(fields, details, family), prefs),
      'Profile saved.',
    );
  }

  return (
    <form className="grid gap-4 min-w-0 profile-form" onSubmit={submit}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 ref={stepHeading} tabIndex={-1}>
          {titles[step]}
        </h3>
        <span>
          Step {step + 1} of {last + 1}
        </span>
      </div>
      {step === 0 && (
        <>
          <p className="hint">
            You can leave sensitive fields blank or enter “Prefer not to say” where text
            is accepted.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label>
              Name
              <input
                autoComplete={family ? 'off' : 'name'}
                maxLength={120}
                value={fields.name}
                onChange={(e) => modify('name', e.target.value)}
                required
              />
            </label>
            {family && (
              <label>
                Relationship
                <input
                  maxLength={120}
                  value={fields.relationship}
                  onChange={(e) => modify('relationship', e.target.value)}
                  required
                />
              </label>
            )}
            <label>
              Date of birth <span>(optional)</span>
              <input
                type="date"
                autoComplete={family ? 'off' : 'bday'}
                max={new Date().toISOString().slice(0, 10)}
                value={fields.dateOfBirth}
                onChange={(e) => modify('dateOfBirth', e.target.value)}
              />
            </label>
            <label>
              Gender identity <span>(optional)</span>
              <input
                value={fields.genderIdentity}
                maxLength={120}
                onChange={(e) => modify('genderIdentity', e.target.value)}
              />
            </label>
            <label>
              Sex-related health information <span>(optional)</span>
              <input
                value={fields.sexRelatedInfo}
                maxLength={120}
                onChange={(e) => modify('sexRelatedInfo', e.target.value)}
              />
            </label>
            <label>
              Height in cm <span>(optional)</span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min=".1"
                max="300"
                value={fields.height}
                onChange={(e) => modify('height', e.target.value)}
              />
            </label>
            <label>
              Weight in kg <span>(optional)</span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min=".1"
                max="700"
                value={fields.weight}
                onChange={(e) => modify('weight', e.target.value)}
              />
            </label>
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <p className="hint">
            Enter one item per line. You can enter “None”, “Unknown”, or leave a field
            blank.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {factKeys.map((key) => (
              <label key={key}>
                {factLabels[key]} <span>(optional)</span>
                <textarea
                  rows={2}
                  value={fields[key]}
                  onChange={(e) => modify(key, e.target.value)}
                />
              </label>
            ))}
          </div>
        </>
      )}
      {step === 2 && prefs && (
        <>
          <LanguageSelect
            value={prefs.language}
            onChange={(language) => setPrefs({ ...prefs, language })}
          />
          <p className="hint">The website interface is in English.</p>
          <PrivacyFields
            value={prefs}
            onChange={(key, value) => setPrefs({ ...prefs, [key]: value })}
          />
        </>
      )}
      <ActionFeedback {...feedback} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
        {step > 0 && (
          <button
            type="button"
            className="secondary"
            disabled={feedback.busy}
            onClick={() => moveStep(step - 1)}
          >
            Previous
          </button>
        )}
        <button className="primary" disabled={feedback.busy}>
          {feedback.busy ? 'Saving…' : step < last ? 'Continue' : 'Save profile'}
        </button>
      </div>
    </form>
  );
}
