// Lets developers inspect retrieved sources and run approved synthetic answer checks.

import { useEffect, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { errorText, modules, type Module, type Reply } from '../services/api';
import {
  knowledgeFixtures,
  knowledgeSearch,
  localConversationClient,
  localStatus,
  type LocalStatus,
} from '../services/temporaryChatClient';

export default function KnowledgeTest({ close }: { close: () => void }) {
  const [status, setStatus] = useState<LocalStatus>();
  const [fixtures, setFixtures] = useState<Record<Module, string[]>>();
  const [module, setModule] = useState<Module>('tann');
  const [text, setText] = useState('');
  const [consent, setConsent] = useState(false);
  const [found, setFound] = useState<Awaited<ReturnType<typeof knowledgeSearch>>>();
  const [reply, setReply] = useState<Reply>();
  const [elapsed, setElapsed] = useState<number>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    void localStatus()
      .then(async (value) => {
        const options = await knowledgeFixtures();
        if (active) {
          setStatus(value);
          setFixtures(options);
        }
      })
      .catch((failure) => {
        if (active) setError(errorText(failure));
      });
    return () => {
      active = false;
      request.current?.abort();
    };
  }, []);

  function update(value: string) {
    setText(value);
    setFound(undefined);
    setReply(undefined);
    setElapsed(undefined);
  }

  async function run(answer: boolean) {
    if (!status || busy || !text.trim()) return;
    setError('');
    setBusy(true);
    setReply(undefined);
    setElapsed(undefined);
    const started = performance.now();
    const controller = new AbortController();
    request.current = controller;
    let id: string | undefined;
    try {
      const result = await knowledgeSearch(module, text, controller.signal);
      setFound(result);
      if (!answer) return;
      if (!result.eligible)
        throw new Error('Choose a listed synthetic case for this provider.');
      const session = await localConversationClient.startSession({
        module,
        mode: 'temporary',
        profileId: status.profile.id,
      });
      id = session.id;
      controller.signal.throwIfAborted();
      setReply(
        await localConversationClient.sendMessage(
          id,
          text,
          false,
          controller.signal,
          undefined,
          consent,
        ),
      );
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorText(failure));
    } finally {
      if (id) await localConversationClient.endSession(id).catch(() => {});
      if (!controller.signal.aborted) {
        setElapsed(Math.round(performance.now() - started));
        setBusy(false);
      }
    }
  }

  return (
    <Modal
      title="Knowledge test"
      subtitle="Local development · Fictional cases only"
      onClose={close}
    >
      <div className="dialog-body grid gap-4 min-w-0">
        {status && (
          <p className="hint">
            {status.llm.remote ? 'Hosted synthetic testing' : 'Offline fictional testing'}{' '}
            · {status.llm.provider}
            {status.llm.model && ' · ' + status.llm.model} · {status.rag.count} sources ·{' '}
            {status.rag.passages} passages · {status.rag.documentVectors} embedded
            passages. {status.rag.method}. Categories include physical health and mental
            health references.
          </p>
        )}
        <label>
          Module
          <select
            value={module}
            disabled={busy}
            onChange={(event) => {
              setModule(event.target.value as Module);
              update('');
            }}
          >
            <option value="tann">{modules.tann}</option>
            <option value="mann">{modules.mann}</option>
          </select>
        </label>
        <label>
          Synthetic benchmark
          <select
            value={fixtures?.[module].includes(text) ? text : ''}
            disabled={busy || !fixtures}
            onChange={(event) => update(event.target.value)}
          >
            <option value="">Choose a case</option>
            {fixtures?.[module].map((prompt) => (
              <option key={prompt} value={prompt}>
                {prompt}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fictional question
          <textarea
            rows={3}
            maxLength={2000}
            value={text}
            disabled={busy}
            onChange={(event) => update(event.target.value)}
          />
        </label>
        {status?.llm.remote && (
          <label className="switch-line">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy}
              onChange={(event) => setConsent(event.target.checked)}
            />{' '}
            Allow external processing of the selected synthetic benchmark.
          </label>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
          <button
            type="button"
            className="secondary"
            disabled={busy || !status || !text.trim()}
            onClick={() => void run(false)}
          >
            Search sources
          </button>
          <button
            type="button"
            className="primary"
            disabled={
              busy ||
              !status?.llm[module] ||
              !text.trim() ||
              Boolean(
                status?.llm.remote && (!consent || !fixtures?.[module].includes(text)),
              )
            }
            onClick={() => void run(true)}
          >
            Search and answer
          </button>
        </div>
        {busy && <p role="status">Running test…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {found && (
          <section className="grid gap-4 min-w-0" aria-label="Search matches">
            <p className="hint">
              {text.trim()} · {modules[module]} · {found.method}
              {elapsed !== undefined && ' · ' + elapsed + ' ms'}
            </p>
            <p>
              {found.eligible
                ? 'Eligible for the selected provider.'
                : 'Search only. The selected provider requires an approved benchmark.'}
            </p>
            {!found.sources.length && <p>No relevant source found.</p>}
            {[
              ...new Map(
                [...found.sources, ...found.eligibleSources].map((source) => [
                  source.id,
                  source,
                ]),
              ).values(),
            ].map((source) => (
              <details key={source.id}>
                <summary>
                  {source.title} ·{' '}
                  {source.page ? 'PDF page ' + source.page : source.section}
                </summary>
                <p>
                  {source.publisher} ·{' '}
                  {source.kind === 'author_note'
                    ? 'Project-authored note'
                    : 'PDF excerpt'}{' '}
                  ·{' '}
                  {found.eligibleSources.some((item) => item.id === source.id)
                    ? 'Eligible context'
                    : 'Local retrieval only'}
                  {reply?.evidence?.sources.some((item) => item.id === source.id) &&
                    ' · Supplied to model'}
                  {reply?.evidence?.citedIds?.includes(source.id) &&
                    ' · Citation ID verified; claim support requires review'}
                </p>
                <p className="hint">{source.id}</p>
                <p>{source.excerpt}</p>
                <a href={source.url} target="_blank" rel="noreferrer">
                  Open source
                </a>
              </details>
            ))}
          </section>
        )}
        {reply && (
          <section className="grid gap-4 min-w-0" aria-label="Model answer">
            <h3>Model answer</h3>
            <p>{reply.text}</p>
            <p className="hint">
              {reply.model ?? 'Local safety response'} ·{' '}
              {reply.evidence?.citedIds?.length ?? 0} validated reference IDs
            </p>
          </section>
        )}
      </div>
    </Modal>
  );
}
