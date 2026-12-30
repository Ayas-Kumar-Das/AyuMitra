// Talks to the account part of our own server: sign-up, sign-in, saved profile and saved chats.
// The sign-in cookie is invisible to page scripts, so nothing here ever holds a password or token.

import { ApiError, reportSignedOut } from './api';
import type { LocalProfile, LocalThread } from '../features/profile/local-profile-store';

/** Accounts are switched on at build time. Without this, AyuMitra keeps its device-only mode. */
export const accountsOn = import.meta.env.VITE_AYU_ACCOUNTS === 'true';

export interface Member {
  id: string;
  email: string;
  name: string;
  /** False until a password is chosen; such an account cannot chat or save anything yet. */
  ready: boolean;
}
export type LeavingReason =
  'not-useful' | 'privacy' | 'hard-to-use' | 'wrong-answers' | 'just-trying' | 'other';
export interface MemoryNote {
  id: string;
  from: 'tann' | 'mann';
  at: number;
  /** A hint for AyuTann from the fixed list; it has none of the fields below. */
  hint?: string;
  about?: string;
  text?: string;
  private?: boolean;
}
/** `on` is null until the person has answered whether notes may be kept. */
export interface ChatMemory {
  on: boolean | null;
  notes: MemoryNote[];
}
type Cursor = { updatedAt: number; id: string };

async function call<T>(path: string, body?: object, root = '/api/account/'): Promise<T> {
  let response: Response;
  try {
    response = await fetch(root + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Ayu-Preview': '1', ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    throw new ApiError(0, 'connection', 'Could not reach AyuMitra. Check your internet.');
  }
  const value = await response.json().catch(() => null);
  if (response.ok) return value as T;
  const issue = value?.error;
  if (issue?.code === 'sign_in_required') reportSignedOut();
  throw new ApiError(
    response.status,
    issue?.code ?? 'request_failed',
    issue?.message ?? 'Something went wrong. Please try again.',
  );
}

export const accountApi = {
  me: () => call<{ user: Member | null; google: boolean }>('me'),
  sendCode: (email: string) => call<{ sent: true }>('code', { email }),
  confirm: (email: string, code: string) => call<{ user: Member }>('confirm', { email, code }),
  setPassword: (password: string) => call<{ user: Member }>('password', { password }),
  signIn: (email: string, password: string) =>
    call<{ user?: Member; codeNeeded?: true }>('sign-in', { email, password }),
  google: () => call<{ url: string }>('google', {}),
  signOut: () => call<{ signedOut: true }>('sign-out', {}),
  deleteEverything: (reasons: LeavingReason[], note: string) =>
    call<{ deleted: true }>('delete', { confirm: 'delete-everything', reasons, note }),
  profile: () => call<{ profile: LocalProfile | null }>('profile'),
  saveProfile: (profile: LocalProfile) => call<{ saved: true }>('profile', { profile }),
  chats: (after?: Cursor) =>
    call<{ chats: LocalThread[]; next: Cursor | null }>(
      'chats' +
        (after
          ? '?' + new URLSearchParams({ updatedAt: String(after.updatedAt), id: after.id })
          : ''),
    ),
  saveChat: (chat: LocalThread) =>
    call<{ saved: true }>('chat', {
      id: chat.id,
      module: chat.module,
      title: chat.title ?? '',
      updatedAt: chat.updatedAt,
      // Photos stay out: only the words of a chat are kept.
      messages: chat.messages.map(({ role, text, citationIds, documents }) => ({
        role,
        text,
        ...(citationIds && { citationIds }),
        ...(documents && { documents }),
      })),
    }),
  removeChat: (id: string) => call<{ removed: true }>('remove-chat', { id }),
  memory: () => call<ChatMemory>('memory'),
  setMemory: (on: boolean, chat?: string) => call<ChatMemory>('memory', { on, chat }),
  forget: (which: { id: string } | { all: true }) => call<ChatMemory>('forget', which),
  /** Turns finished chats into notes and says how many were read. */
  noteChats: () => call<{ read: number }>('remember', {}, '/api/preview/ayu/'),
};
