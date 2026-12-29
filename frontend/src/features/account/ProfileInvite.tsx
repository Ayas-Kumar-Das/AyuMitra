// What the Profile page shows before someone signs in: an empty health card for them and their
// family, what filling it in gives them, and the two ways to continue.

import { FileText, MessageCircleHeart, UsersRound } from 'lucide-react';
import './profile-invite.css';

const reasons = [
  {
    icon: MessageCircleHeart,
    title: 'Answers that fit you',
    text: 'Allow it, and AyuTann keeps your allergies and medicines in mind when it answers.',
  },
  {
    icon: UsersRound,
    title: 'Your family too',
    text: 'Add your parents once. Then just say “my father has a cough”.',
  },
  {
    icon: FileText,
    title: 'Ready for the doctor',
    text: 'Download one clear page with your health details before a visit.',
  },
];

export function ProfileInvite({
  unfinished,
  onCreate,
  onSignIn,
}: {
  /** Signed in already, but the last sign-up steps are still open. */
  unfinished: boolean;
  onCreate: () => void;
  onSignIn: () => void;
}) {
  return (
    <main id="main" tabIndex={-1} className="invite">
      <div className="invite-cards" aria-hidden="true">
        <div className="invite-card">
          <b>Father</b>
        </div>
        <div className="invite-card">
          <b>Mother</b>
        </div>
        <div className="invite-card">
          <b>You</b>
          <p className="invite-name">Your name</p>
          <dl>
            {['Allergies', 'Medicines', 'Conditions'].map((label) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <i />
                  <i />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <section>
        <h1>Your health, in one place</h1>
        <p className="invite-lead">Tell Ayu once. After that, you can just ask.</p>
        <ul>
          {reasons.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon size={22} strokeWidth={1.7} aria-hidden="true" />
              <div>
                <h2>{title}</h2>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="invite-actions">
          <button className="primary" onClick={onCreate}>
            {unfinished ? 'Finish setting up' : 'Create free account'}
          </button>
          {!unfinished && (
            <button className="secondary" onClick={onSignIn}>
              Sign in
            </button>
          )}
        </div>
        <p className="invite-note">Other people using AyuMitra cannot see your profile.</p>
      </section>
    </main>
  );
}
