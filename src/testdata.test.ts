import { describe, it, expect } from 'vitest';
import { parseHistory } from './api';
import { detectRegressions, functionHistory, functionSummaries, largestRegression, metricValue } from './metrics';
import { findTrends } from './trends';
import snapshotTestnet from './testdata/snapshot_testnet.json';
import counterV1 from './testdata/counter_snapshot_v1.json';
import counterV2 from './testdata/counter_snapshot_v2.json';
import actionHistoryJson from './testdata/action-test-history-2026-12-16.json';
import placeholder from './testdata/core-snapshot-testnet-placeholder-2026-10-26.json';
import baselineV1 from './testdata/examples/core-baseline-1.0-2026-10-26.json';
import newV1 from './testdata/examples/core-new-1.0-2026-10-26.json';

// These are real files from the BudgetGate repositories (see src/testdata/README.md for origin
// and date). Expected numbers are worked out by hand from the files, not by calling the code
// under test to produce them.
describe('core testdata snapshots', () => {
  it('loads core testnet snapshot_testnet.json as a one-entry history', () => {
    const history = parseHistory(snapshotTestnet);

    expect(history.snapshots).toHaveLength(1);
    expect(history.snapshots[0].schema_version).toBe('2.0');
    expect(history.snapshots[0].network).toBe('testnet');
    expect(history.snapshots[0].functions.map(f => f.name)).toEqual(['balance_check', 'transfer_to_contract']);
    expect(history.snapshots[0].functions[1].cpu_instructions).toBe(218663);
  });

  it('loads core counter snapshots as a history ordered by generated_at', () => {
    const history = parseHistory([counterV2, counterV1]);

    expect(history.snapshots.map(s => s.generated_at)).toEqual([
      '2026-10-27T14:07:42Z',
      '2026-10-27T14:07:44Z',
    ]);
    expect(history.snapshots.map(s => s.functions[0].cpu_instructions)).toEqual([291573, 449005]);
  });

  it('checks the counter table values and the regression alert against hand-worked numbers', () => {
    const history = parseHistory([counterV2, counterV1]);
    const [v1, v2] = history.snapshots;

    // Table values: v1 -> v2.
    expect(v1.functions[0].cpu_instructions).toBe(291573);
    expect(v2.functions[0].cpu_instructions).toBe(449005);
    expect(v1.functions[0].write_bytes).toBe(80);
    expect(v2.functions[0].write_bytes).toBe(380);
    expect(v1.functions[0].read_entries).toBe(3);
    expect(v2.functions[0].read_entries).toBe(6);
    expect(v1.functions[0].write_entries).toBe(1);
    expect(v2.functions[0].write_entries).toBe(4);
    expect(v1.functions[0].pct_of_network_cap).toBe(0.75);
    expect(v2.functions[0].pct_of_network_cap).toBe(2);

    const rows = functionHistory(history.snapshots, 'bump');
    expect(rows).toHaveLength(2);
    expect(rows[0].values).toEqual({
      cpu_instructions: 291573, read_bytes: 0, write_bytes: 80, read_entries: 3, write_entries: 1,
    });
    expect(rows[1].values).toEqual({
      cpu_instructions: 449005, read_bytes: 0, write_bytes: 380, read_entries: 6, write_entries: 4,
    });
    expect(rows[1].change.cpu_instructions).toBe(157432);
    expect(rows[1].changePct.cpu_instructions).toBeCloseTo(53.994, 3);
    expect(rows[1].changePct.write_bytes).toBeCloseTo(375, 6);
    expect(rows[1].changePct.read_entries).toBeCloseTo(100, 6);
    expect(rows[1].changePct.write_entries).toBeCloseTo(300, 6);
    // A rise from 0 has no percentage.
    expect(rows[1].changePct.read_bytes).toBeNull();

    // Alerts: CPU +54%, write bytes +375%, read entries +100% and write entries +300% are all
    // above the 10% limit; read bytes stayed 0. The largest rise is write bytes.
    expect(detectRegressions(history.snapshots)).toEqual({
      hasRegression: true,
      affectedFunctions: 1,
      affectedMetrics: ['cpu_instructions', 'write_bytes', 'read_entries', 'write_entries'],
      comparable: true,
    });
    expect(largestRegression(history.snapshots)).toEqual({
      name: 'bump', metric: 'write_bytes', before: 80, after: 380, pct: 375,
    });
    // Two measurements are too few for a creep alert (4 are needed) or a cap projection (5).
    expect(findTrends(history.snapshots)).toEqual([]);
  });
});

