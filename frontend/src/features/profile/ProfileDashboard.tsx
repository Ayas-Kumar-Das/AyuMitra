// Shows the browser-local profile, family members, health details and export controls. The app
// opens it from Profile, and eligible AyuTann turns can use consented details from the
// profile.

/** Desktop profile workspace with explicit browser-only saves; medical fields remain user reported and device-local. */
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import './profile-dashboard.css';
import { Link, useBlocker } from 'react-router-dom';
import { Modal } from '../../components/Modal';
import { FieldProblem, Measurements, Tags, healthFields } from './HealthFields';
import {
  adult,
  ageText,
  clinicalPayload,
  emptyMeasurements,
  isChild,
  newLocalProfile,
  readActiveLocalProfile,
  readLocalChats,
  sanitizeProfile,
  type LocalProfile,
  type FamilyMemberProfile,
} from './local-profile-store';
import { MemorySection } from '../account/MemoryNotes';
import { useChatMemory } from '../account/memory-notes';
import { downloadDoctorSummary, downloadMyData } from './health-export';
import { TopToast, useTopToast } from '../../components/TopToast';
import { DeleteDialog, SignOutDialog, UnsavedDialog } from '../account/LeaveDialogs';
import { accountsOn, type LeavingReason } from '../../services/accountClient';
import { errorText } from '../../services/api';
/** Initials for the health card monogram. */
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() ||
    '·'
  );
}
const comparable = (profile: LocalProfile) => JSON.stringify(sanitizeProfile(profile));
/** Read-only summary of what AyuTann can see, updated as the person types. */
function HealthCard({ profile }: { profile: LocalProfile }) {
  const { bmi, heightCm } = { bmi: null, heightCm: null, ...clinicalPayload(profile) };
  const inFeet = profile.heightUnit === 'ft_in';
  const vitals: [string, string, string?][] = [
    [
      'Age',
      profile.age !== null ? String(profile.age) : '—',
      profile.age !== null ? 'yrs' : undefined,
    ],
    ['BMI', bmi ? bmi.toFixed(1) : '—'],
    [
      'Height',
      !heightCm
        ? '—'
        : inFeet
          ? `${profile.heightFt}′${profile.heightIn}″`
          : String(Math.round(heightCm)),
      heightCm && !inFeet ? 'cm' : undefined,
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
    ['Past surgeries', profile.surgeries, ''],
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
    </aside>
  );
}
const relationships = {
  Male: ['Father', 'Son', 'Grandfather', 'Uncle', 'Brother', 'Husband'],
  Female: ['Mother', 'Daughter', 'Grandmother', 'Aunt', 'Sister', 'Wife'],
  'Non-binary': ['Parent', 'Child', 'Grandparent', 'Sibling', 'Spouse', 'Relative'],
};
/** Years, months or both may be filled in, so 18 months becomes 1 year and 6 months. */
function withAge(member: FamilyMemberProfile): FamilyMemberProfile {
  const { age, ageMonths } = member;
  if (ageMonths === null || ageMonths === undefined) return member;
  return { ...member, age: (age ?? 0) + Math.floor(ageMonths / 12), ageMonths: ageMonths % 12 };
}
/** What still has to be filled in or corrected before a family member can be saved. */
function memberProblems({ name, age, ageMonths }: FamilyMemberProfile) {
  const noMonths = ageMonths === null || ageMonths === undefined;
  const whole = (value: number, most: number) =>
    Number.isInteger(value) && value >= 0 && value <= most;
  return {
    name: name.trim() ? undefined : 'Please add a name.',
    age:
      age === null && noMonths
        ? 'Add the years, the months or both.'
        : age !== null && !whole(age, 120)
          ? 'Please check the years.'
          : !noMonths && !whole(ageMonths, 36)
            ? 'Months can be 0 to 36.'
            : age === 0 && noMonths
              ? 'Under 1 year? Please add the months.'
              : undefined,
  };
}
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
  email,
  onSave,
  onDelete,
  onSignOut,
}: {
  profile: LocalProfile | null;
  back: string;
  /** The signed-in person's email, when accounts are switched on. */
  email?: string;
  onSignIn: () => void;
  onSave: (p: LocalProfile) => void | Promise<void>;
  onDelete: (reasons: LeavingReason[], note: string) => void | Promise<void>;
  onSignOut?: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(
      () => profile ?? readActiveLocalProfile() ?? newLocalProfile('', '', null),
    ),
    [member, setMember] = useState<FamilyMemberProfile | null>(null),
    [genderChosen, setGenderChosen] = useState(false),
    [message, setMessage] = useState(''),
    [dirty, setDirty] = useState(false),
    [summaryFor, setSummaryFor] = useState('');
  const memory = useChatMemory();
  const tabs = ['Personal Basics', 'Health Snapshot', 'Privacy & Exports'] as const;
  const [tab, setTab] = useState(0);
  const [toast, showToast] = useTopToast();
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState<'sign-out' | 'delete' | null>(null);
  const lastSaved = useRef('');
  // What the page looked like when it was last loaded or saved, to tell real changes from none.
  const [unchanged, setUnchanged] = useState(() => comparable(draft));
  const changed = dirty && comparable(draft) !== unchanged;
  // Signing out and deleting take people off this page on purpose.
  const free = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      changed && !free.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!changed) return;
    // Closing or reloading the tab shows the browser's own question.
    const ask = (event: BeforeUnloadEvent) => {
      if (!free.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [changed]);
  const leaveFreely = async (work: () => void | Promise<void>) => {
    free.current = true;
    try {
      await work();
    } finally {
      free.current = false;
    }
  };
  useEffect(() => {
    if (!profile) {
      const empty = newLocalProfile('', '', null);
      setDraft(empty);
      setUnchanged(comparable(empty));
      setTab(0);
    } else if (JSON.stringify(profile) !== lastSaved.current) {
      setDraft(profile);
      setUnchanged(comparable(profile));
    }
  }, [profile]);
  // Ignore our own sanitized prop echo so typing spaces does not move the cursor or erase drafts.
  /** Resolves to true once everything is safely saved. */
  const save = async () => {
    try {
      const safe = sanitizeProfile({ ...draft, onboarded: true });
      // Without an adult age the saved chats and health details are removed, so ask first.
      if (
        !accountsOn &&
        profile?.historyConsent &&
        !safe.historyConsent &&
        readLocalChats().length > 0 &&
        !window.confirm(
          'Without an age of 18 or older, your saved chats and health details will be deleted from this device. This cannot be undone. Continue?',
        )
      ) {
        setMessage('Nothing was changed. Your saved chats are still here.');
        return false;
      }
      const before = lastSaved.current;
      lastSaved.current = JSON.stringify(safe);
      setSaving(true);
      try {
        await onSave(safe);
      } catch (error) {
        lastSaved.current = before;
        throw error;
      }
      setDirty(false);
      setUnchanged(comparable(safe));
      setMessage('');
      showToast('Changes saved');
      return true;
    } catch (error) {
      showToast(
        accountsOn
          ? errorText(error)
          : 'Could not save on this device. Check browser storage and try again.',
        'problem',
      );
      return false;
    } finally {
      setSaving(false);
    }
  };
  const downloadSummary = async () => {
    const safe = sanitizeProfile(draft);
    try {
      await downloadDoctorSummary(safe.familyMembers.find((m) => m.id === summaryFor) ?? safe);
    } catch {
      setMessage('The PDF could not be made. Please try again.');
    }
  };
  const patch = (v: Partial<LocalProfile>) => {
    setDraft({ ...draft, ...v });
    setDirty(true);
    setMessage('');
  };
  // Family members can be any age; a child's details need a parent's permission to be used.
  const updateMember = setMember;
  // Messages appear under the fields only after someone has tried to save.
  const [tried, setTried] = useState(false);
  const problems: { name?: string; age?: string } = tried && member ? memberProblems(member) : {};
  const newMember = () => {
    setGenderChosen(false);
    setTried(false);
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
            <section className="profile-family">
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
                        {m.age !== null ? ', ' + ageText(m) : ''}
                      </small>
                    </span>
                    <button
                      onClick={() => {
                        setGenderChosen(true);
                        setTried(false);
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
              <h2 className="sr-only">Health snapshot</h2>
              {adult(draft) ? (
                <>
                  {!draft.healthConsent && (
                    <div className="profile-use-ask">
                      <p>
                        AyuTann is not using these details yet. If you allow it, they go to Google’s
                        AI with your questions, without your name.
                      </p>
                      <button type="button" onClick={() => patch({ healthConsent: true })}>
                        Let AyuTann use them
                      </button>
                    </div>
                  )}
                  <fieldset className="profile-health-fields">
                    <Snapshot value={draft} patch={patch} />
                  </fieldset>
                </>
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
              <h2>What AyuTann can use</h2>
              <label className="profile-setting">
                <span>
                  Use my health profile in AyuTann answers
                  <small id="health-use-note">
                    When this is on, your age, gender and health details, or those of a family
                    member you ask about, go to Google’s AI with your AyuTann questions. Names are
                    not sent. AyuMann never gets these profile details.
                  </small>
                </span>
                <input
                  type="checkbox"
                  aria-label="Use my health profile in AyuTann answers"
                  aria-describedby="health-use-note"
                  checked={adult(draft) && draft.healthConsent}
                  disabled={!adult(draft)}
                  onChange={(e) => patch({ healthConsent: e.target.checked })}
                />
              </label>
              {!adult(draft) && (
                <p>These choices open once the age in Personal Basics is 18 or older.</p>
              )}
            </section>
            {onSignOut && <MemorySection />}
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
              <h2>Download</h2>
              <div className="profile-data-pair">
                <div className="profile-data-row">
                  <div>
                    <strong>Summary for a doctor</strong>
                    <small>A PDF with one person’s health details.</small>
                    {draft.familyMembers.length > 0 && (
                      <label>
                        Whose summary?
                        <select value={summaryFor} onChange={(e) => setSummaryFor(e.target.value)}>
                          <option value="">{draft.name.trim() || 'Me'} (you)</option>
                          {draft.familyMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.relationship})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  <button onClick={() => void downloadSummary()}>
                    Download summary for doctor
                  </button>
                </div>
                <div className="profile-data-row">
                  <div>
                    <strong>Copy of my data</strong>
                    <small>
                      {onSignOut
                        ? 'Your profile, family, saved chats and notes.'
                        : 'Your profile, family and saved chats.'}
                    </small>
                  </div>
                  <button onClick={() => downloadMyData(sanitizeProfile(draft), memory?.notes)}>
                    Download a copy of my data
                  </button>
                </div>
              </div>
            </section>
            <section>
              <h2 className={onSignOut ? undefined : 'sr-only'}>
                {onSignOut ? 'Account' : 'Delete'}
              </h2>
              {onSignOut && (
                <div className="profile-data-row">
                  <div>
                    <strong>Sign out</strong>
                    <small>Signed in as {email}</small>
                  </div>
                  <button onClick={() => setLeaving('sign-out')}>Sign out</button>
                </div>
              )}
              <div className="profile-data-row is-danger">
                <div>
                  <strong>Delete my profile</strong>
                  <small>
                    {accountsOn
                      ? 'Removes your account, profile, family and all chats for good.'
                      : 'Removes your profile, family and saved chats from this device for good.'}
                  </small>
                </div>
                <button className="profile-delete" onClick={() => setLeaving('delete')}>
                  Delete my profile
                </button>
              </div>
            </section>
          </div>
          <footer className="profile-tab-footer" data-dirty={changed}>
            <p role="status">{message || (changed ? 'You have unsaved changes.' : '')}</p>
            <button className="primary" disabled={saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </footer>
        </div>
      </div>
      <TopToast toast={toast} />
      {blocker.state === 'blocked' && (
        <UnsavedDialog
          saving={saving}
          onStay={() => blocker.reset()}
          onLeave={() => blocker.proceed()}
          onSave={() => void save().then((saved) => (saved ? blocker.proceed() : blocker.reset()))}
        />
      )}
      {leaving === 'sign-out' && onSignOut && (
        <SignOutDialog onClose={() => setLeaving(null)} onSignOut={() => leaveFreely(onSignOut)} />
      )}
      {leaving === 'delete' && (
        <DeleteDialog
          onClose={() => setLeaving(null)}
          onDelete={async (reasons, note) => {
            await leaveFreely(() => onDelete(reasons, note));
            if (accountsOn) return;
            setLeaving(null);
            setDraft(newLocalProfile('', '', null));
            setSummaryFor('');
            setDirty(false);
            showToast('Your profile was deleted');
          }}
        />
      )}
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
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              flushSync(() => setTried(true));
              const wrong = form.querySelector<HTMLElement>('[aria-invalid="true"]');
              if (wrong) {
                wrong.focus({ preventScroll: true });
                // Bring the field's name into view too, not only its box.
                (wrong.closest('label') ?? wrong).scrollIntoView({ block: 'nearest' });
                return;
              }
              const next = {
                ...draft,
                familyMembers: [
                  ...draft.familyMembers.filter((x) => x.id !== member.id),
                  withAge(member),
                ],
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
                  <div>
                    <label>
                      Name
                      <input
                        required
                        maxLength={60}
                        aria-invalid={Boolean(problems.name) || undefined}
                        aria-describedby="problem-name"
                        value={member.name}
                        onChange={(e) => updateMember({ ...member, name: e.target.value })}
                      />
                    </label>
                    <FieldProblem id="problem-name" text={problems.name} />
                  </div>
                  <div className="family-age">
                    <label>
                      Years
                      <input
                        type="number"
                        aria-invalid={Boolean(problems.age) || undefined}
                        min={0}
                        max={120}
                        aria-describedby="family-age-note"
                        value={member.age ?? ''}
                        onChange={(e) =>
                          updateMember({
                            ...member,
                            age: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      Months
                      <input
                        aria-invalid={Boolean(problems.age) || undefined}
                        type="number"
                        min={0}
                        max={36}
                        aria-describedby="family-age-note"
                        value={member.ageMonths ?? ''}
                        onChange={(e) =>
                          updateMember({
                            ...member,
                            ageMonths: e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    {problems.age ? (
                      <FieldProblem id="family-age-note" text={problems.age} />
                    ) : (
                      <small id="family-age-note">Months are optional above 1 year</small>
                    )}
                  </div>
                </>
              )}
            </div>
            {genderChosen && (
              <>
                <Measurements
                  value={member}
                  onChange={(p) => updateMember({ ...member, ...p })}
                  child={isChild(withAge(member))}
                  check={tried}
                />
                <Snapshot
                  value={member}
                  patch={(p) => updateMember({ ...member, ...p } as FamilyMemberProfile)}
                />
                {isChild(withAge(member)) && (
                  <label className="family-permission">
                    <input
                      type="checkbox"
                      checked={member.guardianConsent === true}
                      onChange={(e) =>
                        updateMember({ ...member, guardianConsent: e.target.checked })
                      }
                    />
                    <span>
                      I am this child’s parent or guardian, and AyuTann may use these details. They
                      go to Google’s AI without the child’s name.
                      {!draft.healthConsent &&
                        ' Also turn on “Use my health profile” in Privacy & Exports.'}
                    </span>
                  </label>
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
