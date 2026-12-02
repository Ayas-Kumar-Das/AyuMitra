// Fits the chat above a phone's on-screen keyboard.
//
// Mobile keyboards shrink the visible area without resizing the page, so the message box
// could end up behind the keyboard. This writes the visible height and offset into CSS
// variables (--chat-keyboard-height and --chat-keyboard-top) on the chat dialog.

/** Keeps the chat dialog inside the area left visible by the phone keyboard. */
import { useEffect, type RefObject } from 'react';

export function useKeyboardViewport(insideRef: RefObject<HTMLElement | null>, active: unknown) {
  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = insideRef.current?.closest('dialog');
    if (!viewport || !dialog) return;
    const refresh = () => {
      const keyboardOpen = viewport.height + 60 < window.innerHeight;
      if (keyboardOpen) {
        dialog.style.setProperty('--chat-keyboard-height', viewport.height + 'px');
        dialog.style.setProperty('--chat-keyboard-top', viewport.offsetTop + 'px');
      } else {
        dialog.style.removeProperty('--chat-keyboard-height');
        dialog.style.removeProperty('--chat-keyboard-top');
      }
    };
    viewport.addEventListener('resize', refresh);
    viewport.addEventListener('scroll', refresh);
    refresh();
    return () => {
      viewport.removeEventListener('resize', refresh);
      viewport.removeEventListener('scroll', refresh);
      dialog.style.removeProperty('--chat-keyboard-height');
      dialog.style.removeProperty('--chat-keyboard-top');
    };
  }, [insideRef, active]);
}