describe('real action test history', () => {
  const history = parseHistory(actionHistoryJson);

  it('loads all 21 schema 2.0 snapshots in time order', () => {
    expect(history.snapshots).toHaveLength(21);
    expect(history.snapshots.every(s => s.schema_version === '2.0')).toBe(true);
    expect(history.snapshots.every(s => s.network === 'testnet')).toBe(true);
    expect(history.snapshots[0].generated_at).toBe('2026-10-28T13:18:00Z');
    expect(history.snapshots[0].commit_sha).toBe('cedf1c2011ae5bf7b17f8b1a18c709aeeaf1f116');
    expect(history.snapshots[20].generated_at).toBe('2026-12-16T17:34:30Z');
    expect(history.snapshots[20].commit_sha).toBe('7de6fca98dba5d16f33f5193b203fcfcfe919348');
    expect(new Set(history.snapshots.map(s => s.commit_sha)).size).toBe(21);
  });

  it('shows the latest table values worked out by hand', () => {
    const summaries = functionSummaries(history.snapshots);
    expect(summaries.map(s => s.name)).toEqual(['bump', 'deposit', 'deposit_alice', 'relay', 'greet', 'total']);
    expect(summaries.every(s => s.inLatestSnapshot)).toBe(true);

    const latest = (name: string) => summaries.find(s => s.name === name)!.latest;
    expect(latest('bump').values).toEqual({
      cpu_instructions: 291573, read_bytes: 0, write_bytes: 80, read_entries: 3, write_entries: 1,
    });
    expect(latest('bump').pctOfNetworkCap).toBe(0.75);
    expect(latest('bump').memory).toBeNull();

    expect(latest('deposit').values).toEqual({
      cpu_instructions: 411511, read_bytes: 0, write_bytes: 148, read_entries: 3, write_entries: 1,
    });
    expect(latest('deposit_alice').values).toEqual({
      cpu_instructions: 1258736, read_bytes: 144, write_bytes: 224, read_entries: 5, write_entries: 2,
    });
    expect(latest('deposit_alice').pctOfNetworkCap).toBe(1.25);
    expect(latest('relay').values).toEqual({
      cpu_instructions: 559224, read_bytes: 0, write_bytes: 80, read_entries: 5, write_entries: 1,
    });
    expect(latest('greet').values).toEqual({
      cpu_instructions: 269062, read_bytes: 0, write_bytes: 0, read_entries: 2, write_entries: 0,
    });
    expect(latest('total').values).toEqual({
      cpu_instructions: 272614, read_bytes: 0, write_bytes: 0, read_entries: 2, write_entries: 0,
    });
    // The last two snapshots have the same numbers, so every change is 0.
    expect(latest('bump').change.cpu_instructions).toBe(0);
    expect(latest('bump').changePct.cpu_instructions).toBe(0);
  });

  it('handles functions that appear later in the history', () => {
    const rows = functionHistory(history.snapshots, 'deposit');
    expect(rows).toHaveLength(21);
    expect(rows[7].present).toBe(false);
    expect(rows[8].present).toBe(true);
    expect(rows[8].values.cpu_instructions).toBe(411511);
    expect(rows[8].changePct.cpu_instructions).toBeNull();
    expect(rows[9].changePct.cpu_instructions).toBe(0);
  });

  it('has no alerts: the last two snapshots are identical and every series is flat', () => {
    expect(detectRegressions(history.snapshots)).toEqual({
      hasRegression: false, affectedFunctions: 0, affectedMetrics: [], comparable: true,
    });
    expect(largestRegression(history.snapshots)).toBeNull();
    expect(findTrends(history.snapshots)).toEqual([]);
  });
});

