// Shows the browser-local profile, family members, health details and export controls. The app
// opens it from Profile, and eligible AyuTann turns can use consented details from the
// profile.

/** Desktop profile workspace with explicit browser-only saves; medical fields remain user reported and device-local. */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import './profile-dashboard.css';
import { Link } from 'react-router-dom';
import { Modal } from '../../components/Modal';
import { Measurements, Tags, healthFields } from './HealthFields';
import {
  adult,
  emptyMeasurements,
  newLocalProfile,
  readActiveLocalProfile,
  sanitizeProfile,
  type LocalProfile,
  type FamilyMemberProfile,
} from './local-profile-store';
import { downloadFhirHealthPdf, downloadHealthJson } from './health-export';
/** Initials for the health card monogram. */
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() ||
    '·'
  );
}
function bmiOf(profile: LocalProfile) {
  const metres = (profile.heightCm ?? 0) / 100;
  return metres > 0 && profile.weightKg ? profile.weightKg / (metres * metres) : null;
}
/** Read-only summary of what AyuTann can see, updated as the person types. */
function HealthCard({ profile }: { profile: LocalProfile }) {
  const bmi = bmiOf(profile);
  const vitals: [string, string, string?][] = [
    [
      'Age',
      profile.age !== null ? String(profile.age) : '—',
      profile.age !== null ? 'yrs' : undefined,
    ],
    ['BMI', bmi ? bmi.toFixed(1) : '—'],
    [
      'Height',
      profile.heightCm ? String(Math.round(profile.heightCm)) : '—',
      profile.heightCm ? 'cm' : undefined,
    ],
    [
      'Weight',
      profile.weightKg ? String(Math.round(profile.weightKg)) : '—',
      profile.weightKg ? 'kg' : undefined,
    ],
  ];
  const groups: [string, string[], string][] = [
    ['Allergies', profile.allergies, 'is-allergy'],
    ['Medicines', profile.ongoingMedications, ''],
    ['Conditions', profile.conditions, ''],
  ];
  return (
    <aside className="health-card" aria-label="Profile summary">
      <div className="health-card-identity">
        <span className="health-card-monogram" aria-hidden="true">
          {initials(profile.name)}
        </span>
        <div>
          <p className="health-card-name">{profile.name.trim() || 'Your name'}</p>
          <p className="health-card-meta">{profile.gender}</p>
        </div>
      </div>
      <dl className="health-card-vitals">
        {vitals.map(([label, value, unit]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value}
              {unit && <small>{unit}</small>}
            </dd>
          </div>
        ))}
      </dl>
      {adult(profile) && (
        <div className="health-card-groups">
          {groups.map(([label, items, tone]) => (
            <div key={label}>
              <p className="health-card-label">{label}</p>
              {items.length ? (
                <ul className={'health-card-chips ' + tone}>
                  {items.slice(0, 4).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                  {items.length > 4 && <li>+{items.length - 4}</li>}
                </ul>
              ) : (
                <p className="health-card-empty">None added</p>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="health-card-note">
        <ShieldCheck size={16} aria-hidden="true" />
        {adult(profile) && profile.healthConsent
          ? 'Saved only on this device. AyuTann uses it to tailor answers.'
          : 'Saved only on this device. AyuTann does not use it right now.'}
      </p>
    </aside>
  );
}
const relationships = {
  Male: ['Father', 'Son', 'Grandfather', 'Uncle', 'Brother', 'Husband'],
  Female: ['Mother', 'Daughter', 'Grandmother', 'Aunt', 'Sister', 'Wife'],
  'Non-binary': ['Parent', 'Child', 'Grandparent', 'Sibling', 'Spouse', 'Relative'],
};
function Snapshot({
  value,
  patch,
}: {
  value: LocalProfile | FamilyMemberProfile;
  patch: (p: Partial<LocalProfile & FamilyMemberProfile>) => void;
}) {
  return (
    <>
      <div className="health-field-grid">
        {healthFields.map(([key, label, suggestions]) => (
          <Tags
            key={key}
            label={label}
            suggestions={suggestions}
            value={value[key]}
            onChange={(v) => patch({ [key]: v })}
          />
        ))}
      </div>
      <label>
        Additional Health Notes
        <textarea
          maxLength={500}
          rows={2}
          value={value.additionalNotes}
          onChange={(e) => patch({ additionalNotes: e.target.value })}
          placeholder="Any congenital condition or extra context, such as VSD, baseline BP or pregnancy…"
        />
      </label>
    </>
  );
}
export function ProfileDashboard({
  profile,
  back,
  onSave,
  onDelete,
  onSignOut,
}: {
  profile: LocalProfile | null;
  back: string;
  onSignIn: () => void;
  onSave: (p: LocalProfile) => void;
  onDelete: () => void;
  onSignOut: () => void;
}) {
  const [draft, setDraft] = useState(
      () => profile ?? readActiveLocalProfile() ?? newLocalProfile('', '', null),
    ),
    [member, setMember] = useState<FamilyMemberProfile | null>(null),
    [genderChosen, setGenderChosen] = useState(false),
    [message, setMessage] = useState(''),
    [dirty, setDirty] = useState(false);
  const tabs = ['Personal Basics', 'Health Snapshot', 'Privacy & Exports'] as const;
  const [tab, setTab] = useState(0);
  const lastSaved = useRef('');
  useEffect(() => {
    if (!profile) {
      setDraft(newLocalProfile('', '', null));
      setTab(0);
    } else if (JSON.stringify(profile) !== lastSaved.current) setDraft(profile);
  }, [profile]);
  // Ignore our own sanitized prop echo so typing spaces does not move the cursor or erase drafts.
  const save = (next = draft) => {
    setDraft(next);
    try {
      const safe = sanitizeProfile({ ...next, onboarded: true });
      lastSaved.current = JSON.stringify(safe);
      onSave(safe);
      setDirty(false);
      setMessage('Saved on this device.');
    } catch {
      setMessage('Could not save on this device. Check browser storage and try again.');
    }
  };
  const patch = (v: Partial<LocalProfile>) => {
    const next = { ...draft, ...v };
    if (!adult(draft) && adult(next)) next.healthConsent = true;
    setDraft(next);
    setDirty(true);
    setMessage('');
  };
  const sample = () =>
    save({
      ...newLocalProfile('Sample Test User', '', 28),
      onboarded: true,
      gender: 'Female',
      heightCm: 165,
      weightKg: 60,
      healthConsent: adult(draft) ? draft.healthConsent : true,
    });
  // Family edits stay in the same local store; clinical details are sanitized for minors.
  const updateMember = setMember;
  const newMember = () => {
    setGenderChosen(false);
    setMember({
      ...emptyMeasurements,
      id: crypto.randomUUID(),
      name: '',
      gender: 'Non-binary',
      relationship: 'Relative',
      age: null,
      ongoingMedications: [],
      conditions: [],
      surgeries: [],
      allergies: [],
    });
  };
  return (
    <main id="main" tabIndex={-1} className="profile-workspace profile-tab-workspace">
      <header>
        <Link to={back}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back
        </Link>
        <h1>Your health, in one place</h1>
        <button type="button" className="profile-sample" onClick={sample}>
          Fill sample profile
        </button>
      </header>
      <div className="profile-shell">
        <HealthCard profile={draft} />
        <div className="profile-tab-card">
          <div
            role="tablist"
            aria-label="Profile sections"
            className="profile-tabs"
            data-active-tab={tab}
          >
            {tabs.map((label, index) => (
              <button
                key={label}
                type="button"
                role="tab"
                id={'profile-tab-' + index}
                aria-selected={index === tab}
                aria-controls={'profile-panel-' + index}
                tabIndex={index === tab ? 0 : -1}
                onClick={() => setTab(index)}
                onKeyDown={(event) => {
                  const next =
                    event.key === 'ArrowRight'
                      ? (index + 1) % tabs.length
                      : event.key === 'ArrowLeft'
                        ? (index + tabs.length - 1) % tabs.length
                        : event.key === 'Home'
                          ? 0
                          : event.key === 'End'
                            ? tabs.length - 1
                            : null;
                  if (next === null) return;
                  event.preventDefault();
                  setTab(next);
                  document.getElementById('profile-tab-' + next)?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id="profile-panel-0"
            aria-labelledby="profile-tab-0"
            hidden={tab !== 0}
          >
            <section aria-label="Personal basics">
              <div className="measurement-grid profile-basics-grid">
                <label>
                  Name
                  <input
                    maxLength={60}
                    value={draft.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                <label>
                  Age
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={draft.age ?? ''}
                    onChange={(e) =>
                      patch({ age: e.target.value === '' ? null : Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Gender
                  <select
                    aria-label="Gender"
                    value={draft.gender}
                    onChange={(e) => patch({ gender: e.target.value as LocalProfile['gender'] })}
                  >
                    {['Female', 'Male', 'Non-binary', 'Prefer not to say'].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </div>
              <fieldset className="profile-health-fields" disabled={!adult(draft)}>
                <Measurements value={draft} onChange={patch} segmented />
              </fieldset>
              {!adult(draft) && (
                <p>Enter an adult age to enable health details and personalization.</p>
              )}
            </section>
            <section>
              <h2>Family members</h2>
              <div className="family-list">
                {draft.familyMembers.map((m) => (
                  <div key={m.id}>
                    <span className="family-monogram" aria-hidden="true">
                      {initials(m.name)}
                    </span>
                    <span>
                      <strong>{m.name}</strong>
                      <small>
                        {m.relationship}
                        {m.age !== null ? ', ' + m.age : ''}
                      </small>
                    </span>
                    <button
                      onClick={() => {
                        setGenderChosen(true);
                        setMember(m);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      aria-label={'Remove ' + m.name}
                      onClick={() =>
                        patch({
                          familyMembers: draft.familyMembers.filter((x) => x.id !== m.id),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <button
                disabled={!adult(draft) || draft.familyMembers.length >= 20}
                onClick={newMember}
              >
                <span aria-hidden="true">+ </span>Add family member
              </button>
            </section>
          </div>
          <div
            role="tabpanel"
            id="profile-panel-1"
            aria-labelledby="profile-tab-1"
            hidden={tab !== 1}
          >
            <section>
              <h2>Health snapshot</h2>
              {adult(draft) ? (
                <fieldset className="profile-health-fields">
                  <Snapshot value={draft} patch={patch} />
                </fieldset>
              ) : (
                <p>
                  Enter an age of 18 or older in Personal Basics to unlock your health snapshot.
                </p>
              )}
            </section>
          </div>
          <div
            role="tabpanel"
            id="profile-panel-2"
            aria-labelledby="profile-tab-2"
            hidden={tab !== 2}
          >
            <section>
              <h2>Privacy choices</h2>
              <label className="profile-setting">
                <span>Personalize AyuTann with my health profile</span>
                <input
                  type="checkbox"
                  checked={adult(draft) && draft.healthConsent}
                  disabled={!adult(draft)}
                  onChange={(e) => patch({ healthConsent: e.target.checked })}
                />
              </label>
              <label className="profile-setting">
                <span>Save chat history on this device</span>
                <input
                  type="checkbox"
                  checked={draft.historyConsent}
                  disabled={!adult(draft)}
                  onChange={(e) => patch({ historyConsent: e.target.checked })}
                />
              </label>
            </section>
            {draft.tannSummaries.length > 0 && (
              <section>
                <h2>Saved AyuTann takeaways</h2>
                <p>AyuTann guidance you saved earlier.</p>
                <div className="takeaway-list">
                  {draft.tannSummaries.map((t) => (
                    <article key={t.id}>
                      <p>{t.text}</p>
                      <button
                        onClick={() =>
                          patch({
                            tannSummaries: draft.tannSummaries.filter((x) => x.id !== t.id),
                          })
                        }
                      >
                        Remove takeaway
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            )}
            <section>
              <h2>Your data</h2>
              <div className="profile-export-actions">
                <button onClick={() => downloadHealthJson(sanitizeProfile(draft))}>
                  Download Data (JSON)
                </button>
                <button
                  onClick={() =>
                    void downloadFhirHealthPdf(sanitizeProfile(draft)).catch(() =>
                      setMessage('PDF export failed. Please try again.'),
                    )
                  }
                >
                  Download Health Summary (FHIR PDF)
                </button>
                <button onClick={onSignOut}>Sign out</button>
                <button
                  onClick={() => {
                    if (
                      window.confirm(
                        'Delete this device’s profile and saved data? This cannot be undone.',
                      )
                    ) {
                      onDelete();
                      setDraft(newLocalProfile('', '', null));
                      setMessage('Local profile cleared.');
                    }
                  }}
                >
                  Clear local profile
                </button>
              </div>
            </section>
          </div>
          <footer className="profile-tab-footer" data-dirty={dirty}>
            <p role="status">{message || (dirty ? 'You have unsaved changes.' : '')}</p>
            <button className="primary" onClick={() => save()}>
              Save changes
            </button>
          </footer>
        </div>
      </div>
      {member && (
        <Modal
          title="Family member"
          kind={
            genderChosen ? 'family-profile-sheet' : 'family-profile-sheet family-profile-compact'
          }
          onClose={() => setMember(null)}
        >
          <form
            className="family-editor"
            onSubmit={(e) => {
              e.preventDefault();
              const next = {
                ...draft,
                familyMembers: [...draft.familyMembers.filter((x) => x.id !== member.id), member],
              };
              patch({ familyMembers: next.familyMembers });
              setMember(null);
            }}
          >
            <div className="measurement-grid">
              <label>
                Gender
                <select
                  aria-label="Gender"
                  required
                  value={genderChosen ? member.gender : ''}
                  onChange={(e) => {
                    const gender = e.target.value as FamilyMemberProfile['gender'];
                    setGenderChosen(true);
                    updateMember({
                      ...member,
                      gender,
                      relationship: relationships[gender][0],
                    });
                  }}
                >
                  <option value="" disabled>
                    Select gender first
                  </option>
                  {Object.keys(relationships).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {genderChosen && (
                <>
                  <label>
                    Relationship
                    <select
                      aria-label="Relationship"
                      value={member.relationship}
                      onChange={(e) => updateMember({ ...member, relationship: e.target.value })}
                    >
                      {relationships[member.gender].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Name
                    <input
                      required
                      maxLength={60}
                      value={member.name}
                      onChange={(e) => updateMember({ ...member, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Age
                    <input
                      required
                      type="number"
                      min={0}
                      max={120}
                      value={member.age ?? ''}
                      onChange={(e) =>
                        updateMember({
                          ...member,
                          age: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                    />
                  </label>
                </>
              )}
            </div>
            {genderChosen && (
              <>
                <Measurements value={member} onChange={(p) => updateMember({ ...member, ...p })} />
                {member.age !== null && member.age >= 18 ? (
                  <Snapshot
                    value={member}
                    patch={(p) => updateMember({ ...member, ...p } as FamilyMemberProfile)}
                  />
                ) : (
                  <p>
                    Only demographics are used for relatives under 18; adult health context is
                    withheld.
                  </p>
                )}
                <button type="submit" className="primary">
                  Save family member
                </button>
              </>
            )}
          </form>
        </Modal>
      )}
    </main>
  );
}
