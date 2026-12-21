import { useState } from 'react';
import { loadNotes, saveNotes, shortCommit } from './notes';
import type { CommitNotes } from './notes';

// The notes for one data source. A source with other notes is read when it changes.
export function useNotes(sourceKey: string) {
  const [state, setState] = useState(() => ({ sourceKey, notes: loadNotes(sourceKey), saved: true }));
  const current = state.sourceKey === sourceKey ? state : { sourceKey, notes: loadNotes(sourceKey), saved: true };

  const replace = (notes: CommitNotes) => setState({ sourceKey, notes, saved: saveNotes(sourceKey, notes) });
  const setNote = (commit: string, text: string) => {
    const next = { ...current.notes };
    const key = shortCommit(commit);
    if (text.trim() === '') delete next[key];
    else next[key] = text.trim();
    replace(next);
  };
  const merge = (imported: CommitNotes) => replace({ ...current.notes, ...imported });

  return { notes: current.notes, saved: current.saved, setNote, merge };
}
