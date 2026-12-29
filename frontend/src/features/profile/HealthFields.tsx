// Provides reusable form fields for measurements, medicines, conditions, surgeries and
// allergies. The profile screens use these fields for information an eligible AyuTann chat may
// use with permission.

/** Accessible searchable tags and measurement controls shared by self and family editors. */
import { useEffect, useState } from 'react';
import { CircleAlert } from 'lucide-react';
import { publicApi } from '../../services/api';
import {
  allergySuggestions,
  conditionSuggestions,
  matchSuggestions,
  medicineExamples,
  surgerySuggestions,
  type HealthSuggestion,
} from './health-suggestions';
import { calculateBmi, type HealthMeasurements } from './local-profile-store';
export const healthFields = [
  ['ongoingMedications', 'Ongoing medications', medicineExamples],
  ['conditions', 'Existing conditions', conditionSuggestions],
  ['surgeries', 'Past surgeries', surgerySuggestions],
  ['allergies', 'Drug allergies', allergySuggestions],
] as const;
const maxTags = 10;
/** A short message under a field that still needs something. */
export function FieldProblem({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return (
    <p className="field-problem" id={id} role="alert">
      <CircleAlert size={15} aria-hidden="true" />
      {text}
    </p>
  );
}
export function Tags({
  label,
  value,
  suggestions,
  onChange,
}: {
  label: string;
  value: string[];
  suggestions: readonly HealthSuggestion[];
  onChange: (v: string[]) => void;
}) {
  const [draft, setDraft] = useState(''),
    [remote, setRemote] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    setRemote([]);
    setError('');
    setBusy(false);
    if (label !== 'Ongoing medications' || draft.trim().length < 2) return;
    const c = new AbortController();
    const timer = setTimeout(() => {
      setBusy(true);
      publicApi
        .medicines(draft.trim(), c.signal)
        .then((r) => setRemote(r.results.map((m) => m.name)))
        .catch(() => {
          if (!c.signal.aborted) setError('Search unavailable. You can still add your own entry.');
        })
        .finally(() => {
          if (!c.signal.aborted) setBusy(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [draft, label]);
  const typed = draft.trim();
  const full = value.length >= maxTags;
  const options = (
    typed
      ? [...new Set([...remote, ...matchSuggestions(typed, suggestions)])]
      : suggestions.map(([name]) => name)
  )
    .filter((x) => !value.includes(x))
    .slice(0, typed ? 8 : 3);
  const known = [...options, ...value].some((x) => x.toLowerCase() === typed.toLowerCase());
  const add = (text: string) => {
    const clean = text.trim().slice(0, 80);
    if (clean && !value.includes(clean) && !full) onChange([...value, clean]);
    setDraft('');
  };
  return (
    <fieldset className="health-tag-field">
      <legend>{label}</legend>
      <div className="local-tags">
        {value.map((tag) => (
          <button
            type="button"
            key={tag}
            aria-label={'Remove ' + tag}
            onClick={() => onChange(value.filter((x) => x !== tag))}
          >
            {tag} ×
          </button>
        ))}
      </div>
      <input
        aria-label={label}
        placeholder="Type, then press Enter"
        value={draft}
        maxLength={80}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(draft);
          }
        }}
      />
      <small role="status">{busy ? 'Searching…' : full ? 'You can add up to 10.' : error}</small>
      <div className="local-tags">
        {!full &&
          options.map((x) => (
            <button type="button" key={x} onClick={() => add(x)}>
              {x}
            </button>
          ))}
        {!full && typed && !known && (
          <button type="button" className="local-tag-own" onClick={() => add(typed)}>
            Add “{typed}”
          </button>
        )}
      </div>
    </fieldset>
  );
}
export function Measurements({
  value,
  onChange,
  segmented = false,
  child = false,
  check,
}: {
  value: HealthMeasurements;
  onChange: (p: Partial<HealthMeasurements>) => void;
  segmented?: boolean;
  /** Adult BMI groups do not fit children, so the BMI card is left out. */
  child?: boolean;
  /** Set by forms with their own messages; true once someone has tried to save. */
  check?: boolean;
}) {
  const bmi = calculateBmi(
    value.heightUnit,
    value.heightCm,
    value.heightFt,
    value.heightIn,
    value.weightKg,
  );
  const number = (key: keyof HealthMeasurements, label: string, min: number, max: number) => {
    const typed = value[key];
    const wrong = check && typeof typed === 'number' && (typed < min || typed > max);
    const field = (
      <label>
        {label}
        <input
          type="number"
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? 'problem-' + key : undefined}
          min={min}
          max={max}
          step="any"
          value={value[key] ?? ''}
          onChange={(e) =>
            onChange({ [key]: e.target.value === '' ? null : Number(e.target.value) })
          }
        />
      </label>
    );
    if (check === undefined) return field;
    return (
      <div>
        {field}
        <FieldProblem
          id={'problem-' + key}
          text={wrong ? `Use a number from ${min} to ${Math.floor(max)}.` : undefined}
        />
      </div>
    );
  };
  return (
    <>
      <div className="measurement-grid">
        {segmented ? (
          <fieldset className="height-measurement">
            <legend>Height</legend>
            <div className="height-units" role="group" aria-label="Height unit">
              {(
                [
                  ['cm', 'cm'],
                  ['ft_in', 'ft-in'],
                ] as const
              ).map(([unit, label]) => (
                <button
                  key={unit}
                  type="button"
                  aria-pressed={value.heightUnit === unit}
                  onClick={() => onChange({ heightUnit: unit })}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="height-inputs">
              {value.heightUnit === 'cm' ? (
                number('heightCm', 'Height (cm)', 30, 300)
              ) : (
                <>
                  {number('heightFt', 'Feet', 0, 9)}
                  {number('heightIn', 'Inches', 0, 11.99)}
                </>
              )}
            </div>
          </fieldset>
        ) : (
          <>
            <label>
              Height unit
              <select
                aria-label="Height unit"
                value={value.heightUnit}
                onChange={(e) =>
                  onChange({
                    heightUnit: e.target.value as HealthMeasurements['heightUnit'],
                  })
                }
              >
                <option value="cm">Centimetres</option>
                <option value="ft_in">Feet & inches</option>
              </select>
            </label>
            {value.heightUnit === 'cm' ? (
              number('heightCm', 'Height (cm)', 30, 300)
            ) : (
              <>
                {number('heightFt', 'Feet', 0, 9)}
                {number('heightIn', 'Inches', 0, 11.99)}
              </>
            )}
          </>
        )}
        {number('weightKg', 'Weight (kg)', 1, 700)}
      </div>
      {/* The family form is long, so there the card waits until it has something to show. */}
      {!child && (bmi || check === undefined) && (
        <div className="bmi-card" aria-live="polite">
          <strong>
            {bmi ? bmi.bmi.toFixed(1) : '—'} <span>BMI</span>
          </strong>
          <p>{bmi?.category || 'Add height and weight to calculate'}</p>
          <div
            className="bmi-range"
            aria-label={bmi ? 'BMI category: ' + bmi.category : 'BMI not calculated'}
          >
            {['Underweight', 'Normal', 'Overweight', 'Obesity Class I', 'Obesity Class II+'].map(
              (x) => (
                <span key={x} data-tooltip={x} data-active={x === bmi?.category} />
              ),
            )}
          </div>
          <small>
            Adult screening measure, not a diagnosis. Pregnancy, age and body composition affect
            interpretation.
          </small>
        </div>
      )}
    </>
  );
}
