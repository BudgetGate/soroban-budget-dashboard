import { describe, it, expect } from 'vitest';
import { orderSnapshots } from './snapshotOrder';
import { parseHistory } from './api';
import { findTrends } from './trends';
import type { Snapshot, SnapshotFunction } from './api';

function fn(name: string, cpu = 100): SnapshotFunction {
  return {
    name,
    fixture_id: `${name}_fixture`,
    cpu_instructions: cpu,
    memory_bytes: null,
    read_bytes: 0,
    write_bytes: 0,
    read_entries: 0,
    write_entries: 0,
    pct_of_network_cap: 0,
  };
}

function snap(commit: string, generatedAt: string, cpu = 100): Snapshot {
  return {
    schema_version: '2.0',
    network: 'testnet',
    generated_at: generatedAt,
    commit_sha: commit,
    functions: [fn('mint', cpu)],
  };
}

describe('orderSnapshots', () => {
  it('puts snapshots in time order when every time is valid', () => {
    const late = snap('ccccccc', '2026-08-03T12:00:00Z');
    const early = snap('aaaaaaa', '2026-08-01T12:00:00Z');
    const middle = snap('bbbbbbb', '2026-08-02T12:00:00Z');

    const { snapshots, order } = orderSnapshots([late, early, middle]);

    expect(snapshots.map(s => s.commit_sha)).toEqual(['aaaaaaa', 'bbbbbbb', 'ccccccc']);
    expect(order).toEqual({ allTimes: true, reordered: true, repeated: [] });
  });

  it('keeps the file order when the snapshots are already oldest first', () => {
    const first = snap('aaaaaaa', '2026-08-01T12:00:00Z');
    const second = snap('bbbbbbb', '2026-08-02T12:00:00Z');

    const { snapshots, order } = orderSnapshots([first, second]);

    expect(snapshots).toEqual([first, second]);
    expect(order.reordered).toBe(false);
    expect(order.allTimes).toBe(true);
  });

  it('keeps equal times in file order', () => {
    const first = snap('aaaaaaa', '2026-08-01T12:00:00Z');
    const second = snap('bbbbbbb', '2026-08-01T12:00:00Z');

    const { snapshots, order } = orderSnapshots([first, second]);

    expect(snapshots).toEqual([first, second]);
    expect(order.reordered).toBe(false);
  });

  it.each([
    { name: 'an empty time', value: '' },
    { name: 'a placeholder time', value: 'dynamic' },
    { name: 'a stray number', value: '2026' },
  ])('keeps the file order when any snapshot has $name', ({ value }) => {
    const late = snap('ccccccc', '2026-08-03T12:00:00Z');
    const undated = snap('bbbbbbb', value);
    const early = snap('aaaaaaa', '2026-08-01T12:00:00Z');

    const { snapshots, order } = orderSnapshots([late, undated, early]);

    expect(snapshots).toEqual([late, undated, early]);
    expect(order.allTimes).toBe(false);
    expect(order.reordered).toBe(false);
  });

  it('keeps the last copy of a repeated commit and records the copies left out', () => {
    const first = snap('aaaaaaa', '2026-08-01T12:00:00Z', 1000);
    const earlier = snap('bbbbbbb', '2026-08-02T12:00:00Z', 1200);
    const later = snap('bbbbbbb', '2026-08-03T12:00:00Z', 1200);

    const { snapshots, order } = orderSnapshots([first, earlier, later]);

    expect(snapshots).toEqual([first, later]);
    expect(order.repeated).toHaveLength(1);
    expect(order.repeated[0].commit).toBe('bbbbbbb');
    expect(order.repeated[0].kept).toBe(later);
    expect(order.repeated[0].dropped).toEqual([earlier]);
    expect(order.repeated[0].different).toBe(false);
  });

  it('says when repeated copies have different measurements', () => {
    const first = snap('aaaaaaa', '2026-08-01T12:00:00Z', 1000);
    const earlier = snap('bbbbbbb', '2026-08-02T12:00:00Z', 1100);
    const later = snap('bbbbbbb', '2026-08-03T12:00:00Z', 1200);

    const { snapshots, order } = orderSnapshots([first, earlier, later]);

    expect(snapshots).toEqual([first, later]);
    expect(snapshots[1].functions[0].cpu_instructions).toBe(1200);
    expect(order.repeated[0].different).toBe(true);
  });

  it('counts the newest copy when times were out of order', () => {
    const newest = snap('bbbbbbb', '2026-08-03T12:00:00Z', 1300);
    const other = snap('aaaaaaa', '2026-08-01T12:00:00Z', 1000);
    const oldest = snap('bbbbbbb', '2026-08-02T12:00:00Z', 1100);

    const { snapshots, order } = orderSnapshots([newest, other, oldest]);

    expect(snapshots).toEqual([other, newest]);
    expect(order.reordered).toBe(true);
    expect(order.repeated[0].kept).toBe(newest);
    expect(order.repeated[0].dropped).toEqual([oldest]);
  });

  it('does not treat snapshots with an empty commit as repeats', () => {
    const first = snap('', '2026-08-01T12:00:00Z', 1000);
    const second = snap('', '2026-08-02T12:00:00Z', 1100);

    const { snapshots, order } = orderSnapshots([first, second]);

    expect(snapshots).toEqual([first, second]);
    expect(order.repeated).toEqual([]);
  });

  it('counts a repeated commit once in trend alerts', () => {
    const raw = {
      snapshots: [
        snap('aaaaaaa', '2026-08-01T12:00:00Z', 1000),
        snap('bbbbbbb', '2026-08-02T12:00:00Z', 1200),
        snap('ccccccc', '2026-08-03T12:00:00Z', 1400),
        snap('ddddddd', '2026-08-04T12:00:00Z', 1600),
        snap('ddddddd', '2026-08-05T12:00:00Z', 1600),
      ],
    };

    const history = parseHistory(raw);
    const trends = findTrends(history.snapshots).filter(trend => trend.name === 'mint');

    // Without removing the repeated copy the last four measurements would be 1200, 1400, 1600, 1600
    // (not rising each time). With it they are 1000, 1200, 1400, 1600, so the creep alert fires once.
    expect(history.snapshots.map(s => s.commit_sha)).toEqual(['aaaaaaa', 'bbbbbbb', 'ccccccc', 'ddddddd']);
    expect(trends).toHaveLength(1);
    expect(trends[0].kind).toBe('creep');
  });

  it('treats commit ids that differ only in case or spacing as the same commit', () => {
    const first = snap('AAAAAAA', '2026-08-01T12:00:00Z');
    const second = snap(' aaaaaaa ', '2026-08-02T12:00:00Z');

    const { snapshots, order } = orderSnapshots([first, second]);

    expect(snapshots).toEqual([second]);
    expect(order.repeated).toHaveLength(1);
  });
});
