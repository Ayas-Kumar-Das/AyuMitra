// Connects browser chat, dictation and status checks to the local or public preview server.

import type { ChatAttachment } from '../features/chat/chat-attachments';
import { reportSignedOut } from './api';
import { accountsOn } from './accountClient';
import { deviceNote } from './device-note';
/** Connects the browser to the temporary loopback conversation API.
 * It reads streamed reply fragments and reports completion to the chat controls.
 */

import {
  ApiError,
  type Language,
  type Module,
  type Profile,
  type Reply,
  type ReplyProgress,
  type Session,
} from './api';

const previewDemo = import.meta.env.VITE_AYU_PREVIEW_DEMO === 'true';
const root = previewDemo ? '/api/preview/ayu/' : '/api/dev/ayu/';
export interface RecentPreviewTurn {
  role: 'user' | 'assistant';
  text: string;
}
export type LocalReplyLanguage =
  | Language
  | 'od-Latn'
  | 'en-IN'
  | 'hi-IN'
  | 'od-IN'
  | 'bn-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'mr-IN'
  | 'gu-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'pa-IN';
// Only recognized speech tags may influence the next turn; arbitrary metadata is ignored.
export function speechLanguageHint(value: unknown): LocalReplyLanguage | undefined {
  return typeof value === 'string' && /^(?:en|hi|od|bn|ta|te|mr|gu|kn|ml|pa)-IN$/.test(value)
    ? (value as LocalReplyLanguage)
    : undefined;
}

export interface LocalStatus {
  enabled: boolean;
  preview?: boolean;
  authRequired: boolean;
  persistent: boolean;
  profile: Profile;
  llm: {
    tann: boolean;
    mann: boolean;
    provider: string;
    remote: boolean;
    model?: string;
    hostedProfileContext?: boolean;
  };
  rag: {
    ready: boolean;
    count: number;
    passages: number;
    vectors: number;
    documentVectors: number;
    method: string;
  };
  voice: {
    provider?: 'sarvam' | 'groq' | 'gemini' | 'browser';
    sarvam?: boolean;
    live?: Partial<Record<Module, boolean>>;
    enabled: boolean;
    stt: boolean;
    sttByModule?: Record<Module, boolean>;
    localSttByModule?: Record<Module, boolean>;
    localStt: boolean;
    model: string;
    edge: boolean;
    browserPlayback: boolean;
    localTts?: boolean;
  };
}

async function call(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set(previewDemo ? 'X-Ayu-Preview' : 'X-Ayu-Development', '1');
  if (accountsOn && path.startsWith('sessions')) headers.set('X-Ayu-Device', await deviceNote());
  try {
    const response = await fetch(root + path, {
      ...options,
      headers,
      cache: 'no-store',
      redirect: 'error',
    });
    if (!response.ok) {
      const issue = (await response.json().catch(() => null))?.error;
      if (issue?.code === 'sign_in_required') reportSignedOut();
      throw new ApiError(
        response.status,
        issue?.code ?? 'request_failed',
        issue?.message ?? 'Local service unavailable.',
      );
    }
    return response;
  } catch (error) {
    if (options.signal?.aborted || error instanceof ApiError) throw error;
    throw new ApiError(0, 'connection', 'Could not reach the local AyuMitra backend.');
  }
}

const post = (body: object) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
export const localStatus = (): Promise<LocalStatus> =>
  call('status').then((response) => response.json());
type Sources = NonNullable<Reply['evidence']>['sources'];
export const knowledgeFixtures = (): Promise<Record<Module, string[]>> =>
  call('knowledge-fixtures')
    .then((response) => response.json())
    .then((value) => value.fixtures);
export const knowledgeSearch = (
  module: Module,
  text: string,
  signal: AbortSignal,
): Promise<{
  sources: Sources;
  eligibleSources: Sources;
  eligible: boolean;
  method: string;
}> =>
  call('knowledge-search', { ...post({ module, text }), signal }).then((response) =>
    response.json(),
  );
export const localSpeech = (
  route: string,
  body: BodyInit,
  type: string,
  signal: AbortSignal,
  consent = false,
) =>
  call('speech/' + route, {
    method: 'POST',
    body,
    signal,
    headers: {
      'Content-Type': type,
      ...(consent ? { 'X-Ayu-Speech-Consent': '1' } : { 'X-Ayu-Synthetic': 'true' }),
    },
  });

