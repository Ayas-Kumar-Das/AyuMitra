// Provides the local profile entry and setup screens for the browser-based experience. The app
// uses them to set up shared preferences and health details that eligible AyuTann chats can
// use with permission.

/** Local simulated sign-in, editable onboarding and device-only privacy controls. No account API is called. */
import { Tags, healthFields } from './HealthFields';
import { useState } from 'react';
import { Modal } from '../../components/Modal';
import {
  adult,
  newLocalProfile,
  readLocalProfile,
  type LocalProfile,
} from './local-profile-store';

export function LocalSignIn({
  close,
  accept,
}: {
  close: () => void;
  accept: (p: LocalProfile) => void;
}) {
  const [name, setName] = useState(''),
    [email, setEmail] = useState('');
  const saved = readLocalProfile();
  return (
    <Modal
      title="Local test sign-in"
      subtitle="A profile on this browser. No password, OAuth or cloud account."
      onClose={close}
      kind="local-profile-dialog"
    >
      <div className="local-profile-form">
        <p>
          Use synthetic details while testing. Anyone using this browser can access
          locally saved data.
        </p>
        <button className="primary" onClick={() => accept(saved ?? newLocalProfile())}>
          {saved ? 'Continue as ' + saved.name : 'Continue as Test User'}
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            accept(newLocalProfile(name.trim(), email.trim()));
          }}
        >
          <label>
            Preferred name
            <input
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Email
            <input
              required
              type="email"
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button className="secondary" type="submit">
            Create local profile
          </button>
        </form>
      </div>
    </Modal>
  );
}
export function LocalOnboarding({
  profile,
  close,
  save,
}: {
  profile: LocalProfile;
  close: () => void;
  save: (p: LocalProfile) => void;
}) {
  const [p, setP] = useState(profile),
    [step, setStep] = useState(1);
  const patch = (values: Partial<LocalProfile>) =>
    setP((current) => ({ ...current, ...values }));
  return (
    <Modal
      title={['Basics & identity', 'Health snapshot', 'Your privacy choices'][step - 1]}
      subtitle={'Step ' + step + ' of 3 · Optional and editable anytime'}
      onClose={close}
      kind="local-profile-dialog"
    >
      <form
        className="local-profile-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 3) setStep(step + 1);
          else save({ ...p, onboarded: true });
        }}
      >
        {step === 1 && (
          <>
            <label>
              Preferred name
              <input
                required
                maxLength={60}
                value={p.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>
              Age
              <input
                type="number"
                min={0}
                max={120}
                value={p.age ?? ''}
                onChange={(e) =>
                  patch({
                    age: e.target.value === '' ? null : Number(e.target.value),
                    ...(!p.onboarded && !adult(p) && Number(e.target.value) >= 18
                      ? { healthConsent: true }
                      : {}),
                  })
                }
              />
            </label>
            <label>
              Gender
              <select
                aria-label="Gender"
                value={p.gender}
                onChange={(e) =>
                  patch({ gender: e.target.value as LocalProfile['gender'] })
                }
              >
                {['Female', 'Male', 'Non-binary', 'Prefer not to say'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Preferred language
              <select
                aria-label="Preferred language"
                value={p.language}
                onChange={(e) =>
                  patch({ language: e.target.value as LocalProfile['language'] })
                }
              >
                {[
                  ['en', 'English'],
                  ['hinglish', 'Hinglish'],
                  ['hi', 'Hindi'],
                  ['od', 'Odia'],
                ].map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {!adult(p) && (
              <p role="status">
                Until an adult age is provided, health details cannot be saved and chats
                stay temporary. No parental verification is implemented.
              </p>
            )}
          </>
        )}
        {step === 2 &&
          (adult(p) ? (
            <>
              <p>Optional. Adult health details personalize AyuTann when supplied.</p>
              {healthFields.map(([key, label, suggestions]) => (
                <Tags
                  key={key}
                  label={label}
                  suggestions={suggestions}
                  value={p[key]}
                  onChange={(value) => patch({ [key]: value })}
                />
              ))}
            </>
          ) : (
            <p>
              Health snapshot storage is unavailable for under-18 or unknown-age profiles.
            </p>
          ))}
        {step === 3 && (
          <>
            <p>
              You control health personalization and saved history. You can change either
              choice in your profile.
            </p>
            <label className="switch-line">
              <input
                type="checkbox"
                disabled={!adult(p)}
                checked={adult(p) && p.healthConsent}
                onChange={(e) => patch({ healthConsent: e.target.checked })}
              />
              Personalize AyuTann with my health profile
            </label>

            <label className="switch-line">
              <input
                type="checkbox"
                disabled={!adult(p)}
                checked={adult(p) && p.historyConsent}
                onChange={(e) => patch({ historyConsent: e.target.checked })}
              />
              Save chat history locally in my profile
            </label>
            <p>
              Chat history is optional. You can edit or delete your saved details from
              your profile.
            </p>
          </>
        )}
        <div className="local-profile-actions">
          {step > 1 && (
            <button type="button" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button type="button" onClick={() => save({ ...p, onboarded: true })}>
            Skip remaining
          </button>
          <button className="primary" type="submit">
            {step < 3 ? 'Next' : 'Save profile'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export { ProfileDashboard as LocalProfilePage } from './ProfileDashboard';
