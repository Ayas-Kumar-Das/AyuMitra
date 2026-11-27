// Shows the conversation memories that a signed-in user can review and manage. The profile
// page uses it for saved items associated with either assistant.

/** Lists approved memories for a chosen profile and handles individual or bulk removal. */

import { useEffect, useState } from 'react';
import { ActionFeedback, useAction } from '../../components/ActionFeedback';
import {
  modules,
  type ApprovedRecord,
  type AyuClient,
  type Module,
  type Profile,
  type RecordPath,
} from '../../services/api';
import { profileName } from '../chat/ChatDialog';

export function ApprovedMemory({
  api,
  profiles,
  enabled,
  onSessionInvalidated,
}: {
  api: AyuClient;
  profiles: Profile[];
  enabled: boolean;
  onSessionInvalidated: () => void;
}) {
  const [profileId, setProfileId] = useState(profiles[0]?.id ?? '');
  const [kind, setKind] = useState<RecordPath>('memories');
  const [loaded, setLoaded] = useState(false);
  const [items, setItems] = useState<ApprovedRecord[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [editing, setEditing] = useState<ApprovedRecord | 'new' | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [share, setShare] = useState(false);
  const [module, setModule] = useState<Module>('tann');
  const action = useAction();
  const hasProfile = profiles.some((profile) => profile.id === profileId);
  const shownProfile = hasProfile ? profileId : (profiles[0]?.id ?? '');

  async function fetchList(after?: string) {
    const result = await api.records(kind, shownProfile, after);
    setItems((current) => (after ? [...current, ...result.items] : result.items));
    setNext(result.next);
    setLoaded(true);
  }
  function reset() {
    setLoaded(false);
    setItems([]);
    setNext(null);
    setEditing(null);
    setDeleting(null);
    setContent('');
  }
  useEffect(() => {
    if (hasProfile) return;
    reset();
    setProfileId(profiles[0]?.id ?? '');
  }, [hasProfile, profiles]);
  function edit(record: ApprovedRecord | 'new') {
    setEditing(record);
    setContent(record === 'new' ? '' : record.content);
    setShare(record !== 'new' && record.share);
  }

  return (
    <div className="grid gap-4 min-w-0 memory-area">
      <p>
        Review facts you approved and any approved summaries associated with the selected
        profile.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label>
          Profile
          <select
            value={shownProfile}
            disabled={action.busy}
            onChange={(e) => {
              setProfileId(e.target.value);
              reset();
            }}
          >
            {profiles.map((profile) => (
              <option value={profile.id} key={profile.id}>
                {profileName(profile)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Record type
          <select
            value={kind}
            disabled={action.busy}
            onChange={(e) => {
              setKind(e.target.value as RecordPath);
              reset();
            }}
          >
            <option value="memories">Approved facts</option>
            <option value="summaries">Approved summaries</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
        <button
          className="secondary"
          disabled={action.busy || !shownProfile}
          onClick={() => void action.run(() => fetchList())}
        >
          {loaded ? 'Refresh records' : 'View records'}
        </button>
        {kind === 'memories' && enabled && !editing && (
          <button
            className="secondary"
            disabled={action.busy || !shownProfile}
            onClick={() => edit('new')}
          >
            Add approved fact
          </button>
        )}
      </div>
      <ActionFeedback {...action} />
      {hasProfile && editing && (
        <form
          className="grid gap-4 min-w-0 inline-editor p-[1rem] [background:#fffaf27a] rounded-[.75rem]"
          onSubmit={async (e) => {
            e.preventDefault();
            const text = content.trim();
            if (!text) return;
            const id = editing === 'new' ? null : editing.id;
            await action.run(async () => {
              const changed = await api.saveRecord(kind, id, {
                content: text,
                share,
                ...(!id && { module, profileId: shownProfile }),
              });
              if (id) onSessionInvalidated();
              setContent('');
              setEditing(null);
              setItems((existing) =>
                id
                  ? existing.map((item) => (item.id === id ? changed : item))
                  : [changed, ...existing],
              );
            }, 'Approved record saved.');
          }}
        >
          {editing === 'new' && (
            <label>
              Module
              <select
                value={module}
                onChange={(e) => setModule(e.target.value as Module)}
              >
                <option value="tann">AyuTann</option>
                <option value="mann">AyuMann</option>
              </select>
            </label>
          )}
          <label>
            Approved text
            <textarea
              rows={3}
              maxLength={1000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
            />
          </label>
          <label className="switch-line">
            <input
              type="checkbox"
              checked={share}
              onChange={(e) => setShare(e.target.checked)}
            />{' '}
            Allow this record to be shared across modules
          </label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
            <button className="primary" disabled={action.busy || !content.trim()}>
              Approve and save
            </button>
            <button
              type="button"
              className="secondary"
              disabled={action.busy}
              onClick={() => {
                setEditing(null);
                setContent('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {hasProfile && loaded && items.length === 0 && (
        <p className="notice">No approved records for this profile.</p>
      )}
      {hasProfile && items.length > 0 && (
        <ul className="record-list">
          {items.map((record) => (
            <li key={record.id}>
              <small>
                {modules[record.module]} ·{' '}
                {new Date(record.created_at).toLocaleDateString()} ·{' '}
                {record.share ? 'Shareable' : 'Module only'}
              </small>
              <p>{record.content}</p>
              {deleting === record.id ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
                  <span>Delete this record?</span>
                  <button
                    className="secondary"
                    disabled={action.busy}
                    onClick={() => setDeleting(null)}
                  >
                    Cancel
                  </button>
                  <button
                    className="danger-button"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(async () => {
                        await api.deleteRecord(kind, record.id);
                        onSessionInvalidated();
                        setItems((current) =>
                          current.filter((item) => item.id !== record.id),
                        );
                        setDeleting(null);
                      }, 'Record deleted.')
                    }
                  >
                    Delete record
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 min-w-0">
                  <button
                    className="text-button"
                    disabled={action.busy || editing !== null}
                    onClick={() => edit(record)}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button"
                    disabled={action.busy || editing !== null}
                    onClick={() => setDeleting(record.id)}
                  >
                    Delete
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {hasProfile && next && (
        <button
          className="secondary"
          disabled={action.busy}
          onClick={() => void action.run(() => fetchList(next))}
        >
          Load more
        </button>
      )}
    </div>
  );
}
