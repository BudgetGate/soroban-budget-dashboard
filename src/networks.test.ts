import { describe, it, expect } from 'vitest';
import type { Snapshot } from './api';
import {
  comparableNetworks,
  historyNetworks,
  isNetworkBreak,
  latestNetworkChange,
  NETWORK_CHANGE_KEY,
  networkChanges,
  snapshotNetwork,
  toRelativeByNetwork,
  withNetworkBreaks,
} from './networks';
import type { SeriesRow } from './metrics';

// A snapshot on `network`; `unknown` gives one written before core recorded its network.
function snap(commit: string, network: string | 'unknown'): Snapshot {
  return {
    schema_version: '2.0',
    network: network === 'unknown' ? 'testnet' : network,
    generated_at: network === 'unknown' ? '' : '2026-12-01T12:00:00Z',
    commit_sha: commit.padEnd(7, '0'),
    functions: [],
  };
}

describe('snapshotNetwork', () => {
  it('reads the network, and treats a snapshot without generated_at as unknown, as core does', () => {
    expect(snapshotNetwork(snap('a', 'mainnet'))).toBe('mainnet');
    expect(snapshotNetwork(snap('a', 'unknown'))).toBeNull();
    expect(snapshotNetwork({ ...snap('a', 'mainnet'), network: '' })).toBeNull();
  });
});

describe('comparableNetworks', () => {
  it.each([
    { a: 'testnet', b: 'testnet', want: true },
    { a: 'testnet', b: 'mainnet', want: false },
    { a: 'unknown', b: 'mainnet', want: true },
    { a: 'testnet', b: 'unknown', want: true },
    { a: 'unknown', b: 'unknown', want: true },
  ])('$a and $b → $want', ({ a, b, want }) => {
    expect(comparableNetworks(snap('a', a), snap('b', b))).toBe(want);
  });
});

describe('networkChanges and historyNetworks', () => {
  it('finds a switch in the middle and at the end, ignoring unknown networks', () => {
    const snapshots = [snap('a', 'testnet'), snap('b', 'unknown'), snap('c', 'mainnet'), snap('d', 'mainnet'), snap('e', 'testnet')];
    expect(networkChanges(snapshots)).toEqual([{ index: 2, network: 'mainnet' }, { index: 4, network: 'testnet' }]);
    expect(historyNetworks(snapshots)).toEqual(['testnet', 'mainnet']);
  });

  it('finds nothing in a history on one network', () => {
    const snapshots = [snap('a', 'unknown'), snap('b', 'testnet'), snap('c', 'testnet')];
    expect(networkChanges(snapshots)).toEqual([]);
    expect(historyNetworks(snapshots)).toEqual(['testnet']);
  });
});

describe('latestNetworkChange', () => {
  it.each([
    { networks: ['testnet', 'mainnet'], want: 'mainnet' },
    { networks: ['testnet', 'mainnet', 'mainnet'], want: null },
    { networks: ['unknown', 'mainnet'], want: null },
    { networks: ['mainnet'], want: null },
  ])('$networks → $want', ({ networks, want }) => {
    expect(latestNetworkChange(networks.map((n, i) => snap(`c${i}`, n)))).toBe(want);
  });
});

describe('withNetworkBreaks', () => {
  const snapshots = [snap('a', 'testnet'), snap('b', 'testnet'), snap('c', 'mainnet')];
  const rows: SeriesRow[] = [{ commit: 'a', cpu: 100 }, { commit: 'b', cpu: 110 }, { commit: 'c', cpu: 400 }];

  it('puts a marker without values before the first snapshot of a new network', () => {
    const result = withNetworkBreaks(rows, snapshots);
    expect(result.map(r => r.commit)).toEqual(['a', 'b', 'network: mainnet', 'c']);
    expect(result[2]).toEqual({ commit: 'network: mainnet', [NETWORK_CHANGE_KEY]: 'mainnet' });
    expect(result.filter(isNetworkBreak)).toHaveLength(1);
  });

  it('returns the rows unchanged on one network', () => {
    const one = [snap('a', 'testnet'), snap('b', 'testnet'), snap('c', 'testnet')];
    expect(withNetworkBreaks(rows, one)).toBe(rows);
  });
});

describe('toRelativeByNetwork', () => {
  it('measures each network from its own first value, so no percentage crosses the change', () => {
    const rows = withNetworkBreaks(
      [{ commit: 'a', cpu: 100 }, { commit: 'b', cpu: 150 }, { commit: 'c', cpu: 400 }, { commit: 'd', cpu: 200 }],
      [snap('a', 'testnet'), snap('b', 'testnet'), snap('c', 'mainnet'), snap('d', 'mainnet')],
    );
    const { points, bases } = toRelativeByNetwork(rows, ['cpu']);
    expect(points.map(p => p.cpu)).toEqual([0, 50, null, 0, -50]);
    expect(isNetworkBreak(points[2])).toBe(true);
    expect(bases.cpu).toEqual({ status: 'ok', commit: 'a', shifted: false });
  });
});
