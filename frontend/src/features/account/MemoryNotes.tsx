// The notes AyuTann and AyuMann keep between chats, shown in Profile.

import { useState } from 'react';
import type { MemoryNote } from '../../services/accountClient';
import { errorText } from '../../services/api';
import { forgetAllNotes, forgetNote, setMemory, useChatMemory } from './memory-notes';
import './memory-notes.css';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const who = (note: MemoryNote) => (note.about === 'self' ? 'You' : `Your ${note.about}`);
function detail(note: MemoryNote) {
  const date = new Date(note.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  if (note.hint) return `Small hint for AyuTann, ${date}`;
  const from = `From your chat with ${note.from === 'mann' ? 'AyuMann' : 'AyuTann'}, ${date}`;
  if (note.private) return `${from}. Private: not mentioned unless you bring it up.`;
  return note.from === 'mann' ? `${from}. AyuTann cannot see this.` : `${from}.`;
}

/** The part of Profile where notes can be switched off, read and deleted. */
export function MemorySection() {
  const memory = useChatMemory();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // The switch moves at once and returns to the saved answer if saving fails.
  const [wanted, setWanted] = useState<boolean>();
  if (!memory) return null;
  const run = async (work: Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await work;
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="memory-section">
      <h2>What AyuTann and AyuMann remember</h2>
      <label className="profile-setting">
        <span>
          Keep small notes from my chats
          <small id="memory-use-note">
            Google’s AI writes the notes after a chat, and they go along with your later messages.
            AyuMann can use notes from AyuTann. AyuTann gets only small hints from AyuMann.
          </small>
        </span>
        <input
          type="checkbox"
          aria-label="Keep small notes from my chats"
          aria-describedby="memory-use-note"
          checked={wanted ?? memory.on === true}
          disabled={busy}
          onChange={(event) => {
            setWanted(event.target.checked);
            void run(setMemory(event.target.checked)).then(() => setWanted(undefined));
          }}
        />
      </label>
      {memory.notes.length > 0 ? (
        <>
          {!memory.on && <p>These notes are not used while this is off.</p>}
          <ul className="memory-list">
            {[...memory.notes].reverse().map((note) => {
              const text = note.hint ? capital(note.hint) : `${who(note)}: ${note.text}`;
              return (
                <li key={note.id}>
                  <span>
                    {text}
                    <small>{detail(note)}</small>
                  </span>
                  <button
                    type="button"
                    aria-label={`Delete note: ${text}`}
                    disabled={busy}
                    onClick={() => void run(forgetNote(note.id))}
                  >
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="memory-clear"
            disabled={busy}
            onClick={() => void run(forgetAllNotes())}
          >
            Delete all notes
          </button>
        </>
      ) : (
        <p>No notes yet.</p>
      )}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
