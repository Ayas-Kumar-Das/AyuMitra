/** Full-size view of a photo or PDF the person attached, opened from the chat or the composer. */
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import './attachment-viewer.css';

export interface ViewedAttachment {
  name: string;
  kind: 'photo' | 'pdf' | 'text';
  /** Browser-only link to the original file; missing for chats reopened later. */
  url?: string;
  /** Small copy kept with the chat, shown when the original is no longer available. */
  fallback?: string;
}

export function AttachmentViewer({
  item,
  onClose,
}: {
  item: ViewedAttachment | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (item && !element.open) element.showModal();
    if (!item && element.open) element.close();
  }, [item]);

  const source = item?.url ?? item?.fallback;
  return (
    <dialog
      ref={dialog}
      className="attachment-viewer"
      aria-label={item ? 'Viewing ' + item.name : 'Attachment viewer'}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {item && (
        <div className="attachment-viewer-frame">
          <header>
            <span className="attachment-viewer-name" title={item.name}>
              {item.name}
            </span>
            <button
              type="button"
              className="attachment-viewer-close"
              aria-label="Close preview"
              onClick={onClose}
              autoFocus
            >
              <X size={18} />
            </button>
          </header>
          <div className="attachment-viewer-body" data-kind={item.kind}>
            {!source ? (
              <p className="attachment-viewer-missing">
                This file is no longer open in this browser tab. Attach it again to view it.
              </p>
            ) : item.kind === 'photo' ? (
              <img src={source} alt={item.name} />
            ) : (
              <iframe src={source} title={item.name} />
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
