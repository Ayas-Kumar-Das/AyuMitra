// Provides reusable form fields for measurements, medicines, conditions, surgeries and
// allergies. The profile screens use these fields for information an eligible AyuTann chat may
// use with permission.

/** Accessible searchable tags and measurement controls shared by self and family editors. */
import { useEffect, useState } from 'react';
import { publicApi } from '../../services/api';
import { calculateBmi, type HealthMeasurements } from './local-profile-store';
export const healthFields = [
  ['ongoingMedications', 'Ongoing medications', ['Pan-D', 'Telma 40', 'Metformin 500']],
  [
    'conditions',
    'Existing conditions',
    [
      'Asthma',
      'Migraine',
      'High blood pressure',
      'PCOS',
      'Gastritis',
      'Thyroid disorder',
      'Diabetes',
      'VSD',
    ],
  ],
  [
    'surgeries',
    'Past surgeries',
    ['Appendectomy', 'Caesarean section', 'Cataract surgery', 'Gallbladder removal'],
  ],
  [
    'allergies',
    'Drug allergies',
    ['Penicillin allergy', 'Ibuprofen / NSAID sensitivity', 'Sulfonamide allergy'],
  ],
] as const;
export function Tags({
  label,
  value,
  suggestions,
  onChange,
}: {
  label: string;
  value: string[];
  suggestions: readonly string[];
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
          if (!c.signal.aborted)
            setError('Search unavailable. You can still add your own entry.');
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
  const options = [
    ...new Set([
      ...remote,
      ...suggestions.filter((x) => x.toLowerCase().includes(draft.toLowerCase())),
    ]),
  ]
    .filter((x) => !value.includes(x))
    .slice(0, 8);
  const add = (text: string) => {
    const clean = text.trim().slice(0, 80);
    if (clean && !value.includes(clean) && value.length < 10) onChange([...value, clean]);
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
      <small role="status">{busy ? 'Searching…' : error}</small>
      <div className="local-tags">
        {(draft
          ? options
          : suggestions.filter((x) => !value.includes(x)).slice(0, 3)
        ).map((x) => (
          <button type="button" key={x} onClick={() => add(x)}>
            {x}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
export function Measurements({
  value,
  onChange,
  segmented = false,
}: {
  value: HealthMeasurements;
  onChange: (p: Partial<HealthMeasurements>) => void;
  segmented?: boolean;
}) {
  const bmi = calculateBmi(
    value.heightUnit,
    value.heightCm,
    value.heightFt,
    value.heightIn,
    value.weightKg,
  );
  const number = (
    key: keyof HealthMeasurements,
    label: string,
    min: number,
    max: number,
  ) => (
    <label>
      {label}
      <input
        type="number"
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
      <div className="bmi-card" aria-live="polite">
        <strong>
          {bmi ? bmi.bmi.toFixed(1) : '—'} <span>BMI</span>
        </strong>
        <p>{bmi?.category || 'Add height and weight to calculate'}</p>
        <div
          className="bmi-range"
          aria-label={bmi ? 'BMI category: ' + bmi.category : 'BMI not calculated'}
        >
          {[
            'Underweight',
            'Normal',
            'Overweight',
            'Obesity Class I',
            'Obesity Class II+',
          ].map((x) => (
            <span key={x} data-tooltip={x} data-active={x === bmi?.category} />
          ))}
        </div>
        <small>
          Adult screening measure, not a diagnosis. Pregnancy, age and body composition
          affect interpretation.
        </small>
      </div>
    </>
  );
}
