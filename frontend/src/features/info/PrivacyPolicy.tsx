// The privacy policy: four promises at the top, then short headed sections. The wording changes
// with accounts, because without them everything stays in the person's own browser.

import type { ReactNode } from 'react';
import { accountsOn } from '../../services/accountClient';

const promises = [
  accountsOn
    ? ['Private from other users', 'Nobody else’s account can open your chats.']
    : ['Kept on your device', 'Your profile and chats stay in this browser.'],
  ['No ads', 'We do not show ads or sell your data.'],
  ['Temporary Chat', 'Chats you start this way are never saved.'],
  ['Delete any time', 'Remove one chat, or everything at once.'],
];

const sections: [string, ReactNode][] = [
  accountsOn
    ? [
        'What we save',
        <ul>
          <li>Your name, email, age and gender</li>
          <li>Height, weight and health details, only if you add them</li>
          <li>Family members you add</li>
          <li>The words of your chats with AyuTann and AyuMann</li>
          <li>Small notes from those chats, unless you turn them off</li>
        </ul>,
      ]
    : [
        'What stays on your device',
        <p>
          Your profile, family members and saved chats are stored only in this browser. We do not
          keep them on a server.
        </p>,
      ],
  ...(accountsOn
    ? ([
        [
          'If you chat without an account',
          <p>
            We do not save the chat. To count your free messages we keep a cookie in your browser
            and a scrambled code made from your network and type of device. We cannot turn the code
            back into your network address. It is deleted about a year after your last visit.
          </p>,
        ],
      ] satisfies [string, ReactNode][])
    : []),
  [
    'What we never save',
    <ul>
      <li>Photos, PDFs and other files you share in a chat</li>
      <li>Recordings of your voice</li>
      <li>Anything from a Temporary Chat</li>
      {accountsOn && <li>Your real password. We keep only a scrambled form of it</li>}
    </ul>,
  ],
  [
    'What Google’s AI receives',
    <p>
      To answer you, your message and any file you attach go to Google’s AI. We use its free
      service, so Google may use what it receives to improve its products, and its reviewers may
      read some of it.
    </p>,
  ],
  [
    'What to leave out',
    <p>
      Please do not type full names, phone numbers, addresses or ID numbers. We remove the ones we
      can detect, but we cannot catch them all. Photos are sent as they are, so keep faces and ID
      cards out of them.
    </p>,
  ],
  [
    'Your health details',
    <p>
      AyuTann uses them only if you turn on “Use my health profile in AyuTann answers”. They then go
      to Google’s AI with your questions, without your name. AyuMann never receives the details in
      your profile.
    </p>,
  ],
  ...(accountsOn
    ? ([
        [
          'What they remember between chats',
          <>
            <p>
              When you have an account, Google’s AI turns a finished chat into a few short notes,
              such as “had a fever”. They go to Google’s AI with your later messages. A Temporary
              Chat leaves no notes.
            </p>
            <ul>
              <li>
                AyuMann can use the notes from AyuTann, about you or your family. Private subjects,
                such as periods or sexual health, are not mentioned until you bring them up
              </li>
              <li>
                AyuTann gets only small hints from AyuMann, such as “sleeping badly”, never what you
                talked about
              </li>
              <li>
                If you talk about not wanting to live, only a reminder to check in gently is kept.
                Talk of violence at home leaves no note
              </li>
              <li>
                Most notes disappear after about two weeks. Long-term ones, such as diabetes, stay
                until you delete them
              </li>
            </ul>
            <p>
              See, delete or switch off notes in Profile, under Privacy &amp; Exports. Deleting a
              chat also deletes its notes. Say “don’t remember this” and that chat leaves none.
            </p>
          </>,
        ],
      ] satisfies [string, ReactNode][])
    : []),
  [
    'When you use your voice',
    <p>
      Your voice clip goes to Sarvam, an Indian speech service, to be turned into text. Google or
      Groq may be used as a backup. Replies are sent to Google or Sarvam to be read aloud.
    </p>,
  ],
  accountsOn
    ? [
        'Who can see your account',
        <p>
          Only you can open it in AyuMitra. The few people who run AyuMitra can reach the database
          to keep it working, so saved chats are not hidden from them. On a shared phone or
          computer, sign out when you finish.
        </p>,
      ]
    : [
        'Shared phones and computers',
        <p>
          Anyone using this browser can see your saved chats and profile. On a shared device, use
          Temporary Chat or delete your profile when you finish.
        </p>,
      ],
  [
    'Companies that help us',
    <p>
      Vercel runs the website and Neon runs the database.{' '}
      {accountsOn && 'Gmail sends your sign-in codes, and Google signs you in if you choose it. '}
      Google and Sarvam help with replies and speech, as described here.
    </p>,
  ],
  accountsOn
    ? [
        'How long we keep it',
        <p>
          Your profile and chats stay until you delete them. After you delete, they may remain in
          our database backups for a short time and then disappear from there too.
        </p>,
      ]
    : [
        'How long it stays',
        <p>
          Your profile and chats stay in this browser until you delete them or clear your browser’s
          data.
        </p>,
      ],
  [
    'Deleting your data',
    <p>
      Remove a single chat from Chat History. To remove everything, open Profile, then Privacy &amp;
      Exports, and choose Delete my profile.
      {accountsOn && ' If you tell us why you are leaving, we keep that answer without your name.'}
    </p>,
  ],
  [
    'Seeing and correcting it',
    <p>
      Change your details in Profile whenever you like. Privacy &amp; Exports also lets you download
      a copy of your profile and chats.
    </p>,
  ],
  [
    'Family members and age',
    <p>
      Ask your family members before adding their details. AyuTann uses the health details of
      someone under 18 only after you confirm you are their parent or guardian.
      {accountsOn && ' Accounts are only for people aged 18 and over.'}
    </p>,
  ],
];

export function PrivacyPolicy() {
  return (
    <>
      <ul className="policy-promises">
        {promises.map(([title, text]) => (
          <li key={title}>
            <strong>{title}</strong>
            {text}
          </li>
        ))}
      </ul>
      <div className="policy-sections">
        {sections.map(([title, body]) => (
          <section key={title}>
            <h3>{title}</h3>
            {body}
          </section>
        ))}
      </div>
      <p className="legal-contact">
        Questions about your data? Email{' '}
        <a href="mailto:ayuumitra@gmail.com">ayuumitra@gmail.com</a>. Last updated December 2026.
      </p>
    </>
  );
}
