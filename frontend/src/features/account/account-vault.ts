// Keeps the signed-in person's profile and chats in this tab's memory while they are signed in.
//
// Nothing here is written to the browser's storage. When the person signs out the memory is
// emptied, so the next person using the same computer finds nothing, even with browser tools.

import { accountApi } from '../../services/accountClient';
import type { LocalProfile, LocalThread } from '../profile/local-profile-store';

let owner: string | null = null;
let profile: LocalProfile | null = null;
let chats: LocalThread[] = [];
let listener: (problem?: string) => void = () => {};
// Changes still on their way to the server, newest version of each chat only.
const waiting = new Map<string, LocalThread | null>();
let sending: Promise<void> | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;

const newestLast = (a: LocalThread, b: LocalThread) => a.updatedAt - b.updatedAt;
const words = (thread: LocalThread) =>
  JSON.stringify([thread.title, thread.messages.map((message) => message.text)]);

/** Called whenever the saved chats change, with a message when something could not be saved. */
export function onVaultChange(run: (problem?: string) => void) {
  listener = run;
}

export function closeVault() {
  owner = null;
  profile = null;
  chats = [];
  waiting.clear();
  clearTimeout(retry);
}

/** Loads the person's profile first, then their chats in the background, page by page. */
export async function openVault(id: string) {
  closeVault();
  owner = id;
  const [saved, first] = await Promise.all([accountApi.profile(), accountApi.chats()]);
  if (owner !== id) return null;
  profile = saved.profile;
  const add = (page: LocalThread[]) => {
    const known = new Set(chats.map((chat) => chat.id));
    chats = [...page.filter((chat) => !known.has(chat.id)), ...chats].sort(newestLast);
    listener();
  };
  add(first.chats);
  void (async () => {
    let { next } = first;
    while (next && owner === id) {
      const page = await accountApi.chats(next);
      if (owner !== id) return;
      add(page.chats);
      next = page.next;
    }
  })().catch(() => listener('Some older chats could not be loaded. Reload to try again.'));
  return profile;
}

export const vaultProfile = () => profile;
export const vaultChats = () => chats;

export async function saveVaultProfile(value: LocalProfile) {
  const id = owner;
  await accountApi.saveProfile(value);
  if (owner === id) profile = value;
}

function send() {
  clearTimeout(retry);
  sending ??= (async () => {
    while (waiting.size) {
      const [id, chat] = waiting.entries().next().value!;
      await (chat ? accountApi.saveChat(chat) : accountApi.removeChat(id));
      // Keep it in the queue if a newer version arrived while this one was travelling.
      if (waiting.get(id) === chat) waiting.delete(id);
    }
  })()
    .catch(() => {
      if (!owner) return;
      listener('Your latest messages are not saved yet. Trying again…');
      retry = setTimeout(() => void send(), 5000);
    })
    .finally(() => {
      sending = null;
    });
  return sending;
}

export function saveVaultChat(chat: LocalThread) {
  if (!owner) return;
  const known = chats.find((item) => item.id === chat.id);
  if (known && words(known) === words(chat)) return;
  chats = [...chats.filter((item) => item.id !== chat.id), chat].sort(newestLast);
  waiting.set(chat.id, chat);
  void send();
}

export function removeVaultChat(id: string) {
  if (!owner || !chats.some((chat) => chat.id === id)) return;
  chats = chats.filter((chat) => chat.id !== id);
  waiting.set(id, null);
  void send();
}

/** Sends anything still waiting. Returns false when something could not be saved. */
export async function finishSaving() {
  if (waiting.size) await send();
  if (waiting.size) await send();
  return waiting.size === 0;
}