describe('schema 1.0 example snapshots', () => {
  it('reads schema 1.0 and keeps missing entry counts unknown, never 0', () => {
    const history = parseHistory({ snapshots: [baselineV1, newV1] });

    expect(history.snapshots.map(s => s.schema_version)).toEqual(['1.0', '1.0']);
    expect(history.snapshots.map(s => s.commit_sha)).toEqual(['abc1234', 'def5678']);
    expect(history.snapshots.map(s => s.generated_at)).toEqual([
      '2026-08-06T12:00:00Z', '2026-08-06T13:00:00Z',
    ]);

    const summaries = functionSummaries(history.snapshots);
    expect(summaries.map(s => s.name)).toEqual(['mint', 'balance_check']);
    const mint = summaries.find(s => s.name === 'mint')!;
    expect(mint.inLatestSnapshot).toBe(true);
    expect(mint.latest.values).toEqual({
      cpu_instructions: 1100, read_bytes: 210, write_bytes: 100, read_entries: null, write_entries: null,
    });
    expect(mint.latest.memory).toBe(500);
    expect(mint.latest.pctOfNetworkCap).toBe(0.055);

    const balance = summaries.find(s => s.name === 'balance_check')!;
    expect(balance.inLatestSnapshot).toBe(false);
    expect(balance.latest.values).toEqual({
      cpu_instructions: 1000, read_bytes: 200, write_bytes: 100, read_entries: null, write_entries: null,
    });
    expect(balance.latest.memory).toBe(500);
    expect(balance.latest.pctOfNetworkCap).toBe(0.05);

    expect(metricValue(history.snapshots[1], 'mint', 'read_entries')).toBeNull();
    expect(metricValue(history.snapshots[1], 'mint', 'write_entries')).toBeNull();

    const balanceRows = functionHistory(history.snapshots, 'balance_check');
    expect(balanceRows[0].present).toBe(true);
    expect(balanceRows[0].values.read_entries).toBeNull();
    expect(balanceRows[1].present).toBe(false);

    // No function is in both snapshots, so there is nothing to alert on.
    expect(detectRegressions(history.snapshots)).toEqual({
      hasRegression: false, affectedFunctions: 0, affectedMetrics: [], comparable: true,
    });
    expect(largestRegression(history.snapshots)).toBeNull();
    expect(findTrends(history.snapshots)).toEqual([]);
  });
});

describe('old placeholder snapshot', () => {
  it('loads the placeholder metadata and treats its 0 cap as not recorded', () => {
    const history = parseHistory(placeholder);
    expect(history.snapshots).toHaveLength(1);
    const snapshot = history.snapshots[0];

    expect(snapshot.schema_version).toBe('2.0');
    expect(snapshot.network).toBe('testnet');
    expect(snapshot.generated_at).toBe('');
    expect(snapshot.commit_sha).toBe('dynamic');
    expect(snapshot.functions.map(f => f.name)).toEqual(['balance_check', 'transfer_to_contract']);
    expect(snapshot.functions[0].cpu_instructions).toBe(91406);
    expect(snapshot.functions[0].read_bytes).toBe(144);
    expect(snapshot.functions[0].read_entries).toBe(2);
    expect(snapshot.functions[1].cpu_instructions).toBe(218663);
    expect(snapshot.functions[1].write_bytes).toBe(368);
    expect(snapshot.functions[1].read_entries).toBe(3);
    expect(snapshot.functions[1].write_entries).toBe(2);
    expect(snapshot.functions.every(f => f.pct_of_network_cap === 0)).toBe(true);
    expect(snapshot.functions.every(f => f.memory_bytes === null)).toBe(true);

    const summaries = functionSummaries(history.snapshots);
    expect(summaries.map(s => s.name)).toEqual(['balance_check', 'transfer_to_contract']);
    for (const summary of summaries) {
      expect(summary.latest.values.cpu_instructions).toBeGreaterThan(0);
      // 0 in an old snapshot means "not recorded", not 0%.
      expect(summary.latest.pctOfNetworkCap).toBeNull();
      // null memory stays unknown, never 0 bytes.
      expect(summary.latest.memory).toBeNull();
    }
    expect(summaries[0].latest.values.cpu_instructions).toBe(91406);
    expect(summaries[1].latest.values.cpu_instructions).toBe(218663);

    // One snapshot cannot alert.
    expect(detectRegressions(history.snapshots)).toEqual({
      hasRegression: false, affectedFunctions: 0, affectedMetrics: [], comparable: false,
    });
    expect(largestRegression(history.snapshots)).toBeNull();
    expect(findTrends(history.snapshots)).toEqual([]);
  });
});
