import { describe, it, expect } from 'vitest';
import type { Snapshot, SnapshotFunction } from './api';
import {
  DEFAULT_THRESHOLDS, THRESHOLDS_KEY, isDefaultThresholds, loadThresholds, resetThresholds,
  saveThresholds, thresholdError, validateThresholds,
} from './thresholds';
import type { Thresholds } from './thresholds';
import { detectRegressions, largestRegression, withRegressionMarks } from './metrics';
import { capProjection, findTrends } from './trends';
import type { CapTrend, CreepTrend } from './trends';

function fn(name: string, overrides: Partial<SnapshotFunction> = {}): SnapshotFunction {
  return {
    name,
    fixture_id: `${name}_fixture`,
    cpu_instructions: 1000,
    memory_bytes: null,
    read_bytes: 0,
    write_bytes: 80,
    read_entries: 3,
    write_entries: 1,
    pct_of_network_cap: 0,
    ...overrides,
  };
}

function snapshots(values: Partial<SnapshotFunction>[], name = 'bump'): Snapshot[] {
  return values.map((overrides, i) => ({
    schema_version: '2.0',
    network: 'testnet',
    generated_at: `2026-10-${String(i + 1).padStart(2, '0')}T12:00:00Z`,
    commit_sha: `c${i}`.padEnd(7, '0'),
    functions: [fn(name, overrides)],
  }));
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  };
}

describe('threshold validation', () => {
  it('accepts valid values and refuses zero, negatives, non-numbers and out-of-range values', () => {
    expect(thresholdError('regressionLimitPct', 0.5)).toBeNull();
    expect(thresholdError('regressionLimitPct', 1000)).toBeNull();
    expect(thresholdError('regressionLimitPct', 0)).not.toBeNull();
    expect(thresholdError('regressionLimitPct', -5)).not.toBeNull();
    expect(thresholdError('regressionLimitPct', Number.NaN)).not.toBeNull();
    expect(thresholdError('regressionLimitPct', 1001)).not.toBeNull();
    expect(thresholdError('capWarningPct', 100)).toBeNull();
    expect(thresholdError('capWarningPct', 100.1)).not.toBeNull();
    expect(thresholdError('capWarningPct', 0)).not.toBeNull();
    expect(thresholdError('creepTotalPct', 0)).not.toBeNull();
    expect(thresholdError('creepTotalPct', 1001)).not.toBeNull();
  });

  it('reports a message per invalid field', () => {
    const errors = validateThresholds({ regressionLimitPct: 10, capWarningPct: 120, creepTotalPct: -1 });
    expect(errors.regressionLimitPct).toBeUndefined();
    expect(errors.capWarningPct).toBeTruthy();
    expect(errors.creepTotalPct).toBeTruthy();
    expect(validateThresholds(DEFAULT_THRESHOLDS)).toEqual({});
  });
});

describe('threshold storage', () => {
  it('reads defaults when nothing or no storage is available', () => {
    const storage = memoryStorage();
    expect(loadThresholds(storage)).toEqual(DEFAULT_THRESHOLDS);
    expect(loadThresholds(null)).toEqual(DEFAULT_THRESHOLDS);
    expect(loadThresholds(memoryStorage({ [THRESHOLDS_KEY]: 'not json' }))).toEqual(DEFAULT_THRESHOLDS);
  });

  it('keeps valid stored values and falls back per field for invalid ones', () => {
    const stored: Thresholds = { regressionLimitPct: 25, capWarningPct: 150, creepTotalPct: 5 };
    const storage = memoryStorage({ [THRESHOLDS_KEY]: JSON.stringify(stored) });
    expect(loadThresholds(storage)).toEqual({ regressionLimitPct: 25, capWarningPct: 80, creepTotalPct: 5 });
  });

  it('saves and loads custom values, and removes the entry for defaults', () => {
    const storage = memoryStorage();
    const custom: Thresholds = { regressionLimitPct: 20, capWarningPct: 70, creepTotalPct: 15 };
    saveThresholds(custom, storage);
    expect(loadThresholds(storage)).toEqual(custom);
    expect(isDefaultThresholds(custom)).toBe(false);
    saveThresholds(DEFAULT_THRESHOLDS, storage);
    expect(storage.data.has(THRESHOLDS_KEY)).toBe(false);
    expect(loadThresholds(storage)).toEqual(DEFAULT_THRESHOLDS);
    expect(isDefaultThresholds(DEFAULT_THRESHOLDS)).toBe(true);
  });

  it('restores the defaults and ignores a blocked storage', () => {
    const storage = memoryStorage();
    saveThresholds({ regressionLimitPct: 20, capWarningPct: 70, creepTotalPct: 15 }, storage);
    expect(resetThresholds(storage)).toEqual(DEFAULT_THRESHOLDS);
    expect(storage.data.has(THRESHOLDS_KEY)).toBe(false);

    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(loadThresholds(blocked)).toEqual(DEFAULT_THRESHOLDS);
    expect(() => saveThresholds({ regressionLimitPct: 20, capWarningPct: 70, creepTotalPct: 15 }, blocked)).not.toThrow();
  });
});

describe('custom regression limit', () => {
  const snaps = snapshots([{ cpu_instructions: 100 }, { cpu_instructions: 115 }]);

  it('uses the default 10% limit unless another is given', () => {
    expect(detectRegressions(snaps).hasRegression).toBe(true);
    expect(detectRegressions(snaps, 20).hasRegression).toBe(false);
    expect(detectRegressions(snaps, 15).hasRegression).toBe(false);
    expect(detectRegressions(snaps, 14).hasRegression).toBe(true);
  });

  it('finds the largest regression with the custom limit', () => {
    expect(largestRegression(snaps)?.metric).toBe('cpu_instructions');
    expect(largestRegression(snaps, 20)).toBeNull();
  });

  it('marks rises with the custom limit', () => {
    const rows = snaps.map((snapshot, i) => ({ commit: `c${i}`, cpu_instructions: snapshot.functions[0].cpu_instructions }));
    expect(withRegressionMarks(rows, ['cpu_instructions'], 20)[1]['cpu_instructions:rise']).toBeNull();
    expect(withRegressionMarks(rows, ['cpu_instructions'], 10)[1]['cpu_instructions:rise']).toBeCloseTo(15, 5);
  });
});

describe('custom trend limits', () => {
  it('uses the custom cap level for alerts and the projection', () => {
    const caps = snapshots([22, 27, 31, 36, 41].map(pct_of_network_cap => ({ pct_of_network_cap })));
    const found = findTrends(caps, { capWarningPct: 50, creepTotalPct: 10 }).find((t): t is CapTrend => t.kind === 'cap');
    expect(found?.limitPct).toBe(50);
    expect(found?.commitsToWarning).toBe(2);
    expect(capProjection(found as CapTrend).commitsToLimit).toBeCloseTo(9 / 4.7, 5);
  });

  it('uses the custom creep limit', () => {
    const cpus = snapshots([1000, 1025, 1050, 1075].map(cpu_instructions => ({ cpu_instructions })));
    expect(findTrends(cpus).filter(t => t.kind === 'creep')).toEqual([]);
    const creep = findTrends(cpus, { capWarningPct: 80, creepTotalPct: 5 }).find((t): t is CreepTrend => t.kind === 'creep');
    expect(creep?.limitPct).toBe(5);
    expect(creep?.totalPct).toBeCloseTo(7.5, 5);
  });
});
