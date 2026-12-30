// The empty-chat greeting: a heading, one line about the assistant and two example
// questions the person can tap to start.

/** Greeting shown before the first message, with tappable example questions. */
import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import type { Module } from '../../../services/api';

const examples: Record<Module, string[]> = {
  tann: ['Why do I feel tired and dizzy lately?', 'What warning signs matter in high fever?'],
  mann: ['Yaar aaj dimaag bohot heavy lag raha hai', 'I need to vent about something'],
};

export function ChatWelcome({
  module,
  greetingName,
  isTemporaryChat,
  noMotion,
  showExamples,
  onExample,
  note,
}: {
  module: Module;
  greetingName?: string;
  isTemporaryChat: boolean;
  noMotion: boolean;
  showExamples: boolean;
  onExample: (question: string) => void;
  /** Something to know before the first message. */
  note?: ReactNode;
}) {
  const heading =
    module === 'tann'
      ? greetingName
        ? `What would you like to understand, ${greetingName}?`
        : 'What would you like to understand?'
      : greetingName
        ? `Hey ${greetingName}, what’s on your mind?`
        : 'What’s on your mind?';

  return (
    <div className="chat-welcome p-[.25rem_0]">
      {/* A short note while Temporary Chat is on, so people know nothing will be saved. */}
      <AnimatePresence initial={false}>
        {isTemporaryChat && (
          <motion.p
            key="temporary-status"
            className="temporary-chat-status"
            role="status"
            initial={noMotion ? false : { opacity: 0, y: 4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={noMotion ? undefined : { opacity: 0, y: -3, scale: 0.985 }}
            transition={{ duration: noMotion ? 0 : 0.2, ease: 'easeOut' }}
          >
            Temporary Chat is active — this conversation won’t be saved to your Chat History
          </motion.p>
        )}
      </AnimatePresence>
      {note}
      <h3>{heading}</h3>
      <p>
        {module === 'tann'
          ? 'A little clarity for your health questions.'
          : 'There’s room for your everyday thoughts here.'}
      </p>
      {showExamples && (
        <div className="chat-suggestions flex flex-wrap mt-[.85rem]">
          {examples[module].map((question) => (
            <button
              type="button"
              className="secondary"
              key={question}
              onClick={() => onExample(question)}
            >
              {question}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
