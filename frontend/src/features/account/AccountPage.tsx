// The sign-up and sign-in page: email, emailed code, password, then a few details about the person.
// App shows it whenever someone who is not signed in opens a chat, Medicines or their profile.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Eye, EyeOff, Minus, PhoneCall, Plus, Sparkles } from 'lucide-react';
import { accountApi, type Member } from '../../services/accountClient';
import { errorText, ApiError, type Module } from '../../services/api';
import { healthFields, Tags } from '../profile/HealthFields';
import {
  newLocalProfile,
  type LocalProfile,
  type LocalThread,
} from '../profile/local-profile-store';
import { brokenPasswordRules, passwordRules, suggestPassword } from './password-rules';
import { bounce, celebrate, shake, wave } from './account-effects';
import './account.css';

type Step = 'create' | 'sign-in' | 'forgot' | 'code' | 'password' | 'about' | 'health' | 'privacy';
/** What the person was trying to do when they were asked to sign in. */
export interface SignInRequest {
  chat?: Module;
  voice?: boolean;
  page?: string;
  /** Opens on "Sign in" instead of "Create account". */
  returning?: boolean;
}
export interface DeviceData {
  profile: LocalProfile | null;
  chats: LocalThread[];
}
const stages = ['Email', 'Password', 'About you'];
const stageOf: Partial<Record<Step, number>> = {
  create: 0,
  code: 0,
  password: 1,
  about: 2,
  health: 2,
  privacy: 2,
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path fill="#FBBC05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33Z" />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}

function CodeBoxes({
  value,
  wrong,
  right,
  onChange,
}: {
  value: string;
  wrong: boolean;
  right: boolean;
  onChange: (value: string) => void;
}) {
  const boxes = useRef<HTMLDivElement>(null);
  const before = useRef(value);
  useEffect(() => {
    const old = before.current;
    before.current = value;
    if (value.length <= old.length) return;
    const first = [...value].findIndex((digit, index) => digit !== old[index]);
    bounce([...boxes.current!.children].slice(first, value.length));
  }, [value]);
  function type(text: string) {
    const digits = text.replace(/\D/g, '');
    // After a wrong code, typing starts again from the first box.
    const again = wrong && value.length === 6 && digits.length > 6 && digits.startsWith(value);
    onChange((again ? digits.slice(6) : digits).slice(0, 6));
  }
  return (
    <div className="acct-code" data-wrong={wrong} data-right={right}>
      <div ref={boxes} aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <span key={index} data-next={index === Math.min(value.length, 5)}>
            {value[index]}
          </span>
        ))}
      </div>
      <input
        aria-label="6-digit code"
        aria-describedby="acct-problem"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        readOnly={right}
        value={value}
        onChange={(event) => type(event.target.value)}
      />
    </div>
  );
}

