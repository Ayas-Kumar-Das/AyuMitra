// Provides dialogs for urgent help, recent chat, and project information.

import { useEffect, useState } from 'react';

import { AboutBook } from './AboutBook';

import { Modal } from '../../components/Modal';

import { ActionFeedback, useAction } from '../../components/ActionFeedback';

import { errorText, modules, publicApi, type Language, type Module } from '../../services/api';

import type { Conversation } from '../chat/useConversation';
import { accountsOn } from '../../services/accountClient';
import './legal-dialogs.css';

export function UrgentDialog({ language, close }: { language: Language; close: () => void }) {
  const [, setContent] = useState('');

  const [error, setError] = useState('');

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setError('');

    publicApi
      .emergency(language === 'auto' ? 'en' : language, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setContent(result.text);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(errorText(failure));
      });

    return () => controller.abort();
  }, [language, attempt]);

  return (
    <Modal title="Urgent Help" onClose={close}>
      <div className="dialog-body grid gap-4 min-w-0">
        <p>
          If someone is in immediate danger, call emergency services now. These services are for
          India.
        </p>

        <div className="help-directory">
          {[
            [
              '108',
              'Medical emergency',
              'Ambulance support for critical illness, trauma and accidents.',
            ],

            [
              '102',
              'Maternal & child care',
              'Patient transport primarily for pregnant women and sick children. Availability and eligibility vary by state.',
            ],

            [
              '112',
              'National unified emergency',
              'Police, fire and medical emergency response across India.',
            ],

            [
              '14416',
              'Tele-MANAS',
              'Government mental health support, available around the clock.',
            ],
          ].map(([number, title, description]) => (
            <article key={number}>
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
              <a href={'tel:' + number}>{number}</a>
            </article>
          ))}
        </div>

        <p className="hint">
          Tele-MANAS alternate number <a href="tel:18008914416">1800-891-4416</a>. AyuMitra cannot
          make the call for you.
        </p>

        <div className="help-sources flex flex-wrap gap-[12px] text-[11px]">
          <a
            href="https://nhm.gov.in/nrhm-components/index1.php?lang=1&level=2&lid=189&sublinkid=1217"
            target="_blank"
            rel="noreferrer"
          >
            NHM ambulance services
          </a>
          <a
            href="https://www.mha.gov.in/emergency-response-support-system-erss"
            target="_blank"
            rel="noreferrer"
          >
            112 guidance
          </a>
          <a
            href="https://www.dghs.mohfw.gov.in/national-mental-health-programme.php"
            target="_blank"
            rel="noreferrer"
          >
            Tele-MANAS
          </a>
        </div>

        {error && (
          <div className="grid gap-4 min-w-0">
            <p className="error" role="alert">
              {error}
            </p>

            <button className="secondary" onClick={() => setAttempt((current) => current + 1)}>
              Try loading guidance again
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function HistoryDialog({
  conversation,
  signedIn,
  openChat,
  signIn,
  close,
  localSessions,
}: {
  conversation: Conversation;
  signedIn: boolean;
  openChat: (module: Module) => void;
  signIn: () => void;
  close: () => void;

  localSessions?: Record<Module, Conversation>;
}) {
  const session = signedIn && !conversation.expired ? conversation.session : null;

  return (
    <Modal
      title="Chat History"
      kind="history-dialog [inset:0_0_0_auto] w-[min(430px,_calc(100%_-_.8rem))] h-full max-h-dvh rounded-[1rem_0_0_1rem]"
      onClose={close}
    >
      <div className="dialog-body grid gap-4 min-w-0">
        <p>
          AyuMitra does not retain chat transcripts. You can reopen an active conversation in this
          tab until it ends or expires.
        </p>

        {!signedIn && !localSessions && (
          <button className="secondary" onClick={signIn}>
            Sign in
          </button>
        )}

        {(['tann', 'mann'] as const).map((module) => (
          <section
            className="history-section [border-top:1px_solid_var(--line)] pt-[.9rem] grid gap-[.5rem]"
            key={module}
          >
            <h3>{modules[module]}</h3>

            {session?.module === module ||
            (localSessions?.[module]?.session && !localSessions[module].expired) ? (
              <button className="secondary" onClick={() => openChat(module)}>
                Resume {localSessions || session?.mode === 'temporary' ? 'temporary' : 'active'}{' '}
                chat
              </button>
            ) : (
              <p className="hint">No active conversation</p>
            )}
          </section>
        ))}

        {!localSessions && (
          <p className="hint">
            Approved facts and summaries are managed under Privacy and memory in Profile.
          </p>
        )}
      </div>
    </Modal>
  );
}

const faqs: [string, string][] = [
  [
    'Is Ayu a doctor?',
    'No. AyuTann explains health questions, reports and medicines in simple words, and AyuMann listens like a friend. Neither can diagnose you, prescribe medicine or replace a doctor or counsellor.',
  ],
  [
    'What is the difference between AyuTann and AyuMann?',
    'AyuTann is for your body: symptoms, lab reports and medicines. AyuMann is for your mind: stress, loneliness, anger or anything you want to talk through.',
  ],
  [
    'What should I do in an emergency?',
    'Do not wait for a reply here. Call 112 for a medical emergency, or Tele-MANAS on 14416 if you feel like hurting yourself. The Urgent help button on the home page has these numbers.',
  ],
  [
    'Is my data private?',
    (accountsOn
      ? 'Your profile and chats are saved to your account, and only you can open them after signing in.'
      : 'Your profile and saved chats stay in this browser.') +
      ' To reply, your message is sent to Google’s AI service, with names, phone numbers and ID numbers removed where they can be detected. See the Privacy Policy for details.',
  ],
  [
    'Which languages can I use?',
    'English, Hindi, Odia, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Punjabi. Type in the language’s own script or in English letters (like “mujhe bukhar hai”) and Ayu replies the same way. Voice works in most of these too.',
  ],
  [
    'Can I upload my lab report or prescription?',
    'Yes. Attach a photo or PDF in AyuTann. It explains each result as Low, Normal or High in plain words and suggests questions to ask your doctor. Tap an attachment to view it again.',
  ],
  [
    'Will Ayu tell me which medicine to take?',
    'No. It explains what a medicine you name is for, common side effects and what to be careful about. Your doctor or pharmacist decides which medicine and how much to take.',
  ],
  [
    'Can I ask about a family member?',
    'Yes. Add them in Profile under Family members, then mention them in AyuTann, for example “my father has a cough”.',
  ],
  [
    'Are my chats saved?',
    accountsOn
      ? 'Yes, to your account, so you can find them on any device. Temporary Chat is never saved.'
      : 'With an adult profile, chats are saved on this device. Temporary Chat is never saved.',
  ],
  [
    'Is it free?',
    'Yes. AyuMitra is a free student project. There may be daily limits on how many replies it can give while it runs on free services.',
  ],
];

export function InfoDialog({
  kind,
  close,
}: {
  kind: 'about' | 'terms' | 'privacy' | 'faq';
  close: () => void;
  /** Kept for callers; Urgent help now lives on the home page, not inside these dialogs. */
  onUrgent?: () => void;
}) {
  if (kind === 'about') return <AboutBook close={close} />;

  return (
    <Modal
      title={
        kind === 'privacy'
          ? 'Privacy Policy'
          : kind === 'faq'
            ? 'Frequently asked questions'
            : 'Terms & Conditions'
      }
      onClose={close}
    >
      <div className="dialog-body legal-body grid gap-4 min-w-0">
        {kind === 'terms' ? (
          <>
            <p>
              AyuMitra is a free student project that helps you understand your health and talk
              through how you feel. By using it, you agree to the points below.
            </p>
            <h3>It is not a doctor</h3>
            <p>
              AyuTann explains symptoms, reports and medicines in simple words. It does not diagnose
              illness, prescribe medicines or tell you how much to take. AyuMann is a supportive
              friend, not a therapist. Always check important decisions with a doctor or pharmacist.
            </p>
            <h3>In an emergency</h3>
            <p>
              Do not wait for a reply here. Call 112 for a medical emergency, or Tele-MANAS on 14416
              if you are thinking about hurting yourself.
            </p>
            <h3>Answers can be wrong</h3>
            <p>
              Replies are written by AI and can contain mistakes. Where AyuTann shows a source, open
              it to read the original guideline.
            </p>
            <h3>Use it kindly</h3>
            <p>
              Do not use AyuMitra to harm, threaten or trick anyone. The service may change or stop
              at any time because it is a preview.
            </p>
          </>
        ) : kind === 'privacy' ? (
          <>
            {accountsOn ? (
              <>
                <h3>What is saved to your account</h3>
                <p>
                  Your email, profile, family members and chats are saved in AyuMitra’s database so
                  you can use them on any device. Your password is stored scrambled, never as the
                  real word. Photos and files from chats are not saved. Other users cannot open your
                  account. On a shared phone or computer, sign out when you finish.
                </p>
              </>
            ) : (
              <>
                <h3>What stays on your device</h3>
                <p>
                  Your profile, family members and saved chats are stored only in this browser. We
                  do not keep them on a server. Anyone using this device can see them, so be careful
                  on shared phones or computers.
                </p>
              </>
            )}
            <h3>What is sent to get a reply</h3>
            <p>
              To answer you, your message and any file you attach are sent to Google’s AI service,
              and voice clips to Sarvam for speech. Names, phone numbers, email and ID numbers are
              removed from text before it is sent where we can detect them. Photos are sent as they
              are, so avoid photographing ID cards or faces.
            </p>
            <h3>Your health profile</h3>
            <p>
              AyuTann uses your health details only if you turn on “Use my health profile in AyuTann
              answers”. They are then sent to Google’s AI service with your AyuTann questions,
              without your name. AyuMann never receives your medical details.
            </p>
            <h3>Deleting your data</h3>
            <p>
              Chats are saved {accountsOn ? 'to your account' : 'on this device'} unless you turn on
              Temporary Chat. You can delete any chat from Chat History.
            </p>
            <p>
              Open Profile, then Privacy &amp; Exports, and choose Delete my profile. This removes{' '}
              {accountsOn
                ? 'your account, profile and every chat from our database. If you tell us why you are leaving, that answer is kept without your name.'
                : 'everything AyuMitra saved in this browser.'}
            </p>
            <p className="legal-contact">
              Questions about your data? Email{' '}
              <a href="mailto:ayuumitra@gmail.com">ayuumitra@gmail.com</a>.
            </p>
          </>
        ) : (
          <div className="faq-list">
            {faqs.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
