// Shows email sign-in controls and passes an authenticated identity back to the app.

import { useState, type FormEvent } from 'react';
import {
  authAvailable,
  getAuth,
  restoreIdentity,
  verifyEmail,
  type Identity,
} from '../services/auth';
import { Modal } from '../components/Modal';

export function AuthDialog({
  expired,
  onClose,
  onAuthenticated,
  onUrgent,
}: {
  expired: boolean;
  onClose: () => void;
  onAuthenticated: (identity: Identity) => void;
  onUrgent: () => void;
}) {
  const [create, setCreate] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [verification, setVerification] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authAvailable || pending) return;
    setPending(true);
    setError('');
    setNotice('');
    const password = String(new FormData(event.currentTarget).get('password') ?? '');
    try {
      if (create && !name.trim()) {
        setError('Enter your name.');
        return;
      }
      const auth = await getAuth();
      if (!auth) return;
      const credentials = { email: email.trim().toLowerCase(), password };
      const result = create
        ? await auth.signUp.email({
            ...credentials,
            name: name.trim(),
            callbackURL: window.location.origin + '/profile',
          })
        : await auth.signIn.email(credentials);
      if (result.error) {
        if (result.error.code === 'EMAIL_NOT_VERIFIED') setVerification(true);
        setError(
          result.error.message ?? 'Unable to sign in. Check your details and try again.',
        );
        return;
      }
      const identity = await restoreIdentity(true);
      if (identity) onAuthenticated(identity);
      else if (create) {
        setCreate(false);
        setVerification(true);
        setNotice('Check your email for verification, then sign in.');
      } else
        setError(
          'Sign-in could not be confirmed. Check your browser cookie settings and try again.',
        );
    } catch {
      setError('Could not reach the sign-in service. Try again.');
    } finally {
      setPending(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authAvailable || pending) return;
    setPending(true);
    setError('');
    setNotice('');
    const otp = String(new FormData(event.currentTarget).get('otp') ?? '').replace(
      /[^0-9]/g,
      '',
    );
    try {
      const failure = await verifyEmail(email.trim().toLowerCase(), otp);
      if (failure)
        setError(failure.message ?? 'Check the verification code and try again.');
      else {
        setVerification(false);
        setNotice('Email verified. Sign in to continue.');
      }
    } catch {
      setError('Could not verify the code. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      title={create ? 'Create your account' : 'Sign in to AyuMitra'}
      subtitle={
        expired ? 'Your sign-in session expired. Sign in again to continue.' : undefined
      }
      onClose={onClose}
    >
      <div className="dialog-body grid gap-4 min-w-0">
        {!authAvailable && (
          <p className="notice" role="status">
            Account sign-in is unavailable in this environment. The site owner can connect
            it to Neon Auth.
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        <form onSubmit={submit} className="grid gap-4 min-w-0">
          <fieldset
            disabled={pending || !authAvailable}
            className="grid gap-4 min-w-0 border-0 p-0 m-0"
          >
            {create && (
              <label>
                Your name
                <input
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  required
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={create ? 'new-password' : 'current-password'}
                minLength={create ? 8 : undefined}
                maxLength={128}
                required
              />
            </label>
            <button className="primary" type="submit">
              {pending ? 'Please wait…' : create ? 'Create account' : 'Sign in'}
            </button>
          </fieldset>
        </form>
        {verification && (
          <form onSubmit={verify} className="grid gap-4 min-w-0">
            <label>
              Email verification code
              <input
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
              />
            </label>
            <button className="secondary" disabled={pending || !authAvailable}>
              Verify code
            </button>
          </form>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0 auth-links">
          <button
            type="button"
            className="text-button"
            disabled={pending}
            onClick={() => {
              setCreate(!create);
              setError('');
              setNotice('');
              setVerification(false);
            }}
          >
            {create ? 'Already have an account? Sign in' : 'Create an account'}
          </button>
          <button type="button" className="text-button" onClick={onUrgent}>
            Urgent help
          </button>
        </div>
      </div>
    </Modal>
  );
}
