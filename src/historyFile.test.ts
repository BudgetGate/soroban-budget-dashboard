import { describe, expect, it } from 'vitest';
import { parseHistory } from './api';
import type { SnapshotHistory } from './api';
import { historyFileName, historyFileText, notMeasured } from './historyFile';
import { toChartPoints } from './metrics';
import counterV1 from './testdata/counter_snapshot_v1.json';
import counterV2 from './testdata/counter_snapshot_v2.json';
import testnet from './testdata/snapshot_testnet.json';

const real = parseHistory({ snapshots: [counterV1, counterV2, testnet] });
const load = (text: string) => parseHistory(JSON.parse(text));
const part = { functions: ['bump'], startIndex: 0, endIndex: 1 };

describe('historyFileText', () => {
  it('saves a complete history exactly as it was loaded, with fields the dashboard does not know', () => {
    const history = { snapshots: [{ ...real.snapshots[0], tool: 'x' }], writer: 'action' } as unknown as SnapshotHistory;
    expect(JSON.parse(historyFileText(history, false))).toEqual(history);
  });

  it('marks sample data, and the mark survives loading and saving again', () => {
    const read = load(historyFileText(real, true));
    expect(read.snapshots).toEqual(real.snapshots);
    expect(notMeasured(read)).toBe('sample');
    expect(notMeasured(load(historyFileText(read, false)))).toBe('sample');
    expect(notMeasured(load(historyFileText(read, false, part)))).toBe('sample');
  });

  it('saves a part, says so, and draws the same charts when loaded', () => {
    const read = load(historyFileText(real, false, part));
    expect(read.dashboard_note).toEqual({
      text: 'Part of a longer history: snapshots 1 to 2 of 3, with only these functions: bump.',
      part: { functions: ['bump'], first_snapshot: 1, last_snapshot: 2, total_snapshots: 3 },
    });
    expect(notMeasured(read)).toBeNull();
    // Snapshots load oldest first when every time is valid: core's testnet snapshot has no bump,
    // so it is a gap, not a missing snapshot.
    expect(read.snapshots.map(s => s.functions.length)).toEqual([0, 1]);
    expect(toChartPoints(read.snapshots, 'bump')).toEqual(toChartPoints(real.snapshots.slice(0, 2), 'bump'));
  });

  it('says a range with every function is a part', () => {
    const read = load(historyFileText(real, false, { functions: [], startIndex: 0, endIndex: 1 }));
    expect(read.dashboard_note).toMatchObject({
      text: 'Part of a longer history: snapshots 1 to 2 of 3, with every function.',
      part: { functions: null },
    });
    expect(read.snapshots).toEqual(real.snapshots.slice(0, 2));
  });

  it.each([undefined, null, 'sample', {}, { not_measured: 'x' }, ['sample']])('reads no mark from %j', dashboard_note => {
    expect(notMeasured({ ...real, dashboard_note })).toBeNull();
  });
});

describe('historyFileName', () => {
  const now = new Date(Date.UTC(2026, 11, 18, 23, 59));
  it.each([
    { source: '', name: 'sample-data-2026-12-18-history.json' },
    { source: 'github://BudgetGate/action-test/some-branch/history.json', name: 'BudgetGate-action-test-2026-12-18-history.json' },
    { source: 'https://raw.githubusercontent.com/o/r/budgetgate-history/history.json', name: 'o-r-2026-12-18-history.json' },
    { source: 'https://user:secret@example.test/h.json?token=abc', name: 'example.test-2026-12-18-history.json' },
    { source: 'http://localhost:5173/generated/x.json', name: 'localhost-2026-12-18-history.json' },
    { source: 'github://../a b:c*?/main/h.json', name: 'a-b-c-2026-12-18-history.json' },
    { source: 'github://日本/語/main/h.json', name: 'history-2026-12-18-history.json' },
    { source: 'not a url', name: 'history-2026-12-18-history.json' },
  ])('names $source', ({ source, name }) => {
    expect(historyFileName(source, false, now)).toBe(name);
  });

  it('names a part and limits the length', () => {
    expect(historyFileName('', true, now)).toBe('sample-data-2026-12-18-history-part.json');
    expect(historyFileName(`github://${'o'.repeat(300)}/r/main/h.json`, false, now).length).toBeLessThan(120);
  });
});
