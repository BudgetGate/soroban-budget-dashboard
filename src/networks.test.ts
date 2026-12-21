import { describe, expect, it } from 'vitest';
import type { Snapshot } from './api';
import { detectRegressions } from './metrics';
import { knownNetwork, networkView } from './networks';

function at(commit: string, network: string, generatedAt: string, cpu: number): Snapshot {
  return {
    schema_version: '2.0',
    network,
    generated_at: generatedAt,
    commit_sha: commit,
    functions: [{ name: 'mint', fixture_id: 'mint_fixture', cpu_instructions: cpu, memory_bytes: null, read_bytes: 40, write_bytes: 20, pct_of_network_cap: 0, read_entries: 3, write_entries: 1 }],
  };
}

const commits = (view: { snapshots: Snapshot[] }) => view.snapshots.map(s => s.commit_sha);

describe('knownNetwork', () => {
  it.each([
    ['a recorded network', at('a', 'mainnet', '2026-12-01T00:00:00Z', 1), 'mainnet'],
    ['no network', at('a', '', '2026-12-01T00:00:00Z', 1), null],
    ['a snapshot from before core recorded its network (hardcoded "testnet", no time)', at('a', 'testnet', '', 1), null],
    ['the raw local passphrase, as older core versions wrote it', at('a', 'Standalone Network ; February 2017', '2026-12-01T00:00:00Z', 1), 'local'],
  ])('%s', (_name, snapshot, want) => {
    expect(knownNetwork(snapshot)).toBe(want);
  });
});

describe('networkView', () => {
  it('keeps every snapshot of a single-network history', () => {
    const history = [at('a', 'testnet', '2026-12-01T00:00:00Z', 100), at('b', 'testnet', '2026-12-02T00:00:00Z', 110)];
    expect(networkView(history, null)).toMatchObject({ snapshots: history, active: 'testnet', omitted: 0 });
  });

  it('separates a switch in the middle', () => {
    const history = [
      at('t1', 'testnet', '2026-12-01T00:00:00Z', 100),
      at('t2', 'testnet', '2026-12-02T00:00:00Z', 101),
      at('m1', 'mainnet', '2026-12-03T00:00:00Z', 500),
      at('m2', 'mainnet', '2026-12-04T00:00:00Z', 502),
    ];
    const latest = networkView(history, null);
    expect(commits(latest)).toEqual(['m1', 'm2']);
    expect(latest).toMatchObject({ active: 'mainnet', omitted: 2 });
    expect(latest.groups.map(g => g.network)).toEqual(['testnet', 'mainnet']);
    expect(detectRegressions(latest.snapshots, 10).hasRegression).toBe(false);
    expect(commits(networkView(history, 'testnet'))).toEqual(['t1', 't2']);
  });

  it('shows the new network alone after a switch at the end, so the jump is never a regression', () => {
    const history = [at('t1', 'testnet', '2026-12-01T00:00:00Z', 100), at('t2', 'testnet', '2026-12-02T00:00:00Z', 100), at('m1', 'mainnet', '2026-12-03T00:00:00Z', 900)];
    // Unfiltered, 100 -> 900 across the switch would be reported.
    expect(detectRegressions(history, 10).hasRegression).toBe(true);
    const view = networkView(history, null);
    expect(commits(view)).toEqual(['m1']);
    expect(detectRegressions(view.snapshots, 10).hasRegression).toBe(false);
  });

  it('falls back to the latest network when the selected one is not in the history', () => {
    const history = [at('t1', 'testnet', '2026-12-01T00:00:00Z', 1), at('m1', 'mainnet', '2026-12-02T00:00:00Z', 1)];
    expect(networkView(history, 'futurenet').active).toBe('mainnet');
  });

  it('does not split the history on snapshots from before core recorded the network, as core compares them', () => {
    const history = [at('old', 'testnet', '', 100), at('m1', 'mainnet', '2026-12-02T00:00:00Z', 100), at('m2', 'mainnet', '2026-12-03T00:00:00Z', 100)];
    const view = networkView(history, null);
    expect(view.groups.map(g => g.network)).toEqual(['mainnet']);
    expect(commits(view)).toEqual(['old', 'm1', 'm2']);
  });

  it('counts the local passphrase and "local" as one network', () => {
    const history = [at('a', 'Standalone Network ; February 2017', '2026-12-01T00:00:00Z', 1), at('b', 'local', '2026-12-02T00:00:00Z', 1)];
    const view = networkView(history, null);
    expect(view.groups.map(g => g.network)).toEqual(['local']);
    expect(commits(view)).toEqual(['a', 'b']);
  });

  it('hides snapshots of unknown network once two networks are known, since they cannot be placed', () => {
    const history = [at('t1', 'testnet', '2026-12-01T00:00:00Z', 1), at('u', '', '2026-12-02T00:00:00Z', 1), at('m1', 'mainnet', '2026-12-03T00:00:00Z', 1)];
    expect(networkView(history, null)).toMatchObject({ active: 'mainnet', omitted: 2 });
  });
});