function NewPassword({
  value,
  personal,
  refused,
  saved,
  onChange,
}: {
  value: string;
  personal: string[];
  refused: boolean;
  saved: boolean;
  onChange: (value: string) => void;
}) {
  const [shown, setShown] = useState(false);
  const [suggested, setSuggested] = useState(false);
  const broken = brokenPasswordRules(value, personal);
  const strong = !broken.length;
  const level = !value
    ? 0
    : strong
      ? [...value].length >= 16
        ? 4
        : 3
      : passwordRules.length - broken.length >= 4 && value.length >= 8
        ? 2
        : 1;
  return (
    <>
      <div>
        <label htmlFor="acct-password">Password</label>
        <div
          className="acct-password"
          data-state={strong ? 'strong' : refused ? 'refused' : undefined}
        >
          <input
            id="acct-password"
            type={shown && !saved ? 'text' : 'password'}
            readOnly={saved}
            autoComplete="new-password"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={128}
            autoFocus
            aria-describedby="acct-strength acct-problem"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <button
            type="button"
            aria-label={shown && !saved ? 'Hide password' : 'Show password'}
            onClick={() => setShown(!shown)}
          >
            {shown && !saved ? <Eye size={21} /> : <EyeOff size={21} />}
          </button>
        </div>
        <div className="acct-meter" data-level={level} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <p className="acct-strength" data-level={level}>
          Strength{' '}
          <b id="acct-strength" aria-live="polite">
            {['Not started', 'Weak', 'Almost there', 'Strong', 'Very strong'][level]}
          </b>
        </p>
      </div>
      <ul className="acct-rules">
        {passwordRules.map(([rule, label]) => {
          const met = !broken.includes(rule);
          return (
            <li key={rule} data-state={met ? 'met' : refused ? 'missing' : undefined}>
              <i aria-hidden="true">{met && <Check size={12} strokeWidth={3.4} />}</i>
              <span>
                {label}
                <span className="sr-only">{met ? ', done' : ', still needed'}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="secondary acct-suggest"
        disabled={saved}
        onClick={() => {
          onChange(suggestPassword(personal));
          setShown(true);
          setSuggested(true);
        }}
      >
        <Sparkles size={18} aria-hidden="true" />
        {suggested ? 'Suggest another' : 'Suggest a strong password'}
      </button>
    </>
  );
}

/** Height in centimetres or in feet and inches, and weight. Both can be left empty. */
function BodySize({
  value,
  onChange,
}: {
  value: LocalProfile;
  onChange: (part: Partial<LocalProfile>) => void;
}) {
  const number = (key: 'heightCm' | 'heightFt' | 'heightIn' | 'weightKg', name: string) => (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      aria-label={name}
      placeholder={key === 'heightFt' ? 'ft' : key === 'heightIn' ? 'in' : undefined}
      value={value[key] ?? ''}
      onChange={(event) =>
        onChange({ [key]: event.target.value === '' ? null : Number(event.target.value) })
      }
    />
  );
  return (
    <div className="acct-body">
      <div role="group" aria-label="Height">
        <p>
          Height
          <span className="acct-units" role="group" aria-label="Height unit">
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
          </span>
        </p>
        <div className="acct-height">
          {value.heightUnit === 'cm' ? (
            number('heightCm', 'Height (cm)')
          ) : (
            <>
              {number('heightFt', 'Feet')}
              {number('heightIn', 'Inches')}
            </>
          )}
        </div>
      </div>
      <div>
        <p>Weight (kg)</p>
        {number('weightKg', 'Weight (kg)')}
      </div>
    </div>
  );
}

/** The four health lists as short rows. Only the row being filled in is open. */
function HealthRows({
  value,
  onChange,
}: {
  value: LocalProfile;
  onChange: (part: Partial<LocalProfile>) => void;
}) {
  const [open, setOpen] = useState('');
  return (
    <div className="acct-health">
      {healthFields.map(([key, label, suggestions]) => (
        <div key={key}>
          <button
            type="button"
            className="acct-row"
            aria-expanded={open === key}
            onClick={() => setOpen(open === key ? '' : key)}
          >
            <span>
              {label}
              {value[key].length > 0 && open !== key && <small>{value[key].join(', ')}</small>}
            </span>
            {open === key ? (
              <Minus size={18} aria-hidden="true" />
            ) : (
              <Plus size={18} aria-hidden="true" />
            )}
          </button>
          {open === key && (
            <Tags
              label={label}
              suggestions={suggestions}
              value={value[key]}
              onChange={(next) => onChange({ [key]: next })}
            />
          )}
        </div>
      ))}
    </div>
  );
}

const outside = (value: number | null, min: number, max: number) =>
  value !== null && (value < min || value > max);

export function AccountPage({
  member,
  request,
  deviceData,
  onMember,
  onFinish,
  onUrgent,
  onPrivacy,
}: {
  /** Someone already signed in who still has steps left, for example after coming from Google. */
  member: Member | null;
  request: SignInRequest;
  deviceData: DeviceData;
  /** Resolves to true when this person already has a saved profile and needs no more steps. */
  onMember: (member: Member) => Promise<boolean>;
  onFinish: (profile: LocalProfile, moveChats: boolean) => Promise<void>;
  onUrgent: () => void;
  onPrivacy: () => void;
}) {
  const [step, setStep] = useState<Step>(
    member?.ready ? 'about' : request.returning ? 'sign-in' : 'create',
  );
  const [email, setEmail] = useState(member?.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);
  /** Which step has just been completed, while its green answer is on screen. */
  const [done, setDone] = useState<'code' | 'password' | null>(null);
  const [wait, setWait] = useState(0);
  // After "Forgot password?" a new password is asked for even though one already exists.
  const [replacing, setReplacing] = useState(false);
  const [person, setPerson] = useState(member);
  const [draft, setDraft] = useState<LocalProfile>(() => ({
    ...(deviceData.profile ?? newLocalProfile('', '')),
    name: deviceData.profile?.name || member?.name || '',
    healthConsent: deviceData.profile?.healthConsent ?? false,
  }));
  const [agreed, setAgreed] = useState(false);
  const [move, setMove] = useState<boolean | null>(deviceData.chats.length ? null : false);
  const heading = useRef<HTMLHeadingElement>(null);
  const card = useRef<HTMLElement>(null);
  const shownStep = useRef(step);

  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    if (step !== 'code' && step !== 'password') heading.current?.focus();
  }, [step]);
  useEffect(() => {
    if (!wait) return;
    const timer = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  function go(next: Step) {
    setProblem('');
    setNote('');
    setRefused(false);
    setStep(next);
  }
  /** Says what is wrong, with a small shake on the code and password screens. */
  function refuse(text: string) {
    setProblem(text);
    const field = card.current?.querySelector('.acct-code, .acct-password');
    shake(field);
    field?.querySelector('input')?.focus();
  }
  /** Shows the green answer for a moment before the next step opens. */
  async function succeed(finished: 'code' | 'password') {
    setDone(finished);
    const find = (selector: string) => card.current?.querySelectorAll(selector) ?? [];
    if (finished === 'code') wave(find('.acct-code span'), 10);
    else {
      wave(find('.acct-meter i'), 5);
      wave(find('.acct-rules li > i'), 4);
    }
    await celebrate();
  }
  async function attempt(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setProblem('');
    setNote('');
    try {
      await work();
    } catch (error) {
      refuse(errorText(error));
      if (error instanceof ApiError && error.code === 'confirm_email_first') {
        setCode('');
        setStep('create');
      }
    } finally {
      setDone(null);
      setBusy(false);
    }
  }
  const submit = (work: () => Promise<void>) => (event: FormEvent) => {
    event.preventDefault();
    void attempt(work);
  };
  function showCode() {
    setCode('');
    setPassword('');
    setWait(30);
    go('code');
  }
  /** Stops with a plain message under the field instead of the browser's own pop-up. */
  function checkEmail() {
    if (!email.trim()) throw new Error('Enter your email.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      throw new Error('Check the email. It should look like asha@gmail.com.');
  }
  async function askForCode() {
    checkEmail();
    await accountApi.sendCode(email);
    showCode();
  }
  async function arrive(next: Member) {
    setPerson(next);
    if (await onMember(next)) return;
    setDraft((current) => ({ ...current, name: current.name || next.name }));
    go('about');
  }

  const main = (title: string, lead: ReactNode, children: ReactNode) => (
    <>
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      <p className="acct-lead">{lead}</p>
      {children}
    </>
  );
  const problemLine = (
    <p className="acct-problem" id="acct-problem" role="alert">
      {problem}
    </p>
  );
  const emailField = (
    <label>
      Email
      <input
        type="email"
        autoComplete="email"
        required
        maxLength={254}
        value={email}
        onChange={(event) => {
          setEmail(event.target.value);
          setProblem('');
        }}
      />
    </label>
  );
  const googleButton = (
    <>
      <button
        type="button"
        className="secondary acct-google"
        disabled={busy}
        onClick={() =>
          void attempt(async () => {
            window.location.assign((await accountApi.google()).url);
          })
        }
      >
        <GoogleMark /> Continue with Google
      </button>
      <p className="acct-or">or</p>
    </>
  );
  const doneLabel = (text: string) => (
    <>
      <Check size={18} strokeWidth={3} aria-hidden="true" /> {text}
    </>
  );
  const stage = replacing ? undefined : done === 'password' ? 2 : stageOf[step];

  return (
    <main id="main" tabIndex={-1} className="acct">
      <aside className="acct-side">
        <h2>{stage === undefined ? 'Welcome back.' : 'Your health talks stay yours.'}</h2>
        {stage !== undefined && (
          <ol>
            {stages.map((label, index) => (
              <li
                key={label}
                aria-current={index === stage ? 'step' : undefined}
                data-done={index < stage}
              >
                <i aria-hidden="true">
                  {index < stage ? <Check size={15} strokeWidth={3} /> : index + 1}
                </i>
                {label}
              </li>
            ))}
          </ol>
        )}
        <button type="button" className="acct-urgent" onClick={onUrgent}>
          <PhoneCall size={16} aria-hidden="true" /> Emergency help, no account needed
        </button>
      </aside>
      <p className="sr-only" role="status">
        {done && (done === 'code' ? 'Email confirmed' : 'Password saved')}
      </p>
      <section className="acct-card" ref={card} data-step={step}>
        {step === 'create' &&
          main(
            'Welcome to AyuMitra',
            request.chat
              ? request.voice
                ? `Talking with ${request.chat === 'mann' ? 'AyuMann' : 'AyuTann'} needs an account. It is free.`
                : `Create a free account to chat with ${request.chat === 'mann' ? 'AyuMann' : 'AyuTann'}.`
              : 'Create a free account to start.',
            <>
              {googleButton}
              <form noValidate onSubmit={submit(askForCode)}>
                {emailField}
                {problemLine}
                <button className="primary" disabled={busy}>
                  {busy ? 'Sending…' : 'Email me a code'}
                </button>
              </form>
              <p className="acct-switch">
                Already have an account?{' '}
                <button type="button" onClick={() => go('sign-in')}>
                  Sign in
                </button>
              </p>
            </>,
          )}
        {step === 'sign-in' &&
          main(
            'Sign in',
            'Good to see you again.',
            <>
              {googleButton}
              <form
                noValidate
                onSubmit={submit(async () => {
                  checkEmail();
                  if (!password) throw new Error('Enter your password.');
                  const result = await accountApi.signIn(email, password);
                  setReplacing(false);
                  if (result.user) await arrive(result.user);
                  else showCode();
                })}
              >
                {emailField}
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                {problemLine}
                <button className="primary" disabled={busy}>
                  {busy ? 'Checking…' : 'Sign in'}
                </button>
              </form>
              <p className="acct-switch">
                <button type="button" onClick={() => go('forgot')}>
                  Forgot password?
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPassword('');
                    go('create');
                  }}
                >
                  Create an account
                </button>
              </p>
            </>,
          )}
        {step === 'forgot' &&
          main(
            'Choose a new password',
            'First we email you a code, to be sure it is you.',
            <>
              <form
                noValidate
                onSubmit={submit(async () => {
                  setReplacing(true);
                  await askForCode();
                })}
              >
                {emailField}
                {problemLine}
                <button className="primary" disabled={busy}>
                  {busy ? 'Sending…' : 'Email me a code'}
                </button>
              </form>
              <p className="acct-switch">
                <button type="button" onClick={() => go('sign-in')}>
                  Back to sign in
                </button>
              </p>
            </>,
          )}
        {step === 'code' &&
          main(
            'Check your email',
            <>
              We sent a 6-digit code to <b>{email.trim()}</b>
            </>,
            <form
              noValidate
              onSubmit={submit(async () => {
                if (code.length < 6) {
                  refuse('Enter all 6 digits.');
                  return;
                }
                const { user } = await accountApi.confirm(email, code);
                await succeed('code');
                setPerson(user);
                if (user.ready && !replacing) await arrive(user);
                else go('password');
              })}
            >
              <CodeBoxes
                value={code}
                wrong={Boolean(problem)}
                right={done === 'code'}
                onChange={(value) => {
                  setCode(value);
                  setProblem('');
                }}
              />
              {problemLine}
              <p className="acct-note" role="status">
                {note}
              </p>
              <button className="primary" disabled={busy} data-done={done === 'code'}>
                {done ? doneLabel('Email confirmed') : busy ? 'Checking…' : 'Confirm email'}
              </button>
              <p className="acct-switch">
                <button
                  type="button"
                  disabled={busy || wait > 0}
                  onClick={() =>
                    void attempt(async () => {
                      await accountApi.sendCode(email);
                      setCode('');
                      setWait(30);
                      setNote('A new code is on its way.');
                    })
                  }
                >
                  {wait > 0 ? `Send again in ${wait} s` : 'Send again'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(done)}
                  onClick={() => go(replacing ? 'forgot' : 'create')}
                >
                  Change email
                </button>
              </p>
              <p className="acct-hint">Not there after a minute? Look in your spam folder.</p>
            </form>,
          )}
        {step === 'password' &&
          main(
            replacing ? 'Create a new password' : 'Create your password',
            'It protects your chats with AyuTann and AyuMann.',
            <form
              noValidate
              onSubmit={submit(async () => {
                const broken = brokenPasswordRules(password, [email, person?.name ?? '']);
                if (broken.length) {
                  setRefused(true);
                  const label = passwordRules.find(([rule]) => rule === broken[0])![1];
                  refuse(
                    password
                      ? 'Not saved yet. Still needed: ' +
                          label[0].toLowerCase() +
                          label.slice(1) +
                          '.'
                      : 'Enter a password first.',
                  );
                  return;
                }
                const { user } = await accountApi.setPassword(password);
                await succeed('password');
                setPassword('');
                setReplacing(false);
                await arrive(user);
              })}
            >
              <input
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                autoComplete="username"
                value={email}
                readOnly
              />
              <NewPassword
                value={password}
                personal={[email, person?.name ?? '']}
                refused={refused}
                saved={done === 'password'}
                onChange={(value) => {
                  setPassword(value);
                  setProblem('');
                  setRefused(false);
                }}
              />
              {problemLine}
              <button className="primary" disabled={busy} data-done={done === 'password'}>
                {done ? doneLabel('Password saved') : busy ? 'Saving…' : 'Save password'}
              </button>
            </form>,
          )}
        {step === 'about' &&
          main(
            'What should we call you?',
            'Ayu uses this to talk to you properly.',
            <form
              noValidate
              onSubmit={submit(async () => {
                if (!draft.name.trim()) setProblem('Enter your name.');
                else if (draft.age === null) setProblem('Enter your age.');
                else if (draft.age < 18)
                  setProblem('AyuMitra accounts are for people aged 18 and over.');
                else if (draft.age > 120) setProblem('Please check the age.');
                else if (
                  draft.heightUnit === 'cm'
                    ? outside(draft.heightCm, 90, 260)
                    : outside(draft.heightFt, 3, 8) || outside(draft.heightIn, 0, 11.99)
                )
                  setProblem('Please check the height, or leave it empty.');
                else if (outside(draft.weightKg, 20, 400))
                  setProblem('Please check the weight, or leave it empty.');
                else {
                  // Someone exactly 5 feet tall may leave the inches empty.
                  if (draft.heightFt !== null && draft.heightIn === null)
                    setDraft({ ...draft, heightIn: 0 });
                  go('health');
                }
              })}
            >
              <label>
                Name
                <input
                  autoComplete="given-name"
                  maxLength={60}
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </label>
              <div className="acct-pair">
                <label>
                  Age
                  <input
                    type="number"
                    inputMode="numeric"
                    min={18}
                    max={120}
                    value={draft.age ?? ''}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        age:
                          event.target.value === '' ? null : Math.floor(Number(event.target.value)),
                      })
                    }
                  />
                </label>
                <label>
                  Gender
                  <select
                    value={draft.gender}
                    onChange={(event) =>
                      setDraft({ ...draft, gender: event.target.value as LocalProfile['gender'] })
                    }
                  >
                    {['Female', 'Male', 'Non-binary', 'Prefer not to say'].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              </div>
              <BodySize
                value={draft}
                onChange={(part) => {
                  setDraft({ ...draft, ...part });
                  setProblem('');
                }}
              />
              <p className="acct-optional">Height and weight are optional.</p>
              {problemLine}
              <button className="primary">Next</button>
            </form>,
          )}
        {step === 'health' &&
          main(
            'Anything Ayu should know?',
            'Optional. You can also add these later in Profile.',
            <form
              onSubmit={(event) => {
                event.preventDefault();
                go('privacy');
              }}
            >
              <HealthRows value={draft} onChange={(part) => setDraft({ ...draft, ...part })} />
              <label className="acct-tick">
                <input
                  type="checkbox"
                  checked={draft.healthConsent}
                  onChange={(event) => setDraft({ ...draft, healthConsent: event.target.checked })}
                />
                <span>
                  Let AyuTann use my health details in its answers. They go to Google’s AI without
                  my name.
                </span>
              </label>
              <button className="primary">
                {healthFields.some(([key]) => draft[key].length) ? 'Next' : 'Skip for now'}
              </button>
              <p className="acct-switch">
                <button type="button" onClick={() => go('about')}>
                  Back
                </button>
              </p>
            </form>,
          )}
        {step === 'privacy' &&
          main(
            'Your data, your choice',
            'This is what AyuMitra keeps for you.',
            <form
              noValidate
              onSubmit={submit(async () => {
                if (move === null) setProblem('Choose what to do with the chats on this device.');
                else if (!agreed) setProblem('Please read and agree to the privacy policy.');
                else
                  await onFinish(
                    {
                      ...draft,
                      name: draft.name.trim(),
                      email: person?.email ?? email.trim(),
                      onboarded: true,
                    },
                    move,
                  );
              })}
            >
              <ul className="acct-points">
                {[
                  'Your profile and chats are saved to your account',
                  'AyuTann and AyuMann keep small notes from your chats, like “had a fever”, so they can ask how you are. You can turn this off in Profile',
                  'Temporary Chat is never saved',
                  'Delete any chat, or everything, any time',
                ].map((point) => (
                  <li key={point}>
                    <Check size={18} aria-hidden="true" /> {point}
                  </li>
                ))}
              </ul>
              {deviceData.chats.length > 0 && (
                <fieldset className="acct-move">
                  <legend>
                    {deviceData.chats.length === 1
                      ? '1 chat was found on this device'
                      : deviceData.chats.length + ' chats were found on this device'}
                  </legend>
                  <label>
                    <input
                      type="radio"
                      name="move"
                      checked={move === true}
                      onChange={() => setMove(true)}
                    />
                    They are mine. Move them to my account
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="move"
                      checked={move === false}
                      onChange={() => setMove(false)}
                    />
                    Leave them out
                  </label>
                </fieldset>
              )}
              <div className="acct-tick">
                <input
                  id="acct-agree"
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => setAgreed(event.target.checked)}
                />
                <span>
                  <label htmlFor="acct-agree">I agree to the</label>{' '}
                  <button type="button" onClick={onPrivacy}>
                    privacy policy
                  </button>
                </span>
              </div>
              {problemLine}
              <button className="primary" disabled={busy}>
                {busy ? 'Saving…' : 'Start chatting'}
              </button>
              <p className="acct-switch">
                <button type="button" onClick={() => go('health')}>
                  Back
                </button>
              </p>
            </form>,
          )}
      </section>
    </main>
  );
}