export function createLocalConversationClient(
  context: (
    module?: Module,
    text?: string,
    sessionId?: string,
  ) => {
    userProfileContext?: unknown;
    minorMode?: boolean;
    useNotes?: boolean;
    aboutOther?: boolean;
  } = () => ({}),
) {
  const sessionModules = new Map<string, Module>();
  const aliases = new Map<string, string>();
  const histories = new Map<
    string,
    { recentHistory: RecentPreviewTurn[]; historyReceipt?: string }
  >();
  return {
    startSession: (data: { module: Module; profileId: string; mode: string }): Promise<Session> =>
      call('sessions', post({ module: data.module }))
        .then((response) => response.json())
        .then((session: Session) => {
          sessionModules.set(session.id, data.module);
          return previewDemo
            ? {
                ...session,
                expiresAt: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
              }
            : session;
        }),
    endSession: (id: string): Promise<{ status: 'ended' }> =>
      call('sessions/' + (aliases.get(id) || id) + '/end', post({}))
        .then((response) => response.json())
        .finally(() => {
          sessionModules.delete(id);
          histories.delete(id);
          aliases.delete(id);
        }),
    async sendMessage(
      id: string,
      text: string,
      _saved: boolean,
      signal: AbortSignal,
      update?: (text: string, progress?: ReplyProgress) => void,
      externalConsent = false,
      language?: LocalReplyLanguage,
      turnId?: string,
      attachments?: ChatAttachment[],
    ): Promise<Reply> {
      const supplied = context(sessionModules.get(id), text, id);
      const raw = supplied.userProfileContext as Record<string, unknown> | undefined;
      const allowedSubject = (v: unknown) => {
        if (!v || typeof v !== 'object') return undefined;
        const r = v as Record<string, unknown>;
        return Object.fromEntries(
          [
            'relationship',
            'age',
            'gender',
            'heightCm',
            'weightKg',
            'bmi',
            'bmiCategory',
            'ongoingMedications',
            'conditions',
            'surgeries',
            'allergies',
            'additionalNotes',
          ]
            .filter((k) => k in r)
            .map((k) => [k, r[k]]),
        );
      };
      const profile =
        raw && sessionModules.get(id) === 'tann' && raw.healthConsent === true
          ? Object.fromEntries(
              [
                'age',
                'gender',
                'language',
                'healthConsent',
                'heightCm',
                'weightKg',
                'bmi',
                'bmiCategory',
                'ongoingMedications',
                'conditions',
                'surgeries',
                'allergies',
                'additionalNotes',
                'activeSubject',
              ]
                .filter((key) => key in raw)
                .map((key) => [key, key === 'activeSubject' ? allowedSubject(raw[key]) : raw[key]]),
            )
          : undefined;
      const previous = histories.get(id);
      const options = post({
        attachments: attachments?.map((a) =>
          a.kind === 'image'
            ? {
                kind: a.kind,
                mimeType: a.mimeType,
                data: a.data,
                sourceType: a.sourceType,
                isDocument: a.isDocument,
              }
            : { kind: a.kind, text: a.text },
        ),
        ...(previewDemo
          ? {
              recentHistory: previous?.recentHistory ?? [],
              historyReceipt: previous?.historyReceipt,
            }
          : {}),
        text,
        externalConsent,
        language,
        turnId: turnId ?? crypto.randomUUID(),
        minorMode: supplied.minorMode,
        ...(profile ? { userProfileContext: profile } : {}),
        ...(supplied.useNotes && { useNotes: true, aboutOther: supplied.aboutOther }),
      });
      const send = () =>
        call('sessions/' + (aliases.get(id) || id) + '/messages', {
          ...options,
          signal,
          headers: { ...options.headers, Accept: 'application/x-ndjson' },
        });
      let retriedConnection = false;
      const sendWithRetry = async () => {
        try {
          return await send();
        } catch (error) {
          if (
            retriedConnection ||
            signal.aborted ||
            !(error instanceof ApiError) ||
            error.code !== 'connection'
          )
            throw error;
          retriedConnection = true;
          await new Promise<void>((resolve) => setTimeout(resolve, 350));
          signal.throwIfAborted();
          return send();
        }
      };
      let response: Response;
      try {
        response = await sendWithRetry();
      } catch (error) {
        if (
          !previewDemo ||
          !(error instanceof ApiError) ||
          !['preview_expired', 'preview_session'].includes(error.code)
        )
          throw error;
        const recovered = await (
          await call('sessions/recover', {
            ...post({
              sessionToken: aliases.get(id) || id,
              recentHistory: previous?.recentHistory ?? [],
              historyReceipt: previous?.historyReceipt,
            }),
            signal,
          })
        ).json();
        aliases.set(id, recovered.session.id);
        histories.set(id, {
          recentHistory: recovered.recentHistory,
          historyReceipt: recovered.historyReceipt,
        });
        Object.assign(
          options,
          post({
            ...JSON.parse(options.body as string),
            recentHistory: recovered.recentHistory,
            historyReceipt: recovered.historyReceipt,
          }),
        );
        response = await sendWithRetry();
      }
      if (!response.body)
        throw new ApiError(502, 'invalid_response', 'The model returned no stream.');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let partial = '';
      let buffer = '';
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          if (buffer.length > 65536) break;
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line) continue;
            const item = JSON.parse(line);
            if (item.error) throw new ApiError(item.status, item.error.code, item.error.message);
            if (item.reply) {
              if (previewDemo) {
                const recentHistory = (item.reply.recentHistory ?? []).slice(
                  -16,
                ) as RecentPreviewTurn[];
                histories.set(id, {
                  recentHistory,
                  historyReceipt: item.reply.historyReceipt,
                });
              }
              return item.reply;
            }
            if (typeof item.stage === 'string') {
              update?.(partial, {
                stage: item.stage,
                count: item.count,
                publishers: item.publishers,
              });
              continue;
            }
            if (typeof item.delta === 'string') {
              partial += item.delta;
              update?.(partial);
            }
          }
        }
      } catch (error) {
        if (error instanceof ApiError || signal.aborted) throw error;
      } finally {
        void reader.cancel().catch(() => {});
      }
      throw new ApiError(
        502,
        'stream_interrupted',
        'The reply stream stopped. Retry to start a new attempt.',
      );
    },
  };
}
export const localConversationClient = createLocalConversationClient();
