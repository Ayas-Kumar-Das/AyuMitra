// Keeps supported browser preferences and reports network, tab and motion settings.

import { useEffect, useState } from 'react';

export function useStored<T extends string>(
  key: string,
  defaultValue: T,
  supported: readonly T[],
  scope: 'session' | 'local' = 'local',
) {
  const [value, setValue] = useState<T>(() => {
    try {
      const setting = (scope === 'session' ? sessionStorage : localStorage).getItem(
        key,
      ) as T;
      if (supported.includes(setting)) return setting;
    } catch {
      /* Storage can be unavailable. */
    }
    return defaultValue;
  });
  useEffect(() => {
    try {
      (scope === 'session' ? sessionStorage : localStorage).setItem(key, value);
    } catch {
      /* Keep the current selection in memory. */
    }
  }, [key, scope, value]);
  return [value, setValue] as const;
}

export function useAvailability() {
  const [online, setOnline] = useState(navigator.onLine);
  const [pageVisible, setPageVisible] = useState(!document.hidden);
  const [reducedMotion, setReducedMotion] = useState(
    matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    const updateVisibility = () => setPageVisible(!document.hidden);
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReducedMotion(query.matches);
    addEventListener('online', updateOnline);
    addEventListener('offline', updateOnline);
    document.addEventListener('visibilitychange', updateVisibility);
    query.addEventListener('change', updateMotion);
    return () => {
      removeEventListener('online', updateOnline);
      removeEventListener('offline', updateOnline);
      document.removeEventListener('visibilitychange', updateVisibility);
      query.removeEventListener('change', updateMotion);
    };
  }, []);
  return { online, pageVisible, reducedMotion };
}
