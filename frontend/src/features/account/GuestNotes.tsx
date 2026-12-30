// What someone without an account sees in a chat: what they can try before the first message, how
// many messages are left, and how to continue once those are used.

import { LockKeyhole } from 'lucide-react';
import type { Module } from '../../services/api';
import './guest-notes.css';

export interface GuestActions {
  onSignUp: () => void;
  onSignIn: () => void;
  /** Voice and dictation open the free sign-up instead. */
  onVoice: () => void;
}
const nameOf = (module: Module) => (module === 'mann' ? 'AyuMann' : 'AyuTann');

/** Shown above an empty chat, before anything is sent. */
export function GuestWelcome({
  module,
  limit,
  left,
  onSignUp,
}: {
  module: Module;
  limit: number;
  left: number;
  onSignUp: () => void;
}) {
  return (
    <div className="guest-welcome" role="note">
      <p>
        <strong>
          {left === limit
            ? `You can send ${limit} messages to ${nameOf(module)} without an account.`
            : `You have ${left} of ${limit} messages left without an account.`}
        </strong>{' '}
        <span>This chat will not be saved.</span>
      </p>
      <p>Sign up to keep chatting, save your chats and use voice.</p>
      <button type="button" className="secondary" onClick={onSignUp}>
        Create free account
      </button>
    </div>
  );
}

/** The line above the message box while messages are being used. */
export function GuestCount({ left, onSignUp }: { left: number; onSignUp: () => void }) {
  return (
    <p className="guest-count" role="status" data-low={left <= 3}>
      <span>
        {left} free {left === 1 ? 'message' : 'messages'} left
      </span>
      <button type="button" className="text-button" onClick={onSignUp}>
        Sign up free
      </button>
    </p>
  );
}

/** Takes the place of the message box when nothing is left. */
export function GuestFinished({
  module,
  onSignUp,
  onSignIn,
  onUrgent,
}: {
  module: Module;
  onSignUp: () => void;
  onSignIn: () => void;
  onUrgent: () => void;
}) {
  return (
    <section className="guest-finished" aria-labelledby="guest-finished-title">
      <LockKeyhole size={22} strokeWidth={1.7} aria-hidden="true" />
      <div>
        <h3 id="guest-finished-title">Your free messages with {nameOf(module)} are used up</h3>
        <p>Create a free account to keep chatting, save your chats and use voice.</p>
      </div>
      <div className="guest-actions">
        <button type="button" className="primary" onClick={onSignUp}>
          Create free account
        </button>
        <button type="button" className="secondary" onClick={onSignIn}>
          Sign in
        </button>
      </div>
      <button type="button" className="text-button guest-urgent" onClick={onUrgent}>
        Emergency help
      </button>
    </section>
  );
}
