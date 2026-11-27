// Provides dialogs for language, urgent help, recent chat, and project information.

import { useEffect, useState } from 'react';

import { AboutBook } from './info/AboutBook';

import { Modal } from '../components/Modal';

import { ActionFeedback, useAction } from '../components/ActionFeedback';

import {
  errorText,
  modules,
  publicApi,
  type Language,
  type Module,
} from '../services/api';

import { LanguageSelect } from './profile/ProfileEditor';

import type { Conversation } from './chat/useConversation';

export function LanguageDialog({
  language,
  save,
  close,
  externalConsent,
  onExternalConsent,
}: {
  externalConsent?: boolean;
  onExternalConsent?: (value: boolean) => void;
  language: Language;
  save: (value: Language) => Promise<void>;
  close: () => void;
}) {
  const [chosen, setChosen] = useState(language);

  const action = useAction();

  return (
    <Modal title="Settings" onClose={close}>
      <form
        className="dialog-body grid gap-4 min-w-0"
        onSubmit={(e) => {
          e.preventDefault();

          void action.run(() => save(chosen), 'Language preference saved.');
        }}
      >
        <p>
          The website interface is in English. You can choose a preferred language for
          Ayu’s replies.
        </p>

        <LanguageSelect value={chosen} onChange={setChosen} />

        {externalConsent !== undefined && (
          <label className="switch-line">
            <input
              type="checkbox"
              checked={externalConsent}
              onChange={(event) => onExternalConsent?.(event.target.checked)}
            />
            Allow external processing
          </label>
        )}

        <ActionFeedback {...action} />

        <button className="primary" disabled={action.busy || chosen === language}>
          {action.busy ? 'Saving…' : 'Save preference'}
        </button>
      </form>
    </Modal>
  );
}

export function UrgentDialog({
  language,
  close,
}: {
  language: Language;
  close: () => void;
}) {
  const [content, setContent] = useState('');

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
          If someone is in immediate danger, call emergency services now. These services
          are for India.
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
          Tele-MANAS alternate number <a href="tel:18008914416">1800-891-4416</a>.
          AyuMitra cannot make the call for you.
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

            <button
              className="secondary"
              onClick={() => setAttempt((current) => current + 1)}
            >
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
          AyuMitra does not retain chat transcripts. You can reopen an active conversation
          in this tab until it ends or expires.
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
                Resume{' '}
                {localSessions || session?.mode === 'temporary' ? 'temporary' : 'active'}{' '}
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

export function InfoDialog({
  kind,
  close,
  onUrgent,
}: {
  kind: 'about' | 'terms' | 'privacy' | 'faq';
  close: () => void;
  onUrgent: () => void;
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
      <div className="dialog-body grid gap-4 min-w-0">
        {kind === 'terms' ? (
          <>
            <p>
              AyuMitra is an AI development preview for education and conversation. It
              cannot diagnose, prescribe or replace professional care. In an emergency,
              seek urgent local help.
            </p>
            <p>
              References support educational claims; open the original guidance to check
              context. User-saved takeaways are not a clinician-reviewed medical record.
              Export sections follow FHIR R4 resource names; exports are not certified
              interoperability documents.
            </p>
          </>
        ) : kind === 'privacy' ? (
          <>
            <p>
              Local profiles, family information and optional saved chats stay in this
              browser. Browser storage is not encrypted and can be read by someone using
              this device. Use shared devices carefully.
            </p>
            <p>
              Adult health details supplied to AyuTann can be included in provider
              requests. Structured names, email and identifiers are excluded; automatic
              free-text identifier checks are limited. Avoid identifiers in notes or tags.
              AyuMann does not receive clinical fields. Family context is selected locally
              from your message.
            </p>
            <p>
              Saving transcripts remains optional. Temporary sessions expire and do not
              create durable takeaways. Only pressing Save takeaway adds a takeaway.
              Exports include the identifying information you saved; share them
              deliberately. Sign out and Delete Data have different effects. Local Delete
              Data removes this browser’s AyuMitra data, not provider records. This
              preview is not a claim of DPDP compliance.
            </p>
          </>
        ) : (
          <>
            <h3>Is BMI a diagnosis?</h3>
            <p>
              No. Adult BMI is a screening measure. Pregnancy, age and body composition
              can change its meaning; children need age-specific assessment.
            </p>
            <h3>Are my conversations saved?</h3>
            <p>
              Only when local chat history is enabled. Clinical takeaways are saved
              separately and only when you choose.
            </p>
            <h3>What do exports contain?</h3>
            <p>
              Your saved profile, family details and chosen takeaways. The PDF organizes
              them by FHIR resource sections; JSON also includes a FHIR R4 collection.
              These are user-reported summaries, not validated clinical records.
            </p>
          </>
        )}

        <div className="legal-links">
          <a href="mailto:ayuumitra@gmail.com">Privacy questions</a>
          <button onClick={onUrgent}>Urgent help</button>
        </div>
      </div>
    </Modal>
  );
}
