// A short message that drops in at the top of the screen, for example after saving a profile.

import { useCallback, useEffect, useState } from 'react';
import { Check, TriangleAlert } from 'lucide-react';

export type ToastMessage = { text: string; tone: 'done' | 'problem'; id: number };

/** Returns the message on show and a function that shows a new one for a few seconds. */
export function useTopToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.tone === 'done' ? 2400 : 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const show = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'done') =>
      setToast({ text, tone, id: performance.now() }),
    [],
  );
  return [toast, show] as const;
}

export function TopToast({ toast }: { toast: ToastMessage | null }) {
  return (
    <div role="status">
      {toast && (
        <p className="top-toast m-0" data-tone={toast.tone} key={toast.id}>
          {toast.tone === 'done' ? (
            <Check size={20} strokeWidth={2.6} aria-hidden="true" />
          ) : (
            <TriangleAlert size={20} aria-hidden="true" />
          )}
          {toast.text}
        </p>
      )}
    </div>
  );
}
