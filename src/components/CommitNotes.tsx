import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { exportNotes, MAX_IMPORT_BYTES, NOTE_MAX_LENGTH, parseImportedNotes } from '../notes';
import type { CommitNotes as Notes } from '../notes';

export interface NoteCommit {
  commit: string;
  generatedAt: string;
}

interface CommitNotesProps {
  // Every snapshot's commit, newest first.
  commits: NoteCommit[];
  notes: Notes;
  // false when the browser did not allow saving.
  saved: boolean;
  onSetNote: (commit: string, text: string) => void;
  onImport: (notes: Notes) => void;
}

const field = 'glass-input px-3 py-2 text-xs w-full';

// Personal notes on commits. They are kept in this browser, for this data source, and nobody else sees them.
function CommitNotes({ commits, notes, saved, onSetNote, onImport }: CommitNotesProps) {
  const [chosen, setChosen] = useState('');
  const commit = commits.some(c => c.commit === chosen) ? chosen : (commits[0]?.commit ?? '');
  // The text being typed, for the commit it was typed for.
  const [draft, setDraft] = useState<{ commit: string; text: string } | null>(null);
  const text = draft && draft.commit === commit ? draft.text : (notes[commit] ?? '');
  const [message, setMessage] = useState('');

  const inHistory = new Set(commits.map(c => c.commit));
  const here = commits.filter(c => notes[c.commit] !== undefined);
  const elsewhere = Object.keys(notes).filter(key => !inHistory.has(key)).length;

  const save = () => {
    onSetNote(commit, text);
    setDraft(null);
    setMessage(text.trim() === '' ? `Removed the note on ${commit}.` : `Saved the note on ${commit}.`);
  };

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([exportNotes(notes)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'commit-notes.json';
    link.click();
    URL.revokeObjectURL(url);
    setMessage(`Exported ${Object.keys(notes).length} ${Object.keys(notes).length === 1 ? 'note' : 'notes'}.`);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setMessage('That file is too large to be a notes file.');
      return;
    }
    const result = parseImportedNotes(await file.text());
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    onImport(result.notes);
    const count = Object.keys(result.notes).length;
    setMessage(`Imported ${count} ${count === 1 ? 'note' : 'notes'}${result.skipped > 0 ? `; skipped ${result.skipped} ${result.skipped === 1 ? 'entry' : 'entries'} that could not be used` : ''}.`);
  };

  return (
    <div role="group" aria-label="Notes on commits" className="glass-panel p-6 mb-8">
      <h2 className="text-sm font-bold text-[#00ff9d] tracking-widest uppercase flex items-center gap-2 mb-2">
        <NotebookPen className="w-4 h-4" /> Your notes on commits
      </h2>
      <p className="text-xs text-[#00ff9d]/70 leading-relaxed mb-4">
        Write down why a number changed. Notes are kept in this browser, for this data source only. Nobody else sees them
        unless you export them and share the file. They appear on the charts and in the history tables.
      </p>

      {commits.length > 0 && (
        <div className="grid gap-3 md:grid-cols-[14rem_1fr] items-start">
          <label className="text-xs text-[#00ff9d] font-bold uppercase tracking-widest">
            Commit
            <select className={`${field} mt-1 normal-case font-normal`} value={commit} onChange={event => setChosen(event.target.value)}>
              {commits.map(c => (
                <option key={c.commit} value={c.commit}>
                  {c.commit}{notes[c.commit] !== undefined ? ' (has a note)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[#00ff9d] font-bold uppercase tracking-widest">
            Note
            <textarea
              className={`${field} mt-1 normal-case font-normal`}
              rows={2}
              maxLength={NOTE_MAX_LENGTH}
              value={text}
              onChange={event => setDraft({ commit, text: event.target.value })}
            />
            <span className="text-[10px] text-[#00ff9d]/60 normal-case font-normal">{text.length} of {NOTE_MAX_LENGTH} characters</span>
          </label>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={commits.length === 0 || (text.trim() === '' && notes[commit] === undefined)} className="glass-button px-4 py-2 text-xs disabled:opacity-40">
          {text.trim() === '' && notes[commit] !== undefined ? 'Remove note' : 'Save note'}
        </button>
        <button type="button" onClick={exportFile} disabled={Object.keys(notes).length === 0} className="glass-button px-4 py-2 text-xs disabled:opacity-40">Export notes</button>
        <label className="glass-button px-4 py-2 text-xs cursor-pointer">
          Import notes
          <input type="file" accept="application/json,.json" className="sr-only" onChange={event => { void importFile(event.target.files?.[0]); event.target.value = ''; }} />
        </label>
      </div>

      <p role="status" className="mt-3 text-[10px] text-[#00ff9d]/70 uppercase min-h-4">{message}</p>
      {!saved && (
        <p role="alert" className="mt-1 text-[10px] text-[#ff0080] uppercase">
          These notes are not saved: this browser did not allow it, or the data source address holds a token or password. They last until you close the page; export them to keep them.
        </p>
      )}

      {here.length > 0 && (
        <ul aria-label="Saved notes" className="mt-4 space-y-1 text-xs">
          {here.map(c => (
            <li key={c.commit}>
              <button type="button" className="text-[#00ff9d] font-bold underline mr-2" onClick={() => { setChosen(c.commit); setDraft(null); }}>{c.commit}</button>
              <span className="text-[#00ff9d]/80 break-words">{notes[c.commit]}</span>
            </li>
          ))}
        </ul>
      )}
      {elsewhere > 0 && (
        <p className="mt-2 text-[10px] text-[#00ff9d]/60 uppercase">
          {elsewhere} saved {elsewhere === 1 ? 'note is' : 'notes are'} for {elsewhere === 1 ? 'a commit' : 'commits'} that {elsewhere === 1 ? 'is' : 'are'} not in this history, and kept.
        </p>
      )}
    </div>
  );
}

export default CommitNotes;
