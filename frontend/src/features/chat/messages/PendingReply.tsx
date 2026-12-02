// What the chat shows while a message is on its way: the sent message right away, then the
// assistant's live progress (AyuTann's steps, or a "Typing…" bubble), then the reply text as
// it streams in.

/** The in-flight message, the progress bubble and the streaming reply text. */
import { Cardio, Mirage } from 'ldrs/react';
import 'ldrs/react/Cardio.css';
import 'ldrs/react/Mirage.css';
import type { Module, ReplyProgress } from '../../../services/api';
import { ReplyProgressSteps } from '../ReplyStatus';

export function PendingReply({
  module,
  sending,
  waiting,
  submitted,
  documents,
  thumbnails,
  attachmentKind,
  progress,
  partial,
  noMotion,
}: {
  module: Module;
  /** A message is being sent right now. */
  sending: boolean;
  /** True while any request is still pending (so a leftover partial reply is incomplete). */
  waiting: boolean;
  submitted: string;
  documents: { name: string; pageCount?: number }[];
  thumbnails?: string[];
  attachmentKind?: 'document' | 'photo' | 'mixed';
  progress: ReplyProgress[];
  partial: string;
  noMotion: boolean;
}) {
  // AyuTann shows real progress steps for text questions; uploads keep their own message.
  const showSteps =
    module === 'tann' && progress.length > 0 && !documents.length && attachmentKind !== 'photo';
  const label = documents.length
    ? `Reviewing ${documents[0].name}…`
    : module === 'tann' && attachmentKind === 'photo'
      ? 'Analyzing image with clinical vision model…'
      : module === 'mann'
        ? 'Typing…'
        : 'Thinking';

  return (
    <>
      {sending && (
        <div className="user-message justify-self-end flex flex-col items-start gap-1.5 pending-message">
          {documents.map((doc, index) => (
            <span
              key={index}
              className="mb-2 inline-flex max-w-full rounded-lg border border-white/30 px-3 py-1 text-sm [overflow-wrap:anywhere]"
            >
              📄 {doc.name}
              {doc.pageCount
                ? ' · ' + doc.pageCount + (doc.pageCount === 1 ? ' page' : ' pages')
                : ''}
            </span>
          ))}
          {thumbnails?.map((src, index) => (
            <img
              key={index}
              src={src}
              alt="Uploaded attachment"
              className="mb-2 max-h-40 max-w-full rounded-lg"
            />
          ))}
          {submitted}
        </div>
      )}

      {sending && !partial && (
        <div
          className="ayu-message thinking-message inline-flex max-w-full items-center gap-2 px-3.5 py-2 rounded-2xl w-fit [overflow-wrap:anywhere]"
          role="status"
        >
          {showSteps ? (
            <ReplyProgressSteps steps={progress} />
          ) : (
            <span className="min-w-0">{label}</span>
          )}
          {!noMotion && (
            <span className="inline-flex items-center" aria-hidden="true">
              {module === 'tann' ? (
                <Cardio size="22" stroke="2.5" speed="2" color="#02456d" />
              ) : (
                <Mirage size="28" speed="2.5" color="#02456d" />
              )}
            </span>
          )}
        </div>
      )}

      {partial && (
        <div className="ayu-message" aria-live="off">
          {!waiting && <strong>Incomplete reply</strong>}
          {partial}
        </div>
      )}
    </>
  );
}
