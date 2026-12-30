// The small notes AyuTann and AyuMann keep between chats, held in this tab's memory while someone
// is signed in. The server writes, filters and stores them; this only shows and changes them.

import { useSyncExternalStore } from 'react';
import { accountApi, type ChatMemory } from '../../services/accountClient';
import { finishSaving } from './account-vault';

let memory: ChatMemory | null = null;
let visit = 0;
const listeners = new Set<() => void>();

function show(next: ChatMemory | null) {
  memory = next;
  for (const run of listeners) run();
}
const subscribe = (run: () => void) => {
  listeners.add(run);
  return () => void listeners.delete(run);
};
/** Null until it is loaded, or when nobody is signed in. */
export const useChatMemory = () => useSyncExternalStore(subscribe, () => memory);
export const memoryIsOn = () => memory?.on === true;

export function clearMemory() {
  visit++;
  show(null);
}

/** Runs a request and shows its answer, unless the person signed out meanwhile. */
async function update(request: Promise<ChatMemory>) {
  const started = visit;
  const next = await request;
  if (started === visit) show(next);
}

/** `chat` is the chat the question was answered in, so a yes covers that one too. */
export const setMemory = (on: boolean, chat?: string) => update(accountApi.setMemory(on, chat));
export const forgetNote = (id: string) => update(accountApi.forget({ id }));
export const forgetAllNotes = () => update(accountApi.forget({ all: true }));

/**
 * Asks the server to turn finished chats into notes. A failure is not shown: the same chats are
 * tried again the next time a chat is closed or the person signs in.
 */
export async function noteFinishedChats() {
  if (!memoryIsOn()) return;
  try {
    if (!(await finishSaving())) return;
    if ((await accountApi.noteChats()).read) await update(accountApi.memory());
  } catch {
    /* Tried again later. */
  }
}

export async function openMemory() {
  clearMemory();
  try {
    await update(accountApi.memory());
  } catch {
    return;
  }
  void noteFinishedChats();
}
