// Provides the dialog shell and shared keyboard and focus handling.

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from './animate-ui/icons/AnimatedIcons';

export function Modal({
  title,
  subtitle,
  children,
  kind = '',
  headerStart,
  headerEnd,
  onClose,
  hideHeading = false,
}: {
  title: string;
  subtitle?: string;
  hideHeading?: boolean;
  children: ReactNode;
  headerStart?: ReactNode;
  headerEnd?: ReactNode;
  kind?: string;
  onClose: () => void;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const header = useRef<HTMLHeadingElement>(null);
  const close = useRef(onClose);
  const titleId = useId();
  const subtitleId = useId();
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    const dialog = element.current;
    if (!dialog) return;
    const origin =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    header.current?.focus();
    return () => {
      dialog.close();
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (element.current?.open) header.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <dialog
      ref={element}
      className={'surface-dialog ' + kind}
      aria-labelledby={titleId}
      aria-describedby={subtitle && !hideHeading ? subtitleId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        close.current();
      }}
    >
      <header className="dialog-header flex justify-between">
        {headerStart}
        <div className={hideHeading ? 'sr-only' : undefined}>
          <h2 ref={header} id={titleId} tabIndex={-1}>
            {title}
          </h2>
          {subtitle && !hideHeading && <p id={subtitleId}>{subtitle}</p>}
        </div>
        {headerEnd}
        <button className="icon-button" onClick={onClose} aria-label="Close">
          <X size={22} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
