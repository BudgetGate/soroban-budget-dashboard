import { describe, it, expect } from 'vitest';
import type { Snapshot, SnapshotFunction } from './api';
import { metricJumps, sortJumps } from './metrics';

function fn(name: string, overrides: Partial<SnapshotFunction> = {}): SnapshotFunction {
  return {
    name,
    fixture_id: `${name}_fixture`,
    cpu_instructions: 100,
    memory_bytes: null,
    read_bytes: 0,
    write_bytes: 0,
    read_entries: 0,
    write_entries: 0,
    pct_of_network_cap: 0,
    ...overrides,
  };
}

function history(perCommit: SnapshotFunction[][], dates?: string[]): Snapshot[] {
  return perCommit.map((functions, i) => ({
    schema_version: '2.0',
    network: 'testnet',
    generated_at: dates?.[i] ?? `2026-10-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    commit_sha: `c${i}`.padEnd(7, '0'),
    functions,
  }));
}

describe('metricJumps', () => {
  it('lists every rise above the limit with commit, date, function, metric and values', () => {
    const snaps = history([
      [fn('mint', { cpu_instructions: 100 })],
      [fn('mint', { cpu_instructions: 130 })],
      [fn('mint', { cpu_instructions: 140 })],
    ]);
    const jumps = metricJumps(snaps);
    expect(jumps).toHaveLength(1);
    expect(jumps[0]).toMatchObject({
      commit: 'c100000',
      generatedAt: '2026-10-02T12:00:00Z',
      functionName: 'mint',
      metric: 'cpu_instructions',
      before: 100,
      after: 130,
      undone: false,
      undoneCommit: null,
      undoneValue: null,
    });
    expect(jumps[0].pct).toBeCloseTo(30, 5);
  });

  it('ignores a rise at the limit, a fall, and unknown values', () => {
    const atLimit = history([[fn('mint', { cpu_instructions: 100 })], [fn('mint', { cpu_instructions: 110 })]]);
    expect(metricJumps(atLimit)).toEqual([]);
    expect(metricJumps(atLimit, 9)).toHaveLength(1);

    const unknown = history([
      [fn('mint', { read_entries: null })],
      [fn('mint', { read_entries: 10 })],
      [fn('mint', { read_entries: 20 })],
    ]);
    expect(metricJumps(unknown).map(j => j.commit)).toEqual(['c200000']);
    expect(metricJumps(unknown)[0]).toMatchObject({ before: 10, after: 20 });
  });

  it('includes a rise from 0 with no percentage', () => {
    const snaps = history([
      [fn('mint', { write_entries: 0 })],
      [fn('mint', { write_entries: 1 })],
    ]);
    const [jump] = metricJumps(snaps);
    expect(jump).toMatchObject({ before: 0, after: 1, pct: null });
  });

  it('marks a jump undone when a later measurement returns to the old value or below', () => {
    const undone = history([
      [fn('mint', { cpu_instructions: 100 })],
      [fn('mint', { cpu_instructions: 130 })],
      [fn('mint', { cpu_instructions: 100 })],
    ]);
    expect(metricJumps(undone)[0]).toMatchObject({
      undone: true,
      undoneCommit: 'c200000',
      undoneValue: 100,
    });

    const stillHigh = history([
      [fn('mint', { cpu_instructions: 100 })],
      [fn('mint', { cpu_instructions: 130 })],
      [fn('mint', { cpu_instructions: 120 })],
    ]);
    expect(metricJumps(stillHigh)[0]).toMatchObject({ undone: false, undoneCommit: null });
  });

  it('compares across a snapshot that lacks the function', () => {
    const snaps = history([
      [fn('mint', { cpu_instructions: 100 })],
      [fn('other')],
      [fn('mint', { cpu_instructions: 150 })],
    ]);
    expect(metricJumps(snaps)).toHaveLength(1);
    expect(metricJumps(snaps)[0]).toMatchObject({ before: 100, after: 150, commit: 'c200000' });
  });

  it('is empty for empty or single-snapshot histories', () => {
    expect(metricJumps([])).toEqual([]);
    expect(metricJumps(history([[fn('mint')]]))).toEqual([]);
  });
});

describe('sortJumps', () => {
  const snaps = history(
    [
      [fn('mint', { cpu_instructions: 100 })],
      [fn('mint', { cpu_instructions: 200 })],
      [fn('burn', { cpu_instructions: 10 })],
      [fn('burn', { cpu_instructions: 0 })],
      [fn('burn', { cpu_instructions: 5 })],
      [fn('mint', { cpu_instructions: 240 })],
    ],
    ['2026-10-01T12:00:00Z', '2026-10-02T12:00:00Z', '2026-10-03T12:00:00Z', '2026-10-04T12:00:00Z', '2026-10-05T12:00:00Z', '2026-10-06T12:00:00Z'],
  );
  const jumps = metricJumps(snaps);

  it('sorts newest first by date', () => {
    expect(sortJumps(jumps, 'date').map(j => j.commit)).toEqual(['c500000', 'c400000', 'c100000']);
  });

  it('sorts by percentage size, with a rise from 0 first, and leaves the input alone', () => {
    const before = jumps.map(j => j.commit);
    const sorted = sortJumps(jumps, 'size');
    expect(sorted.map(j => j.pct)).toEqual([null, 100, 20]);
    expect(jumps.map(j => j.commit)).toEqual(before);
  });
});
