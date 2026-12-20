import { isSafeToStore } from './recentSources';
import { SAMPLE_SOURCE } from './mutedAlerts';

// The reader's own notes on commits. They live in this browser's localStorage, one set per data
// source, and can be exported to a file and imported again. They are plain text: the page shows
// them as text, never as HTML.

export type CommitNotes = Record<string, string>;

export const NOTE_MAX_LENGTH = 500;
const COMMIT_LENGTH = 7;
const MAX_IMPORTED = 5000;
export const MAX_IMPORT_BYTES = 1_000_000;
const FORMAT = 'commit-notes';

// Charts and tables name a commit by its first seven characters, so notes do too.
export function shortCommit(commit: string): string {
  return commit.trim().substring(0, COMMIT_LENGTH);
}

export function notesStorageKey(sourceKey: string): string {
  return `soroban-budget-dashboard:commit-notes:${encodeURIComponent(sourceKey)}`;
}

// Keeps only entries that are a commit and a non-empty text; longer texts are cut.
function clean(value: unknown): { notes: CommitNotes; skipped: number } {
  const notes: CommitNotes = {};
  let skipped = 0;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { notes, skipped: 1 };
  const entries = Object.entries(value as Record<string, unknown>);
  for (const [commit, text] of entries.slice(0, MAX_IMPORTED)) {
    const key = shortCommit(commit);
    if (key === '' || typeof text !== 'string' || text.trim() === '') {
      skipped += 1;
      continue;
    }
    notes[key] = text.trim().substring(0, NOTE_MAX_LENGTH);
  }
  return { notes, skipped: skipped + Math.max(0, entries.length - MAX_IMPORTED) };
}

// Notes are kept under the source's address, so an address with a user name, password or token is
// never written to storage, as with recent sources and muted alerts; its notes last until the page closes.
export function canStoreNotes(sourceKey: string): boolean {
  return sourceKey === SAMPLE_SOURCE || isSafeToStore(sourceKey);
}

export function loadNotes(sourceKey: string): CommitNotes {
  if (!canStoreNotes(sourceKey)) return {};
  try {
    const stored = window.localStorage.getItem(notesStorageKey(sourceKey));
    return stored ? clean(JSON.parse(stored)).notes : {};
  } catch {
    return {};
  }
}

// false when the notes were not saved (the browser did not allow it, or the address cannot be
// stored); the notes then last until the page is closed.
export function saveNotes(sourceKey: string, notes: CommitNotes): boolean {
  if (!canStoreNotes(sourceKey)) return false;
  try {
    if (Object.keys(notes).length === 0) window.localStorage.removeItem(notesStorageKey(sourceKey));
    else window.localStorage.setItem(notesStorageKey(sourceKey), JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
}

// The file holds the notes only: not the source's address, which can carry a token.
export function exportNotes(notes: CommitNotes): string {
  return JSON.stringify({ format: FORMAT, version: 1, notes }, null, 2);
}

export type ImportResult =
  | { ok: true; notes: CommitNotes; skipped: number }
  | { ok: false; error: string };

export function parseImportedNotes(text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (typeof data !== 'object' || data === null || (data as { format?: unknown }).format !== FORMAT) {
    return { ok: false, error: 'That file is not a notes file exported from this dashboard.' };
  }
  if ((data as { version?: unknown }).version !== 1) {
    return { ok: false, error: 'That notes file has a version this dashboard does not know.' };
  }
  const { notes, skipped } = clean((data as { notes?: unknown }).notes);
  if (Object.keys(notes).length === 0 && skipped > 0) return { ok: false, error: 'That file has no usable notes.' };
  return { ok: true, notes, skipped };
}
