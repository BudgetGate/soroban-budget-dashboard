import { describe, expect, it } from 'vitest';
import type { Snapshot } from './api';
import { functionSummaries, networkCapRanking } from './metrics';
import { CAP_WARNING_PCT, capWarningLevel } from './trends';

function snapshot(pct: Record<string, number>): Snapshot {
  return {
    schema_version: '2.0',
    network: 'testnet',
    generated_at: '2026-08-01T12:00:00Z',
    commit_sha: 'abc1234',
    functions: Object.entries(pct).map(([name, value]) => ({
      name,
      fixture_id: name,
      cpu_instructions: 100,
      memory_bytes: null,
      read_bytes: 10,
      write_bytes: 5,
      read_entries: 1,
      write_entries: 1,
      pct_of_network_cap: value,
    })),
  };
}

describe('networkCapRanking', () => {
  it('puts the highest share first and lists the room left', () => {
    const { ranked, unrecorded } = networkCapRanking(functionSummaries([
      snapshot({ low: 20, high: 70, mid: 45 }),
    ]));
    expect(ranked.map(r => r.name)).toEqual(['high', 'mid', 'low']);
    expect(ranked[0]).toEqual({ name: 'high', pct: 70, room: 30 });
    expect(unrecorded).toEqual([]);
  });

  it('keeps functions without a recorded share apart and never shows them as 0%', () => {
    const { ranked, unrecorded } = networkCapRanking(functionSummaries([
      snapshot({ recorded: 30, old: 0 }),
    ]));
    expect(ranked).toEqual([{ name: 'recorded', pct: 30, room: 70 }]);
    expect(unrecorded).toEqual(['old']);
    expect(ranked.some(r => r.name === 'old')).toBe(false);
  });

  it('never gives negative room when a share is above 100%', () => {
    const { ranked } = networkCapRanking(functionSummaries([snapshot({ over: 120 })]));
    expect(ranked[0].room).toBe(0);
  });

  it('uses the same warning level as the trend alerts', () => {
    expect(capWarningLevel(CAP_WARNING_PCT - 0.01)).toBe('ok');
    expect(capWarningLevel(CAP_WARNING_PCT)).toBe('warning');
  });
});
