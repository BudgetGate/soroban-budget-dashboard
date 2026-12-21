import { describe, expect, it } from 'vitest';
import { canStoreNotes, exportNotes, loadNotes, notesStorageKey, NOTE_MAX_LENGTH, parseImportedNotes, saveNotes, shortCommit } from './notes';


// Two data sources; an address without a token, so its notes can be stored.
const A = 'https://example.com/a.json';
const B = 'https://example.com/b.json';

describe('commit notes storage', () => {
  it('names a commit by its first seven characters', () => {
    expect(shortCommit('0123456789abcdef')).toBe('0123456');
    expect(shortCommit(' abc ')).toBe('abc');
  });

  it('keeps the notes of each source apart', () => {
    window.localStorage.clear();
    expect(saveNotes(A, { abc1234: 'x' })).toBe(true);
    expect(loadNotes(A)).toEqual({ abc1234: 'x' });
    expect(loadNotes(B)).toEqual({});
    expect(notesStorageKey('https://x/y?z=1')).toContain(encodeURIComponent('https://x/y?z=1'));
  });

  it('removes the entry when the last note goes', () => {
    window.localStorage.clear();
    saveNotes(A, { abc1234: 'x' });
    saveNotes(A, {});
    expect(window.localStorage.getItem(notesStorageKey(A))).toBeNull();
  });

  it('ignores damaged stored data', () => {
    window.localStorage.setItem(notesStorageKey(A), '{not json');
    expect(loadNotes(A)).toEqual({});
    window.localStorage.setItem(notesStorageKey(A), JSON.stringify(['x']));
    expect(loadNotes(A)).toEqual({});
    window.localStorage.setItem(notesStorageKey(A), JSON.stringify({ abc1234: 5, def5678: 'ok' }));
    expect(loadNotes(A)).toEqual({ def5678: 'ok' });
  });

  it('exports the notes only', () => {
    expect(JSON.parse(exportNotes({ abc1234: 'x' }))).toEqual({ format: 'commit-notes', version: 1, notes: { abc1234: 'x' } });
  });

  it('imports a valid file, shortening commits and cutting long texts', () => {
    const long = 'x'.repeat(NOTE_MAX_LENGTH + 50);
    const result = parseImportedNotes(JSON.stringify({ format: 'commit-notes', version: 1, notes: { '0123456789abcdef': ' hello ', fedcba9: long, empty: '  ' } }));
    expect(result).toEqual({ ok: true, notes: { '0123456': 'hello', fedcba9: 'x'.repeat(NOTE_MAX_LENGTH) }, skipped: 1 });
  });

  it('refuses what is not a notes file', () => {
    expect(parseImportedNotes('nope')).toEqual({ ok: false, error: 'That file is not valid JSON.' });
    expect(parseImportedNotes('null')).toMatchObject({ ok: false });
    expect(parseImportedNotes(JSON.stringify({ format: 'other', version: 1, notes: {} }))).toMatchObject({ ok: false });
    expect(parseImportedNotes(JSON.stringify({ format: 'commit-notes', version: 2, notes: {} }))).toMatchObject({ ok: false });
    expect(parseImportedNotes(JSON.stringify({ format: 'commit-notes', version: 1, notes: ['a'] }))).toEqual({ ok: false, error: 'That file has no usable notes.' });
    expect(parseImportedNotes(JSON.stringify({ format: 'commit-notes', version: 1, notes: { a: 3 } }))).toEqual({ ok: false, error: 'That file has no usable notes.' });
  });

  it('accepts an empty notes object', () => {
    expect(parseImportedNotes(JSON.stringify({ format: 'commit-notes', version: 1, notes: {} }))).toEqual({ ok: true, notes: {}, skipped: 0 });
  });
});

describe('notes for an address that cannot be stored', () => {
  const tokenSource = 'https://raw.githubusercontent.com/o/r/main/history.json?token=GHSAT0SECRET';

  it('never writes the address of a source with a token to storage', () => {
    expect(canStoreNotes('sample-data')).toBe(true);
    expect(canStoreNotes('https://raw.githubusercontent.com/o/r/main/history.json')).toBe(true);
    expect(canStoreNotes(tokenSource)).toBe(false);
    expect(saveNotes(tokenSource, { abc1234: 'kept in memory only' })).toBe(false);
    expect(Object.keys(window.localStorage).some(key => key.includes('GHSAT0SECRET'))).toBe(false);
    expect(loadNotes(tokenSource)).toEqual({});
  });
});
