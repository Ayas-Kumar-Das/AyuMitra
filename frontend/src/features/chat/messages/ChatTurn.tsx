// One exchange in the chat: the person's message (with any photos or documents they sent)
// and the assistant's reply (with its urgency marker, report card, sources and copy button).

/** A sent message and its reply. */
import { useState } from 'react';
import { FileText } from '@/components/animate-ui/icons/file-text';
import { Check, Copy } from '../../../components/animate-ui/icons/AnimatedIcons';
import type { Module } from '../../../services/api';
import type { ViewedAttachment } from '../AttachmentViewer';
import { LabReportCard } from '../LabReportCard';
import { MessageSources } from '../MessageSources';
import { ReplyText } from '../ReplyText';
import { SourceBadge, UrgencyMarker } from '../ReplyStatus';
import { citedSources, cleanReplyText, showsSources } from '../reply-references';
import type { Turn } from '../useConversation';

/** Copy button shown under every reply. */
export function MessageActions({ text }: { text: string }) {
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setStatus('Reply copied.');
    } catch {
      setStatus('Clipboard is unavailable. You can select and copy the reply text.');
    }
  }
  return (
    <div className="message-actions flex items-center gap-[.15rem]">
      <button
        className="icon-button compact"
        onClick={copy}
        aria-label="Copy reply"
        data-tooltip="Copy reply"
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </button>
      <span role="status" className="sr-only">
        {status}
      </span>
    </div>
  );
}

/** Longer or cited AyuTann answers can be saved to the profile as a takeaway. */
function canSaveTakeaway(turn: Turn) {
  return (
    turn.reply.status !== 'safety_response' &&
    (citedSources(turn.reply).length > 0 ||
      (turn.reply.labMarkers?.length ?? 0) > 0 ||
      cleanReplyText(turn.reply.text).length >= 340)
  );
}

export function ChatTurn({
  turn,
  module,
  saved,
  onSaveTakeaway,
  onView,
}: {
  turn: Turn;
  module: Module;
  /** True once this reply has been saved as a takeaway. */
  saved: boolean;
  onSaveTakeaway?: () => void;
  onView: (item: ViewedAttachment) => void;
}) {
  const reply = turn.reply;
  const text = cleanReplyText(reply.text);
  const tann = module === 'tann';
  const safety = reply.status === 'safety_response';

  return (
    <div className="chat-turn grid">
      {/* The person's message, with tappable previews of anything they attached. */}
      <div className="user-message justify-self-end flex flex-col items-start gap-1.5">
        <span className="sr-only">You</span>
        {turn.documents?.map((document, index) => (
          <button
            type="button"
            key={index}
            className="sent-document"
            aria-label={'View ' + document.name}
            onClick={() =>
              onView({
                name: document.name,
                kind: /\.pdf$/i.test(document.name) || document.pageCount ? 'pdf' : 'text',
                url: document.url,
              })
            }
          >
            <FileText size={16} aria-hidden="true" />
            <span className="sent-document-name">{document.name}</span>
            {document.pageCount ? (
              <span className="sent-document-pages">
                {document.pageCount} {document.pageCount === 1 ? 'page' : 'pages'}
              </span>
            ) : null}
          </button>
        ))}
        {turn.thumbnails?.length ? (
          <div className="sent-photos">
            {turn.thumbnails.map((src, index) => (
              <button
                type="button"
                key={index}
                className="sent-photo"
                aria-label={'View photo ' + (index + 1)}
                onClick={() =>
                  onView({
                    name: 'Photo ' + (index + 1),
                    kind: 'photo',
                    url: turn.photoUrls?.[index],
                    fallback: src,
                  })
                }
              >
                <img src={src} alt="" />
              </button>
            ))}
          </div>
        ) : null}
        {turn.text}
      </div>

      {/* The assistant's reply. */}
      <div
        className={
          'ayu-message group' + (safety ? ' safety-message p-[.7rem_.9rem] rounded-[.625rem]' : '')
        }
      >
        {safety && <strong>Safety guidance</strong>}
        {tann && onSaveTakeaway && canSaveTakeaway(turn) && (
          <button className="save-takeaway" type="button" disabled={saved} onClick={onSaveTakeaway}>
            {saved ? 'Takeaway saved' : 'Save takeaway'}
          </button>
        )}
        {tann && <UrgencyMarker level={reply.urgency} />}
        <ReplyText text={text} immediate={safety || turn.streamed} />
        {reply.status === 'truncated' && <small>The service returned a shortened reply.</small>}
        {tann && <LabReportCard markers={reply.labMarkers} />}
        {tann && showsSources(reply) ? (
          <>
            <SourceBadge reply={reply} />
            <MessageSources
              module={module}
              reply={reply}
              actions={<MessageActions text={text} />}
            />
          </>
        ) : (
          <MessageActions text={text} />
        )}
      </div>
    </div>
  );
}
