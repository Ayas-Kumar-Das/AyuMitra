// Closes a popover on an outside pointer or Escape. Capture listeners let an
// open child menu consume Escape before a parent dialog handles cancellation.
// Pointer dismissal never steals focus from the user's next control.
import { useEffect, useRef, type RefObject } from 'react';
export function usePopoverDismiss(
  open: boolean,
  root: RefObject<HTMLElement | null>,
  dismiss: () => void,
  trigger?: RefObject<HTMLElement | null>,
) {
  const close = useRef(dismiss);
  close.current = dismiss;
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        close.current();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close.current();
      trigger?.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [open, root, trigger]);
}
