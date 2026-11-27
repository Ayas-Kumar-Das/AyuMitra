// Stores a shared voice preference in the browser for AyuTann and AyuMann. The voice controls
// and AyuMann avatar read the same preference and update when it changes.

/** Shares the voice gender and mannequin preference across routes and browser tabs. */
import { useSyncExternalStore } from 'react';

const key = 'ayumitra_preferred_gender';
type Gender = 'male' | 'female';
let fallback: Gender = 'male';
function read(): Gender {
  try {
    const value = localStorage.getItem(key);
    if (value === 'female' || value === 'male') return value;
  } catch {
    /* Browser storage can be unavailable. */
  }
  return fallback;
}
function subscribe(notify: () => void) {
  window.addEventListener(key, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(key, notify);
    window.removeEventListener('storage', notify);
  };
}
export function setPreferredGender(gender: Gender) {
  fallback = gender;
  try {
    localStorage.setItem(key, gender);
  } catch {
    /* Keep the current tab usable. */
  }
  window.dispatchEvent(new Event(key));
}
export function usePreferredGender() {
  return useSyncExternalStore(subscribe, read, () => 'male' as const);
}
