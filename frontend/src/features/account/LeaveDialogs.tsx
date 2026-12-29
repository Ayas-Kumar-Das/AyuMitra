// Every way of leaving: signing out, which asks once, deleting everything, which asks why,
// explains what disappears and then needs a button to be held down, and leaving unsaved changes.

import { useEffect, useRef, useState } from 'react';
import { Modal } from '../../components/Modal';
import { errorText } from '../../services/api';
import { accountsOn, type LeavingReason } from '../../services/accountClient';
import './account.css';

export const holdSeconds = 3;
const reasonLabels: [LeavingReason, string][] = [
  ['not-useful', 'It did not help me'],
  ['wrong-answers', 'Answers were wrong'],
  ['hard-to-use', 'Hard to use'],
  ['privacy', 'Worried about privacy'],
  ['just-trying', 'I was only trying it'],
  ['other', 'Something else'],
];

export function SignOutDialog({
  onClose,
  onSignOut,
}: {
  onClose: () => void;
  onSignOut: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  return (
    <Modal title="Sign out?" kind="leave-dialog" onClose={onClose}>
      <div className="dialog-body leave-body">
        <p>Your profile and chats stay safe in your account. Sign in again to see them.</p>
        {problem && (
          <p role="alert" className="error">
            {problem}
          </p>
        )}
        <div className="leave-actions">
          <button className="secondary" disabled={busy} onClick={onClose}>
            Stay signed in
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setProblem('');
              onSignOut().catch((error) => {
                setProblem(errorText(error));
                setBusy(false);
              });
            }}
          >
            {busy ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Asked when someone leaves the profile page with changes they have not saved. */
export function UnsavedDialog({
  saving,
  onStay,
  onLeave,
  onSave,
}: {
  saving: boolean;
  onStay: () => void;
  onLeave: () => void;
  onSave: () => void;
}) {
  return (
    <Modal title="Save your changes?" kind="leave-dialog" onClose={onStay}>
      <div className="dialog-body leave-body">
        <p>You changed your profile but have not saved it yet.</p>
        <div className="leave-actions">
          <button className="secondary" disabled={saving} onClick={onLeave}>
            Leave without saving
          </button>
          <button className="primary" disabled={saving} onClick={onSave}>
            {saving ? 'Saving…' : 'Save and leave'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Works with a finger, a mouse, or by holding Space or Enter. Letting go early resets it. */
function HoldButton({ label, busy, onHeld }: { label: string; busy: boolean; onHeld: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const frame = useRef(0);
  const [holding, setHolding] = useState(false);
  const fill = (part: number) =>
    button.current?.style.setProperty('--held', Math.min(part, 1) * 100 + '%');
  function stop() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setHolding(false);
    fill(0);
  }
  function start() {
    if (frame.current || busy) return;
    setHolding(true);
    const began = performance.now();
    const tick = (now: number) => {
      const part = (now - began) / (holdSeconds * 1000);
      fill(part);
      if (part < 1) {
        frame.current = requestAnimationFrame(tick);
        return;
      }
      frame.current = 0;
      setHolding(false);
      onHeld();
    };
    frame.current = requestAnimationFrame(tick);
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // After a failed attempt the bar empties again.
  useEffect(() => {
    if (!busy) fill(0);
  }, [busy]);
  const text = busy ? 'Deleting…' : holding ? 'Keep holding…' : label;
  return (
    <button
      ref={button}
      type="button"
      className="hold-button"
      disabled={busy}
      onPointerDown={(event) => {
        if (event.button === 0) start();
      }}
      onPointerUp={() => frame.current && stop()}
      onPointerLeave={() => frame.current && stop()}
      onPointerCancel={() => frame.current && stop()}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) start();
      }}
      onKeyUp={() => frame.current && stop()}
      onBlur={() => frame.current && stop()}
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{text}</span>
      <span className="hold-fill" aria-hidden="true">
        {text}
      </span>
    </button>
  );
}

export function DeleteDialog({
  onClose,
  onDelete,
}: {
  onClose: () => void;
  onDelete: (reasons: LeavingReason[], note: string) => Promise<void>;
}) {
  const [asking, setAsking] = useState(accountsOn);
  const [reasons, setReasons] = useState<LeavingReason[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const close = () => {
    if (!busy) onClose();
  };
  if (asking)
    return (
      <Modal title="Why are you leaving?" kind="leave-dialog" onClose={close}>
        <div className="dialog-body leave-body">
          <p>Optional. Your answer is kept without your name or email.</p>
          <fieldset className="leave-reasons" aria-label="Reasons for leaving">
            {reasonLabels.map(([value, label]) => (
              <label key={value}>
                <input
                  className="sr-only"
                  type="checkbox"
                  checked={reasons.includes(value)}
                  onChange={(event) =>
                    setReasons(
                      event.target.checked
                        ? [...reasons, value]
                        : reasons.filter((item) => item !== value),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label>
            What could we do better?
            <textarea
              rows={3}
              maxLength={300}
              value={note}
              placeholder="Please do not write names or health details here"
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <div className="leave-actions">
            <button className="primary" onClick={onClose}>
              Keep my account
            </button>
            <button className="danger-button" onClick={() => setAsking(false)}>
              Continue
            </button>
          </div>
        </div>
      </Modal>
    );
  return (
    <Modal title="Delete everything for good?" kind="leave-dialog" onClose={close}>
      <div className="dialog-body leave-body">
        <ul className="leave-list">
          {accountsOn && <li>Your account and sign-in details</li>}
          <li>Your profile, health details and family members</li>
          <li>All your chats with AyuTann and AyuMann</li>
        </ul>
        <p>This cannot be undone, not even by us. You can download a copy of your data first.</p>
        {problem && (
          <p role="alert" className="error">
            {problem}
          </p>
        )}
        <HoldButton
          label="Hold to delete everything"
          busy={busy}
          onHeld={() => {
            setBusy(true);
            setProblem('');
            onDelete(reasons, note).catch((error) => {
              setProblem(errorText(error));
              setBusy(false);
            });
          }}
        />
        <p className="leave-hint">
          Hold for {holdSeconds} seconds until the bar is full. Let go to stop.
        </p>
        <button className="secondary" disabled={busy} onClick={close}>
          Keep my {accountsOn ? 'account' : 'profile'}
        </button>
      </div>
    </Modal>
  );
}
