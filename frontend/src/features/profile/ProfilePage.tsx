// Shows the signed-in profile, family profiles, preferences and privacy controls. It works
// with the account service so users can manage settings that apply to AyuTann and AyuMann.

/** Shows account, family, privacy and appearance settings. Opens the editors
 * and approved memory controls for the profiles available to this account.
 */

import { useState } from 'react';
import { ArrowLeft, ShieldCheck, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ActionFeedback, useAction } from '../../components/ActionFeedback';
import { ApprovedMemory } from './ApprovedMemory';
import {
  isComplete,
  LanguageSelect,
  PrivacyFields,
  ProfileEditor,
  privacySettings,
  type OnboardingSettings,
} from './ProfileEditor';
import { profileName } from '../chat/ChatDialog';
import type { AyuClient, Persona, Profile, Settings } from '../../services/api';
import type { Identity } from '../../services/auth';

export type MotionPreference = 'system' | 'off';

function FamilyProfiles({
  api,
  profiles,
  onChange,
  onRemove,
}: {
  api: AyuClient;
  profiles: Profile[];
  onChange: (profile: Profile) => void;
  onRemove: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<'adult' | 'minor'>('adult');
  const [granted, setGranted] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const action = useAction();
  const family = profiles.filter((profile) => profile.kind !== 'self');
  const basis = (value: 'adult' | 'minor') =>
    value === 'adult' ? ('adult_permission' as const) : ('legal_guardian' as const);

  return (
    <div className="grid gap-4 min-w-0">
      <p>
        AyuTann can use an authorized family profile. Authorization is your attestation.
        AyuMann uses your self profile.
      </p>
      {!family.length && <p className="hint">You have no family profiles yet.</p>}
      {family.length > 0 && (
        <ul className="record-list">
          {family.map((profile) => {
            const allowed = profile.authorization?.granted === true;
            const profileKind = profile.kind === 'minor' ? 'minor' : 'adult';
            return (
              <li key={profile.id}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong>{profileName(profile)}</strong>
                  <span>
                    {profile.details.relationship} ·{' '}
                    {allowed ? 'Permission recorded' : 'Authorization needed'}
                  </span>
                </div>
                {deleting === profile.id ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
                    <span>Delete this profile and its approved records?</span>
                    <button
                      className="secondary"
                      disabled={action.busy}
                      onClick={() => setDeleting(null)}
                    >
                      Cancel
                    </button>
                    <button
                      className="danger-button"
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(async () => {
                          await api.deleteProfile(profile.id);
                          onRemove(profile.id);
                          setDeleting(null);
                        }, 'Family profile deleted.')
                      }
                    >
                      Delete profile
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
                    {allowed && (
                      <button
                        className="text-button"
                        onClick={() =>
                          setEditing(editing === profile.id ? null : profile.id)
                        }
                      >
                        {editing === profile.id ? 'Close editor' : 'Edit health details'}
                      </button>
                    )}
                    <button
                      className="text-button"
                      disabled={action.busy}
                      onClick={() => {
                        if (!allowed) {
                          setEditing(profile.id);
                          return;
                        }
                        void action.run(async () => {
                          const updated = await api.updateProfile(profile.id, {
                            authorization: { granted: false, basis: basis(profileKind) },
                          });
                          setEditing(null);
                          onChange(updated);
                        }, 'Authorization withdrawn.');
                      }}
                    >
                      {allowed ? 'Withdraw authorization' : 'Record authorization'}
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        setDeleting(profile.id);
                        setEditing(null);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                )}
                {editing === profile.id && !allowed && (
                  <form
                    className="grid gap-4 min-w-0 inline-editor p-[1rem] [background:#fffaf27a] rounded-[.75rem]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void action.run(async () => {
                        onChange(
                          await api.updateProfile(profile.id, {
                            authorization: { granted: true, basis: basis(profileKind) },
                          }),
                        );
                        setEditing(null);
                      }, 'Authorization recorded.');
                    }}
                  >
                    <label className="switch-line">
                      <input type="checkbox" required />
                      {profileKind === 'minor'
                        ? 'I am this child’s legal guardian.'
                        : 'I have this adult’s permission to manage their profile.'}
                    </label>
                    <button className="secondary" disabled={action.busy}>
                      Save authorization
                    </button>
                  </form>
                )}
                {editing === profile.id && allowed && (
                  <ProfileEditor
                    key={profile.id}
                    details={profile.details}
                    family
                    onSave={async (details) => {
                      onChange(await api.updateProfile(profile.id, { details }));
                      setEditing(null);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!adding && (
        <button
          className="secondary"
          onClick={() => {
            setAdding(true);
            setGranted(false);
          }}
        >
          Add a family member
        </button>
      )}
      {adding && (
        <form
          className="grid gap-4 min-w-0 inline-editor p-[1rem] [background:#fffaf27a] rounded-[.75rem]"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const name = String(fields.get('name') ?? '').trim();
            const relationship = String(fields.get('relationship') ?? '').trim();
            void action.run(async () => {
              const profile = await api.addProfile({
                kind,
                details: { name, relationship },
                ...(granted && { authorization: { granted, basis: basis(kind) } }),
              });
              onChange(profile);
              setAdding(false);
            }, 'Family profile added.');
          }}
        >
          <h3>Add a family member</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label>
              Name
              <input name="name" maxLength={120} required />
            </label>
            <label>
              Relationship
              <input name="relationship" maxLength={120} required />
            </label>
            <label>
              Profile type
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as typeof kind);
                  setGranted(false);
                }}
              >
                <option value="adult">Adult</option>
                <option value="minor">Minor</option>
              </select>
            </label>
          </div>
          <label className="switch-line">
            <input
              type="checkbox"
              checked={granted}
              onChange={(e) => setGranted(e.target.checked)}
            />
            {kind === 'minor'
              ? 'I am this child’s legal guardian.'
              : 'I have this adult’s permission to manage their profile.'}
          </label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
            <button className="primary" disabled={action.busy}>
              {action.busy ? 'Saving…' : 'Add profile'}
            </button>
            <button
              className="secondary"
              type="button"
              disabled={action.busy}
              onClick={() => setAdding(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <ActionFeedback {...action} />
    </div>
  );
}

function PrivacyPanel({
  settings,
  save,
  api,
  profiles,
  onSessionInvalidated,
}: {
  settings: Settings;
  save: (patch: Partial<Settings>) => Promise<void>;
  api: AyuClient;
  profiles: Profile[];
  onSessionInvalidated: () => void;
}) {
  const [prefs, setPrefs] = useState(settings);
  const action = useAction();
  const dirty = privacySettings.some(([key]) => settings[key] !== prefs[key]);
  return (
    <div className="grid gap-4 min-w-0">
      <form
        className="grid gap-4 min-w-0"
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(
            () =>
              save(
                Object.fromEntries(
                  privacySettings
                    .filter(([key]) => settings[key] !== prefs[key])
                    .map(([key]) => [key, prefs[key]]),
                ),
              ),
            'Privacy preferences saved.',
          );
        }}
      >
        <p>
          Changing these preferences ends any active chats. Temporary chats keep messages
          only for the life of the session.
        </p>
        <PrivacyFields
          value={prefs}
          onChange={(key, value) =>
            setPrefs((previous) => ({ ...previous, [key]: value }))
          }
        />
        <button className="secondary" disabled={action.busy || !dirty}>
          {action.busy ? 'Saving…' : 'Save privacy preferences'}
        </button>
        <ActionFeedback {...action} />
      </form>
      <h3>Approved memory</h3>
      <ApprovedMemory
        api={api}
        enabled={settings.memoryEnabled}
        profiles={profiles.filter((p) => p.kind === 'self' || p.authorization?.granted)}
        onSessionInvalidated={onSessionInvalidated}
      />
    </div>
  );
}

export function ProfilePage({
  identity,
  profiles,
  settings,
  loading,
  loadError,
  back,
  motion,
  setMotion,
  persona,
  onPersona,
  language,
  onLanguage,
  onSignIn,
  onSignOut,
  onDelete,
  onProfile,
  onRemove,
  onSettings,
  onReload,
  onContinue,
  pendingChat,
  onInvalidated,
  api,
}: {
  identity: Identity | null;
  profiles: Profile[];
  settings: Settings | null;
  loading: boolean;
  loadError: string;
  back: string;
  motion: MotionPreference;
  setMotion: (value: MotionPreference) => void;
  persona: Persona;
  onPersona: (value: Persona) => Promise<void>;
  language: Settings['language'];
  onLanguage: (value: Settings['language']) => Promise<void>;
  onSignIn: () => void;
  onSignOut: () => Promise<void>;
  onDelete: () => Promise<void>;
  onProfile: (value: Profile, edited?: boolean) => void;
  onRemove: (id: string) => void;
  onSettings: (value: Partial<Settings>) => Promise<void>;
  onReload: () => void;
  onContinue: () => void;
  pendingChat: boolean;
  onInvalidated: () => void;
  api: AyuClient;
}) {
  const self = profiles.find((profile) => profile.kind === 'self');
  const onboarding = self && !isComplete(self.details);
  const [remove, setRemove] = useState(false);
  const action = useAction();
  const preferences = useAction();
  async function saveProfile(details: Profile['details'], prefs?: OnboardingSettings) {
    if (!self) return;
    if (prefs) {
      const changed = Object.fromEntries(
        Object.entries(prefs).filter(
          ([key, value]) => settings?.[key as keyof Settings] !== value,
        ),
      );
      if (Object.keys(changed).length) await onSettings(changed);
    }
    onProfile(await api.updateProfile(self.id, { details }), true);
    if (onboarding) onContinue();
  }
  return (
    <main className="utility profile-page" id="main" tabIndex={-1}>
      <Link
        to={back}
        className="back-link inline-flex items-center gap-[.5rem] min-h-[44px]"
      >
        <ArrowLeft size={18} /> Back
      </Link>
      <header className="utility-heading">
        <h1>{onboarding ? 'Set up your profile' : 'Your profile'}</h1>
        <p>
          {onboarding
            ? 'Add your personal details and choose what Ayu may use in conversations.'
            : 'Manage your profiles, preferences and privacy.'}
        </p>
      </header>
      {pendingChat && identity && self && settings && !onboarding && (
        <div className="notice flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
          <button className="primary" onClick={onContinue}>
            Continue to chat
          </button>
        </div>
      )}
      {loading && (
        <p className="notice" role="status">
          Loading account…
        </p>
      )}
      {loadError && (
        <div className="notice">
          <p role="alert">{loadError}</p>
          <button className="secondary" onClick={onReload}>
            Try again
          </button>
        </div>
      )}
      {!identity && !loading && (
        <section className="settings-section [border-top:1px_solid_#3e617045] guest-section grid gap-[1rem] items-center">
          <UserRound size={24} />
          <div>
            <h2>Sign in to manage your account</h2>
            <p>
              Sign in to personalize greetings, health context, and optional saved chat
              history.
            </p>
          </div>
          <button className="primary" onClick={onSignIn}>
            Sign in
          </button>
        </section>
      )}
      {self &&
        settings &&
        (onboarding ? (
          <section className="settings-section [border-top:1px_solid_#3e617045]">
            <ProfileEditor
              details={self.details}
              initialName={identity?.name}
              settings={settings}
              onSave={saveProfile}
            />
          </section>
        ) : (
          <>
            <details className="settings-section [border-top:1px_solid_#3e617045]" open>
              <summary>
                <h2>Personal and health details</h2>
              </summary>
              <ProfileEditor
                key={'self-' + self.id}
                details={self.details}
                initialName={identity?.name}
                onSave={saveProfile}
              />
            </details>
            <details className="settings-section [border-top:1px_solid_#3e617045]">
              <summary>
                <h2>Family members</h2>
              </summary>
              <FamilyProfiles
                api={api}
                profiles={profiles}
                onChange={(profile) => onProfile(profile, true)}
                onRemove={onRemove}
              />
            </details>
            <details className="settings-section [border-top:1px_solid_#3e617045]">
              <summary>
                <h2>Privacy and memory</h2>
              </summary>
              <PrivacyPanel
                settings={settings}
                save={onSettings}
                api={api}
                profiles={profiles}
                onSessionInvalidated={onInvalidated}
              />
            </details>
          </>
        ))}
      {identity && !onboarding && (
        <section className="settings-section [border-top:1px_solid_#3e617045] grid gap-4 min-w-0">
          <h2>Preferences</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <LanguageSelect
              value={language}
              onChange={(value) =>
                void preferences.run(
                  () => onLanguage(value),
                  'Language preference saved.',
                )
              }
            />
            <label>
              AyuMann appearance
              <select
                disabled={preferences.busy}
                value={persona}
                onChange={(e) => {
                  const value = e.target.value as Persona;
                  void preferences.run(() => onPersona(value), 'Appearance saved.');
                }}
              >
                <option value="masculine">Masculine Ayu</option>
                <option value="feminine">Feminine Ayu</option>
              </select>
            </label>
            <label>
              Animation
              <select
                value={motion}
                onChange={(e) => setMotion(e.target.value as MotionPreference)}
              >
                <option value="system">Follow device setting</option>
                <option value="off">Off</option>
              </select>
            </label>
          </div>
          <p className="hint">The website interface is in English.</p>
          <ActionFeedback {...preferences} />
        </section>
      )}
      {identity && (
        <section className="settings-section [border-top:1px_solid_#3e617045] grid gap-4 min-w-0">
          <h2>Account</h2>
          <p className="flex items-center gap-2 wrap-anywhere">
            <ShieldCheck size={16} />
            {identity.email}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
            <button
              className="secondary"
              disabled={action.busy}
              onClick={() => void action.run(onSignOut)}
            >
              Sign out
            </button>
            {!remove && (
              <button
                className="text-button"
                disabled={action.busy || loading || !settings}
                onClick={() => setRemove(true)}
              >
                Delete AyuMitra data
              </button>
            )}
          </div>
          {remove && (
            <div className="notice grid gap-4 min-w-0">
              <p>
                This permanently deletes the AyuMitra profiles and approved memory for
                this account. Your Neon Auth sign-in remains active until you sign out.
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
                <button
                  className="secondary"
                  disabled={action.busy}
                  onClick={() => setRemove(false)}
                >
                  Cancel
                </button>
                <button
                  className="danger-button"
                  disabled={action.busy}
                  onClick={() => void action.run(onDelete)}
                >
                  Delete AyuMitra data
                </button>
              </div>
            </div>
          )}
          <ActionFeedback {...action} />
        </section>
      )}
    </main>
  );
}
