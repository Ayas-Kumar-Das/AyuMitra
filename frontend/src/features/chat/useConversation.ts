// Keeps track of the current session, message draft and replies for both assistants. The chat
// dialog uses it to send, stop and restore conversations, including completed voice turns.

import type { ChatAttachment } from './chat-attachments';
import type { LocalThread } from '../profile/local-profile-store';
/** Keeps track of the current chat session, draft, and reply as the user switches
 * between text and voice. Cancels work when the user stops or ends a chat.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  errorText,
  type AyuClient,
  type Mode,
  type Module,
  type Reply,
  type ReplyProgress,
  type Session,
} from '../../services/api';
import type { LocalReplyLanguage } from '../../services/temporaryChatClient';
import { cleanReplyText } from './reply-references';
export interface Turn {
  id: number;
  text: string;
  reply: Reply;
  streamed?: boolean;
  thumbnails?: string[];
  /** Full-size links for the viewer, matching thumbnails by position. */
  photoUrls?: (string | undefined)[];
  documents?: { name: string; pageCount?: number; url?: string }[];
}
interface SavedThread {
  session: Session;
  turns: Turn[];
  draft: string;
  createdAt: number;
  archiveId?: string;
}

type Problem = { message: string; retry: boolean };
type ConversationClient = Pick<AyuClient, 'startSession' | 'endSession'> & {
  sendMessage: (
    id: string,
    text: string,
    useSavedContext: boolean,
    signal: AbortSignal,
    update?: (text: string, progress?: ReplyProgress) => void,
    externalConsent?: boolean,
    language?: LocalReplyLanguage,
    turnId?: string,
    attachments?: ChatAttachment[],
  ) => Promise<Reply>;
};
export function useConversation(api: ConversationClient, temporaryOnly = false) {
  // This hook keeps open threads in memory. A privacy reset clears all of these copies.
  const [history, setHistory] = useState<SavedThread[]>([]);
  const [createdAt, setCreatedAt] = useState(0);
  const creationClock = useRef(0);
  const [session, setSession] = useState<Session | null>(null);
  const [archiveId, setArchiveId] = useState<string>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [submittedAttachmentKind, setSubmittedAttachmentKind] = useState<
    'document' | 'photo' | 'mixed' | undefined
  >();
  const [submittedThumbnails, setSubmittedThumbnails] = useState<string[]>([]);
  const [submittedDocuments, setSubmittedDocuments] = useState<NonNullable<Turn['documents']>>([]);
  const [pending, setPending] = useState<'start' | 'send' | 'end' | null>(null);
  const [partial, setPartial] = useState('');
  // Completed and current steps while AyuTann prepares the reply.
  const [progress, setProgress] = useState<ReplyProgress[]>([]);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [expired, setExpired] = useState(false);
  const [restartRequired, setRestartRequired] = useState(false);
  // Free messages left for someone without an account; undefined once signed in.
  const [guestLeft, setGuestLeft] = useState<number>();
  const draftScope = useRef<{ module: Module; profileId: string } | null>(null);
  const inFlight = useRef(false);
  const retryTurn = useRef<{ key: string; id: string } | null>(null);
  const generation = useRef(0);
  const sending = useRef<AbortController | null>(null);
  const nextTurn = useRef(1);
  const currentSession = useRef(session);
  currentSession.current = session;

  const cancelSending = useCallback(() => {
    if (!sending.current) return;
    generation.current += 1;
    sending.current.abort();
    sending.current = null;
    inFlight.current = false;
    setPending(null);
    setPartial('');
  }, []);
  const clear = useCallback(() => {
    generation.current += 1;
    sending.current?.abort();
    sending.current = null;
    inFlight.current = false;
    setSession(null);
    setArchiveId(undefined);
    setHistory([]);
    setTurns([]);
    setDraft('');
    draftScope.current = null;
    setRestartRequired(false);
    setPending(null);
    setPartial('');
    setProblem(null);
    setExpired(false);
  }, []);
  useEffect(() => {
    if (!session) return;
    const expires = Date.parse(session.expiresAt) - Date.now();
    const trigger = window.setTimeout(
      () => {
        sending.current?.abort();
        setExpired(true);
        setTurns([]);
        if (temporaryOnly) {
          setDraft('');
          setPartial('');
        }
        setProblem({
          message: 'This chat expired. Start a new chat to send your draft.',
          retry: false,
        });
      },
      Math.max(0, expires),
    );
    return () => window.clearTimeout(trigger);
  }, [session, temporaryOnly]);
  async function start(
    module: Module,
    profileId: string,
    mode: Mode,
    keepCurrent = false,
    discardHistory = false,
    archive?: LocalThread,
  ) {
    cancelSending();
    if (inFlight.current) return false;
    inFlight.current = true;
    const attempt = generation.current;
    setPending('start');
    setProblem(null);
    if (archive) {
      const restored: Turn[] = [];
      for (let index = 0; index + 1 < archive.messages.length; index++) {
        const user = archive.messages[index];
        const assistant = archive.messages[index + 1];
        if (user.role !== 'user' || assistant.role !== 'assistant') continue;
        restored.push({
          id: nextTurn.current++,
          text: user.text,
          thumbnails: user.thumbnails,
          documents: user.documents,
          reply: {
            text: assistant.text,
            status: 'complete',
            language: 'auto',
            ...(assistant.citationIds?.length
              ? {
                  evidence: {
                    status: 'retrieved',
                    sources: [],
                    citedIds: assistant.citationIds,
                  },
                }
              : {}),
          },
        });
        index++;
      }
      // An old preview receipt cannot be reused. Show the device copy while opening a fresh
      // session.
      setArchiveId(archive.id);
      setTurns(restored);
      setDraft('');
      setSubmitted('');
      setSubmittedAttachmentKind(undefined);
      setSubmittedThumbnails([]);
      setSubmittedDocuments([]);
      setPartial('');
      setExpired(false);
      setRestartRequired(true);
    }
    // Text typed while the new session is opening belongs to it and must not be wiped.
    const draftBeforeStart = draft;
    const clearOldDraft = () =>
      setDraft((current) => (current === draftBeforeStart ? '' : current));
    try {
      const created = await api.startSession({ module, profileId, mode });
      if (attempt !== generation.current) return false;
      if (discardHistory) {
        setHistory([]);
        clearOldDraft();
      }
      if (
        keepCurrent &&
        session &&
        !expired &&
        session.module === module &&
        session.profileId === profileId
      ) {
        setHistory((items) => [
          ...items.filter(
            (item) =>
              item.session.id !== session.id && Date.parse(item.session.expiresAt) > Date.now(),
          ),
          { session, turns, draft, createdAt, archiveId },
        ]);
        clearOldDraft();
      }
      const scope = draftScope.current;
      if (scope && (scope.profileId !== profileId || scope.module !== module)) setDraft('');
      draftScope.current = { module, profileId };
      creationClock.current = Math.max(Date.now(), creationClock.current + 1);
      setCreatedAt(creationClock.current);
      setSession(created);
      setGuestLeft(created.guest?.left);
      setArchiveId(archive?.id);
      setRestartRequired(false);
      if (!archive) setTurns([]);
      setPartial('');
      setExpired(false);
      return true;
    } catch (error) {
      if (attempt === generation.current) setProblem({ message: errorText(error), retry: false });
      return false;
    } finally {
      if (attempt === generation.current) {
        setPending(null);
        inFlight.current = false;
      }
    }
  }
  // Restore an unexpired thread only within the same assistant/profile privacy boundary.
  function resume(id: string) {
    if (inFlight.current || !session) return;
    const saved = history.find(
      (item) =>
        item.session.id === id &&
        Date.parse(item.session.expiresAt) > Date.now() &&
        item.session.module === session.module &&
        item.session.profileId === session.profileId,
    );
    if (!saved) return;
    setHistory((items) => [
      ...items.filter(
        (item) => item.session.id !== id && Date.parse(item.session.expiresAt) > Date.now(),
      ),
      ...(!expired ? [{ session, turns, draft, createdAt, archiveId }] : []),
    ]);
    setCreatedAt(saved.createdAt);
    setSession(saved.session);
    setArchiveId(saved.archiveId);
    setTurns(saved.turns);
    setDraft(saved.draft);
    setPartial('');
    setSubmitted('');
    setSubmittedAttachmentKind(undefined);
    setSubmittedThumbnails([]);
    setSubmittedDocuments([]);
    setProblem(null);
    setExpired(false);
    setRestartRequired(false);
  }
  useEffect(() => {
    if (!history.length) return;
    const timer = window.setTimeout(
      () =>
        setHistory((items) =>
          items.filter((item) => Date.parse(item.session.expiresAt) > Date.now()),
        ),
      Math.max(
        0,
        Math.min(...history.map((item) => Date.parse(item.session.expiresAt))) - Date.now(),
      ),
    );
    return () => window.clearTimeout(timer);
  }, [history]);
  // Send the current draft and consent choices, then update this session with the incoming reply.
  async function send(
    text = draft,
    useSavedContext = false,
    externalConsent = false,
    language?: LocalReplyLanguage,
    attachments?: ChatAttachment[],
    recoverVoice = false,
  ) {
    if (inFlight.current || !session || expired || restartRequired || !text.trim()) return false;
    const content = text.trim();
    const key = JSON.stringify([
      session.id,
      content,
      language,
      externalConsent,
      attachments?.map((a) => a.id),
    ]);
    if (temporaryOnly && retryTurn.current?.key !== key)
      retryTurn.current = { key, id: crypto.randomUUID() };
    const turnId = temporaryOnly ? retryTurn.current?.id : undefined;
    const attempt = generation.current;
    inFlight.current = true;
    const controller = new AbortController();
    sending.current = controller;
    const isCurrent = () =>
      !controller.signal.aborted &&
      attempt === generation.current &&
      currentSession.current?.id === session.id &&
      currentSession.current.module === session.module;
    const thumbnails =
      attachments?.flatMap((item) =>
        !item.isDocument && item.sourceType !== 'document' && item.thumbnail
          ? [item.thumbnail]
          : [],
      ) ?? [];
    const photoUrls =
      attachments?.flatMap((item) =>
        !item.isDocument && item.sourceType !== 'document' && item.thumbnail
          ? [item.previewUrl]
          : [],
      ) ?? [];
    const hasDocuments = attachments?.some(
      (item) => item.kind === 'text' || item.isDocument || item.sourceType === 'document',
    );
    const photos = attachments?.some(
      (item) => item.kind === 'image' && !item.isDocument && item.sourceType !== 'document',
    );
    setSubmittedAttachmentKind(
      hasDocuments && photos ? 'mixed' : hasDocuments ? 'document' : photos ? 'photo' : undefined,
    );
    const documents =
      attachments
        ?.filter(
          (item, index, items) =>
            (item.isDocument || item.kind === 'text' || item.sourceType === 'document') &&
            items.findIndex((row) => (row.fileId ?? row.id) === (item.fileId ?? item.id)) === index,
        )
        .map((item) => ({
          name: item.originalName ?? item.name,
          pageCount: item.pageCount,
          url: item.previewUrl,
        })) ?? [];
    setSubmittedThumbnails(thumbnails);
    setSubmittedDocuments(documents);
    setSubmitted(content);
    setDraft('');
    setPending('send');
    setProgress([]);
    setPartial('');
    setProblem(null);
    let interrupted = false;
    let streamed = false;
    try {
      const requestReply = () =>
        api.sendMessage(
          session.id,
          content,
          useSavedContext,
          controller.signal,
          (value, step) => {
            if (!isCurrent()) return;
            if (step) {
              setProgress((steps) => [...steps.filter((item) => item.stage !== step.stage), step]);
              return;
            }
            streamed = true;
            setPartial(cleanReplyText(value));
          },
          externalConsent,
          language,
          turnId,
          attachments,
        );
      let retries = 0;
      const reply: Reply = await (async () => {
        for (;;) {
          controller.signal.throwIfAborted();
          try {
            return await requestReply();
          } catch (error) {
            // Retry only when the same turn ID lets the server recognize the original request.
            if (
              !recoverVoice ||
              !turnId ||
              retries >= 2 ||
              !(error instanceof ApiError) ||
              ![
                'connection',
                'stream_interrupted',
                'provider_timeout',
                'provider_overloaded',
              ].includes(error.code)
            )
              throw error;
            await new Promise((resolve) => window.setTimeout(resolve, 250 * 2 ** retries++));
          }
        }
      })();
      if (!isCurrent()) return false;
      retryTurn.current = null;
      if (reply.guestLeft !== undefined) setGuestLeft(reply.guestLeft);
      setTurns((history) => [
        ...history,
        {
          id: nextTurn.current++,
          text: content,
          thumbnails,
          photoUrls,
          documents,
          streamed,
          reply: { ...reply, text: cleanReplyText(reply.text) },
        },
      ]);
      setDraft((current) => (current.trim() === content ? '' : current));
      return true;
    } catch (error) {
      if (!isCurrent()) return false;
      setDraft((current) => current || content);
      interrupted =
        temporaryOnly && error instanceof ApiError && error.code === 'stream_interrupted';
      // The sign-up card explains this one, so no error line is needed.
      if (error instanceof ApiError && error.code === 'guest_limit') {
        setGuestLeft(0);
        return false;
      }
      const gone = error instanceof ApiError && error.status === 404;
      if (gone) {
        setExpired(true);
        setTurns([]);
      }
      const uncertain =
        !temporaryOnly &&
        error instanceof ApiError &&
        (error.code === 'connection' ||
          (error.status >= 500 && ['request_failed', 'invalid_response'].includes(error.code)));
      if (uncertain) setRestartRequired(true);
      const message = gone
        ? 'This chat expired. Start a new chat to send your draft.'
        : uncertain
          ? 'Delivery could not be confirmed. Your draft is still here. Start a new chat to avoid sending it twice in this chat.'
          : temporaryOnly &&
              error instanceof ApiError &&
              [
                'provider_timeout',
                'stream_interrupted',
                'provider_payload',
                'provider_overloaded',
                'llm_unavailable',
                'provider_unavailable',
              ].includes(error.code)
            ? 'I couldn’t finish that response. Your message is still here. Please try again.'
            : errorText(error);
      setProblem({
        message,
        retry: !gone && !uncertain && !(error instanceof ApiError && error.status === 401),
      });
      return false;
    } finally {
      if (attempt === generation.current) {
        sending.current = null;
        setPending(null);
        if (!interrupted) setPartial('');
        inFlight.current = false;
      }
    }
  }
  function stopWaiting() {
    setDraft((current) => current || submitted);
    sending.current?.abort();
    if (temporaryOnly) {
      setPartial('');
      setProblem({
        message: 'Generation stopped. Your draft is available to retry.',
        retry: true,
      });
      return;
    }
    setRestartRequired(true);
    setProblem({
      message:
        'Stopped waiting for a reply. Delivery could not be confirmed. Start a new chat to send your draft.',
      retry: false,
    });
  }
  async function end({ keepDraft = false } = {}) {
    if (inFlight.current) return false;
    if (!session || expired) {
      if (keepDraft) {
        setSession(null);
        setTurns([]);
        setPartial('');
        setProblem(null);
        setExpired(false);
        setRestartRequired(false);
      } else clear();
      return true;
    }
    inFlight.current = true;
    const attempt = generation.current;
    setPending('end');
    setProblem(null);
    try {
      await api.endSession(session.id).catch((error) => {
        if (!(error instanceof ApiError) || error.status !== 404) throw error;
      });
      if (attempt !== generation.current) return false;
      if (!keepDraft) clear();
      else {
        setSession(null);
        setTurns([]);
        setPartial('');
        setProblem(null);
        setRestartRequired(false);
      }
      return true;
    } catch (error) {
      if (attempt === generation.current) setProblem({ message: errorText(error), retry: false });
      return false;
    } finally {
      if (attempt === generation.current) {
        setPending(null);
        inFlight.current = false;
      }
    }
  }
  /** Removes a retained thread, replacing an active one with a fresh empty session. */
  async function removeThread(id: string) {
    if (inFlight.current) return false;
    const removed = history.filter((item) => item.session.id === id || item.archiveId === id);
    const active = session && (session.id === id || archiveId === id);
    if (active) {
      const previous = session;
      if (!(await start(previous.module, previous.profileId, previous.mode))) return false;
      void api.endSession(previous.id).catch(() => {});
    }
    setHistory((items) => items.filter((item) => item.session.id !== id && item.archiveId !== id));
    for (const item of removed) void api.endSession(item.session.id).catch(() => {});
    return true;
  }
  // Live replies already exist. Append only to the current browser thread.
  function appendVoiceTurn(text: string, reply: Reply) {
    const id = nextTurn.current++;
    setTurns((items) => [...items, { id, text, reply, streamed: true }]);
  }

  return {
    removeThread,
    appendVoiceTurn,
    archiveId,
    history,
    resume,
    createdAt,
    session,
    turns,
    draft,
    setDraft,
    pending,
    submitted,
    submittedThumbnails,
    submittedDocuments,
    submittedAttachmentKind,
    partial,
    progress,
    problem,
    clear,
    start,
    send,
    stopWaiting,
    cancelSending,
    end,
    expired,
    restartRequired,
    guestLeft,
  };
}
export type Conversation = ReturnType<typeof useConversation>;
