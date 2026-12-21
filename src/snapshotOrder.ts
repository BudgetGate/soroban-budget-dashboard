// One place decides the order of a history's snapshots and which copy of a repeated commit
// counts. Every consumer (charts, tables, alerts, cards) reads the same ordered list.
import type { Snapshot, SnapshotHistory } from './api';
import { parseTime } from './timeAxis';

export interface RepeatedCommit {
  // The full commit_sha shared by the copies.
  commit: string;
  // The copy that counts, and the earlier copies left out.
  kept: Snapshot;
  dropped: Snapshot[];
  // True when the copies do not hold the same measurements.
  different: boolean;
}

export interface SnapshotOrder {
  // True when every snapshot has a valid generated_at. When false, the file's order is kept.
  allTimes: boolean;
  // True when valid times were out of order in the file and the snapshots were sorted.
  reordered: boolean;
  // Commits that appear more than once, in the order of the copy that counts.
  repeated: RepeatedCommit[];
}

export interface OrderedHistory {
  snapshots: Snapshot[];
  order: SnapshotOrder;
}

function commitKey(snapshot: Snapshot): string {
  // An empty commit_sha (a fixture call with no repository commit) is not a repeated commit;
  // two measurements without a commit are two measurements.
  return snapshot.commit_sha.trim().toLowerCase();
}

function measurement(snapshot: Snapshot): string {
  const functions = snapshot.functions
    .map(fn => [
      fn.name, fn.fixture_id, fn.cpu_instructions, fn.memory_bytes ?? null,
      fn.read_bytes, fn.write_bytes, fn.read_entries ?? null, fn.write_entries ?? null,
      fn.pct_of_network_cap,
    ])
    .map(entry => JSON.stringify(entry))
    .sort();
  return JSON.stringify([snapshot.network, functions]);
}

function sameMeasurement(a: Snapshot, b: Snapshot): boolean {
  return measurement(a) === measurement(b);
}

// Orders snapshots oldest first when every generated_at is a valid time, and keeps the file's
// order when any snapshot has no valid time. Then keeps only the last copy of each repeated
// commit, so a run that added the same commit twice counts once.
export function orderSnapshots(snapshots: Snapshot[]): OrderedHistory {
  const times = snapshots.map(snapshot => parseTime(snapshot.generated_at));
  const allTimes = times.every(time => time !== null);
  let ordered = snapshots;
  let reordered = false;
  if (allTimes) {
    ordered = snapshots
      .map((snapshot, index) => ({ snapshot, index, time: times[index] as number }))
      .sort((a, b) => a.time - b.time || a.index - b.index)
      .map(entry => entry.snapshot);
    reordered = ordered.some((snapshot, index) => snapshot !== snapshots[index]);
  }

  // Keep the last copy of each commit in the ordered list.
  const lastIndex = new Map<string, number>();
  ordered.forEach((snapshot, index) => {
    const key = commitKey(snapshot);
    if (key) lastIndex.set(key, index);
  });
  const droppedByKey = new Map<string, Snapshot[]>();
  const keptIndexes: number[] = [];
  ordered.forEach((snapshot, index) => {
    const key = commitKey(snapshot);
    if (!key || lastIndex.get(key) === index) {
      keptIndexes.push(index);
      return;
    }
    const list = droppedByKey.get(key) ?? [];
    list.push(snapshot);
    droppedByKey.set(key, list);
  });

  const repeated: RepeatedCommit[] = [];
  ordered.forEach((snapshot, index) => {
    const key = commitKey(snapshot);
    if (!key || lastIndex.get(key) !== index) return;
    const dropped = droppedByKey.get(key);
    if (!dropped) return;
    repeated.push({
      commit: snapshot.commit_sha,
      kept: snapshot,
      dropped,
      different: dropped.some(copy => !sameMeasurement(copy, snapshot)),
    });
  });

  const kept = keptIndexes.map(index => ordered[index]);
  return {
    snapshots: kept,
    order: { allTimes, reordered, repeated },
  };
}

// The order facts for a history that parseHistory returned, or null for a history made elsewhere.
const orderInfo = new WeakMap<SnapshotHistory, SnapshotOrder>();

export function attachHistoryOrder(history: SnapshotHistory, order: SnapshotOrder): void {
  orderInfo.set(history, order);
}

export function historyOrderInfo(history: SnapshotHistory): SnapshotOrder | null {
  return orderInfo.get(history) ?? null;
}
