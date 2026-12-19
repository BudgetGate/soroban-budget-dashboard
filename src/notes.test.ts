import { describe, expect, it } from 'vitest';
import { exportNotes, loadNotes, notesStorageKey, NOTE_MAX_LENGTH, parseImportedNotes, saveNotes, shortCommit } from './notes';

describe('commit notes storage', () => {
  it('names a commit by its first seven characters', () => {
    expect(shortCommit('0123456789abcdef')).toBe('0123456');
    expect(shortCommit(' abc ')).toBe('abc');
  });

  it('keeps the notes of each source apart', () => {
    window.localStorage.clear();
    expect(saveNotes('a', { abc1234: 'x' })).toBe(true);
    expect(loadNotes('a')).toEqual({ abc1234: 'x' });
    expect(loadNotes('b')).toEqual({});
    expect(notesStorageKey('https://x/y?z=1')).toContain(encodeURIComponent('https://x/y?z=1'));
  });

  it('removes the entry when the last note goes', () => {
    window.localStorage.clear();
    saveNotes('a', { abc1234: 'x' });
    saveNotes('a', {});
    expect(window.localStorage.getItem(notesStorageKey('a'))).toBeNull();
  });

  it('ignores damaged stored data', () => {
    window.localStorage.setItem(notesStorageKey('a'), '{not json');
    expect(loadNotes('a')).toEqual({});
    window.localStorage.setItem(notesStorageKey('a'), JSON.stringify(['x']));
    expect(loadNotes('a')).toEqual({});
    window.localStorage.setItem(notesStorageKey('a'), JSON.stringify({ abc1234: 5, def5678: 'ok' }));
    expect(loadNotes('a')).toEqual({ def5678: 'ok' });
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
