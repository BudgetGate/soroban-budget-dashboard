import type { Snapshot } from './api';
import type { RelativeBase, SeriesRow } from './metrics';
import { toRelativePoints } from './metrics';

// The network a snapshot was measured on, or null when it is unknown. Core treats a snapshot
// with an empty `generated_at` as written before it recorded real metadata (its `network` was
// hardcoded to "testnet"), so that network is unknown too. See core's SCHEMA.md, "Reading".
export function snapshotNetwork(snapshot: Snapshot): string | null {
  if (!snapshot.generated_at || !snapshot.network) return null;
  return snapshot.network;
}

// Core's rule: two snapshots are comparable unless both name their network and the names differ.
// An unknown network never blocks a comparison.
export function comparableNetworks(a: Snapshot, b: Snapshot): boolean {
  const left = snapshotNetwork(a);
  const right = snapshotNetwork(b);
  return left === null || right === null || left === right;
}

// Every network the history names, in the order it first appears.
export function historyNetworks(snapshots: Snapshot[]): string[] {
  const names: string[] = [];
  for (const snapshot of snapshots) {
    const network = snapshotNetwork(snapshot);
    if (network !== null && !names.includes(network)) names.push(network);
  }
  return names;
}

// The indexes where a new network starts: the snapshot names a network that differs from the
// last network named before it. A snapshot with an unknown network never starts one.
export function networkChanges(snapshots: Snapshot[]): { index: number; network: string }[] {
  const changes: { index: number; network: string }[] = [];
  let current: string | null = null;
  snapshots.forEach((snapshot, index) => {
    const network = snapshotNetwork(snapshot);
    if (network === null) return;
    if (current !== null && network !== current) changes.push({ index, network });
    current = network;
  });
  return changes;
}

// The network the latest snapshot moved to, when the snapshot before it names a different one.
export function latestNetworkChange(snapshots: Snapshot[]): string | null {
  if (snapshots.length < 2) return null;
  const [previous, latest] = snapshots.slice(-2);
  return comparableNetworks(previous, latest) ? null : snapshotNetwork(latest);
}

// The key a chart row uses to mark the start of a new network.
export const NETWORK_CHANGE_KEY = 'networkChange';

// Chart rows with a marker row before each network change. The marker has no values, so a line
// stops there instead of joining two networks; its label names the network that follows.
export function withNetworkBreaks<T extends SeriesRow>(rows: T[], snapshots: Snapshot[]): SeriesRow[] {
  const starts = new Map(networkChanges(snapshots).map(change => [change.index, change.network]));
  if (starts.size === 0) return rows;
  const result: SeriesRow[] = [];
  rows.forEach((row, index) => {
    const network = starts.get(index);
    if (network !== undefined) result.push({ commit: `network: ${network}`, [NETWORK_CHANGE_KEY]: network });
    result.push(row);
  });
  return result;
}

export function isNetworkBreak(row: SeriesRow): boolean {
  return typeof row[NETWORK_CHANGE_KEY] === 'string';
}

// toRelativePoints for rows that may hold network breaks: each network's stretch is measured from
// its own first known value, so no percentage crosses a network change. The bases describe the
// first stretch that has a known value for the series.
export function toRelativeByNetwork(points: SeriesRow[], keys: readonly string[]): { points: SeriesRow[]; bases: Record<string, RelativeBase> } {
  const stretches: SeriesRow[][] = [[]];
  for (const point of points) {
    if (isNetworkBreak(point)) stretches.push([point]);
    else stretches[stretches.length - 1].push(point);
  }
  const results = stretches.map(stretch => toRelativePoints(stretch, keys));
  const bases: Record<string, RelativeBase> = {};
  for (const key of keys) {
    const known = results.find(r => r.bases[key].status !== 'unreported');
    bases[key] = (known ?? results[0]).bases[key];
  }
  return { points: results.flatMap(r => r.points), bases };
}
