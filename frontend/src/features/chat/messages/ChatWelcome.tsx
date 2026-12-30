// The empty-chat greeting: a heading, one line about the assistant and two example
// questions the person can tap to start.

/** Greeting shown before the first message, with tappable example questions. */
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { Module } from '../../../services/api';
import { starterQuestions } from '../starter-questions';

// What was shown last, so the next empty chat always starts with different questions.
let lastShown: string[] = [];

export function ChatWelcome({
  module,
  greetingName,
  isTemporaryChat,
  noMotion,
  showExamples,
  topic,
  onExample,
  note,
}: {
  module: Module;
  greetingName?: string;
  isTemporaryChat: boolean;
  noMotion: boolean;
  showExamples: boolean;
  /** The subject of an earlier chat, or -1, from `earlierTopic`. */
  topic: number;
  onExample: (question: string) => void;
  /** Something to know before the first message. */
  note?: ReactNode;
}) {
  const examples = useMemo(() => starterQuestions(module, topic, lastShown), [module, topic]);
  useEffect(() => {
    lastShown = examples;
  }, [examples]);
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
          {examples.map((question) => (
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
