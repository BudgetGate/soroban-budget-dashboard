import type { Snapshot } from './api';
import { summarizeNetworks, type NetworkSummary } from './metrics';

// The local network's passphrase, which core recorded before it wrote "local" instead.
const LOCAL_PASSPHRASE = 'Standalone Network ; February 2017';

// The network a snapshot was measured on, by core's rule (snapshotNetwork in core's main.go), or
// null when it is unknown. Snapshots written before core recorded real metadata have an empty
// `generated_at` and a hardcoded "testnet" (core's SCHEMA.md), so their network is unknown too.
export function knownNetwork(snapshot: Snapshot): string | null {
  if (!snapshot.generated_at || !snapshot.network) return null;
  return snapshot.network === LOCAL_PASSPHRASE ? 'local' : snapshot.network;
}

export interface NetworkView {
  // The snapshots that are shown and compared.
  snapshots: Snapshot[];
  // Every known network, in the order it first appears; two or more means the history is split.
  groups: NetworkSummary[];
  // The network shown, or null when the history names none.
  active: string | null;
  // How many snapshots are left out: those of other networks and, when there are two or more
  // networks, those whose network is unknown, since they cannot be placed.
  omitted: number;
}

// The snapshots of one network, so values from different networks are never drawn or compared
// together. With one known network or none, every snapshot is kept, as core compares a snapshot of
// unknown network with any other. Otherwise the selected network is shown, or the latest one.
export function networkView(snapshots: Snapshot[], selected: string | null): NetworkView {
  const named = snapshots.flatMap(snapshot => {
    const network = knownNetwork(snapshot);
    return network === null ? [] : [{ ...snapshot, network }];
  });
  const groups = summarizeNetworks(named);
  const latest = named.length > 0 ? named[named.length - 1].network : null;
  const active = selected !== null && groups.some(g => g.network === selected) ? selected : latest;
  if (groups.length <= 1) return { snapshots, groups, active, omitted: 0 };
  const shown = snapshots.filter(snapshot => knownNetwork(snapshot) === active);
  return { snapshots: shown, groups, active, omitted: snapshots.length - shown.length };
}
