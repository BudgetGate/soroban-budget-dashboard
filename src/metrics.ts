import type { Snapshot, SnapshotFunction } from './api';

export type MetricKey = 'cpu_instructions' | 'read_bytes' | 'write_bytes' | 'read_entries' | 'write_entries';

export const METRIC_KEYS: MetricKey[] = ['cpu_instructions', 'read_bytes', 'write_bytes', 'read_entries', 'write_entries'];

export const METRIC_LABELS: Record<MetricKey, string> = {
  cpu_instructions: 'CPU instructions',
  read_bytes: 'Read bytes',
  write_bytes: 'Write bytes',
  read_entries: 'All entries',
  write_entries: 'Read-write entries',
};

export type ChartPoint = { commit: string } & Record<MetricKey, number | null>;

// Sensible ordering for case-sensitive function names: alphabetical and numeric-aware
// (fn2 before fn10), ignoring case first and using the exact spelling to break ties,
// so names that differ only by case stay distinct and in a stable order.
export function compareFunctionNames(a: string, b: string): number {
  const folded = a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  if (folded !== 0) return folded;
  return a < b ? -1 : a > b ? 1 : 0;
}

function valueOf(fn: SnapshotFunction, key: MetricKey): number | null {
  const value = fn[key];
  return typeof value === 'number' ? value : null;
}

// The snapshot's entry for a function, if it has exactly one. Core before v0.2.3 did not reject
// a fixture that repeated a name, so older snapshots can hold two entries for one name; neither
// is that function's measurement, so the function counts as unmeasured there.
export function uniqueFunction(snapshot: Snapshot, name: string): SnapshotFunction | undefined {
  const matches = snapshot.functions.filter(f => f.name === name);
  return matches.length === 1 ? matches[0] : undefined;
}

function isRepeated(snapshot: Snapshot, name: string): boolean {
  return snapshot.functions.filter(f => f.name === name).length > 1;
}

// A metric's value for one snapshot: the selected function's value, or the sum
// over all functions when selectedFunction is 'all'. null means unknown: the
// function is missing from the snapshot or repeated in it, or a value was not
// reported. A sum is never taken over a partial set of values; repeated entries
// are each a real measurement, so the sum includes them. `exclude` names functions the reader
// left out of the sum; if none of the snapshot's functions is left, the value is unknown, not 0.
export function metricValue(snapshot: Snapshot, selectedFunction: string, key: MetricKey, exclude?: ReadonlySet<string>): number | null {
  if (selectedFunction !== 'all') {
    const fn = uniqueFunction(snapshot, selectedFunction);
    return fn ? valueOf(fn, key) : null;
  }
  const included = exclude && exclude.size > 0 ? snapshot.functions.filter(fn => !exclude.has(fn.name)) : snapshot.functions;
  if (included.length === 0) return null;
  let total = 0;
  for (const fn of included) {
    const value = valueOf(fn, key);
    if (value === null) return null;
    total += value;
  }
  return total;
}

// Memory (core's memory_bytes) is kept apart from METRIC_KEYS: core does not compare it, so the
// regression card, trend alerts and top movers leave it out. Only a positive number is a
// measurement. Core writes null when the RPC does not report memory (every current RPC), and
// core before 2026-10-26 (BudgetGate/soroban-budget-core 94fae9b) wrote 0 when the RPC sent no
// cost.memBytes, so a 0 is unknown, never a real use of 0 bytes.
export function usableMemory(fn: SnapshotFunction): number | null {
  const value = fn.memory_bytes;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

// Memory for one snapshot, as metricValue gives a metric: one function, or the sum over all
// functions ('all'), null when any part is unknown.
export function memoryValue(snapshot: Snapshot, selectedFunction: string): number | null {
  if (selectedFunction !== 'all') {
    const fn = uniqueFunction(snapshot, selectedFunction);
    return fn ? usableMemory(fn) : null;
  }
  if (snapshot.functions.length === 0) return null;
  let total = 0;
  for (const fn of snapshot.functions) {
    const value = usableMemory(fn);
    if (value === null) return null;
    total += value;
  }
  return total;
}

// Whether any function in any snapshot has a usable memory value; without one the page shows no
// memory chart or column.
export function hasUsableMemory(snapshots: Snapshot[]): boolean {
  return snapshots.some(s => s.functions.some(fn => usableMemory(fn) !== null));
}

export const MEMORY_KEY = 'memory_bytes';

// One row per snapshot with memory for the selection ('all' or one function) under MEMORY_KEY,
// or, for compared functions, under each function's key.
export function memoryRows(snapshots: Snapshot[], selection: string | string[]): SeriesRow[] {
  return snapshots.map(snapshot => {
    const row: SeriesRow = { commit: snapshot.commit_sha.substring(0, 7) };
    if (typeof selection === 'string') row[MEMORY_KEY] = memoryValue(snapshot, selection);
    else for (const name of selection) row[functionKey(name)] = memoryValue(snapshot, name);
    return row;
  });
}

export function toChartPoints(snapshots: Snapshot[], selectedFunction: string, exclude?: ReadonlySet<string>): ChartPoint[] {
  return snapshots.map(snapshot => {
    const point: ChartPoint = {
      commit: snapshot.commit_sha.substring(0, 7),
      cpu_instructions: null,
      read_bytes: null,
      write_bytes: null,
      read_entries: null,
      write_entries: null,
    };
    for (const key of METRIC_KEYS) {
      point[key] = metricValue(snapshot, selectedFunction, key, exclude);
    }
    return point;
  });
}

// One function's measurement in one snapshot, for the drill-down tables.
export interface FunctionRow {
  commit: string;
  generatedAt: string;
  // false when the snapshot does not contain the function exactly once; values are then all null.
  present: boolean;
  // true when the snapshot contains more than one entry with the function's name.
  repeated: boolean;
  values: Record<MetricKey, number | null>;
  // Percent change of each metric since the function's previous measurement; null when there
  // is none, either value is unknown, or the previous value was 0.
  changePct: Record<MetricKey, number | null>;
  // The same change as a number (value minus base); null when either is unknown. Unlike the
  // percentage it exists for a rise from zero.
  change: Record<MetricKey, number | null>;
  // The value the change is measured against; null when there is none.
  base: Record<MetricKey, number | null>;
  // core's pct_of_network_cap; null when the snapshot predates core reading network caps (0).
  pctOfNetworkCap: number | null;
  // Memory in bytes when usable (see usableMemory), and its change like the metrics'.
  memory: number | null;
  memoryChangePct: number | null;
}

function emptyMetrics(): Record<MetricKey, number | null> {
  return { cpu_instructions: null, read_bytes: null, write_bytes: null, read_entries: null, write_entries: null };
}

// What a change is measured against: the previous snapshot that contained the function, its
// first one, or the measurement at a chosen commit (first seven characters).
export type ChangeBase = { kind: 'previous' } | { kind: 'first' } | { kind: 'commit'; commit: string };

export const PREVIOUS_BASE: ChangeBase = { kind: 'previous' };

// The function's row for every snapshot, oldest first. By default changes are taken against the
// last snapshot that contained the function, so a gap in the history does not hide a jump.
export function functionHistory(snapshots: Snapshot[], name: string, base: ChangeBase = PREVIOUS_BASE): FunctionRow[] {
  const rows: FunctionRow[] = snapshots.map(snapshot => {
    const fn = uniqueFunction(snapshot, name);
    const row: FunctionRow = {
      commit: snapshot.commit_sha.substring(0, 7),
      generatedAt: snapshot.generated_at,
      present: fn !== undefined,
      repeated: isRepeated(snapshot, name),
      values: emptyMetrics(),
      changePct: emptyMetrics(),
      change: emptyMetrics(),
      base: emptyMetrics(),
      pctOfNetworkCap: null,
      memory: null,
      memoryChangePct: null,
    };
    if (!fn) return row;
    for (const key of METRIC_KEYS) row.values[key] = valueOf(fn, key);
    row.pctOfNetworkCap = fn.pct_of_network_cap > 0 ? fn.pct_of_network_cap : null;
    row.memory = usableMemory(fn);
    return row;
  });

  const measured = rows.filter(row => row.present);
  const fixed = base.kind === 'first' ? measured[0] : base.kind === 'commit' ? measured.find(row => row.commit === base.commit) : undefined;
  let previous: FunctionRow | undefined;
  for (const row of rows) {
    if (!row.present) continue;
    // The base row itself has nothing to be compared with.
    const against = base.kind === 'previous' ? previous : fixed === row ? undefined : fixed;
    if (against) {
      for (const key of METRIC_KEYS) {
        const value = row.values[key];
        const before = against.values[key];
        row.base[key] = before;
        row.change[key] = value !== null && before !== null ? value - before : null;
        row.changePct[key] = value !== null && before !== null && before !== 0 ? ((value - before) / before) * 100 : null;
      }
      row.memoryChangePct = row.memory !== null && against.memory !== null ? ((row.memory - against.memory) / against.memory) * 100 : null;
    }
    previous = row;
  }
  return rows;
}

// Percentage growth between two snapshots above which the regression card alerts (matches core's --max-delta-pct default).
const REGRESSION_MAX_DELTA_PCT = 10;

// The limit as a percentage, for text.
export const REGRESSION_LIMIT_PCT = REGRESSION_MAX_DELTA_PCT;

// The key under which withRegressionMarks stores a series' rise in a row.
export function riseKey(series: string): string {
  return `${series}:rise`;
}

// Adds to each row, for every series in keys, the percent rise since the series' previous known
// value, under riseKey(series), where the value is more than the regression limit above it. Every
// other row gets null there. An unknown value is neither compared nor used as the previous value,
// and a rise from 0 has no percentage, so it is not marked (detectRegressions still counts it). Call it on absolute values: after
// toRelativePoints the rows hold changes since the base, not since the previous point.
export function withRegressionMarks(rows: SeriesRow[], keys: readonly string[]): SeriesRow[] {
  const marked = rows.map(row => ({ ...row }));
  for (const key of keys) {
    let before: number | null = null;
    for (const row of marked) {
      const value = row[key];
      const rise = typeof value === 'number' && before !== null && before > 0 && ((value - before) / before) * 100 > REGRESSION_MAX_DELTA_PCT
        ? ((value - before) / before) * 100
        : null;
      row[riseKey(key)] = rise;
      if (typeof value === 'number') before = value;
    }
  }
  return marked;
}

export interface RegressionSummary {
  hasRegression: boolean;
  affectedFunctions: number;
  affectedMetrics: MetricKey[];
  // Whether at least two snapshots exist to compare.
  comparable: boolean;
}

function isMetricRegression(before: number | null, now: number | null): boolean {
  if (before === null || now === null) return false;
  if (before > 0) {
    return ((now - before) / before) * 100 > REGRESSION_MAX_DELTA_PCT;
  }
  return before === 0 && now > 0;
}

// Checks all five metrics between the last two snapshots using core's default rule:
// a rise above 10%, or any rise from 0. Missing, repeated, or null values are unknown
// and never count as a pass or a regression.
export function detectRegressions(snapshots: Snapshot[]): RegressionSummary {
  if (snapshots.length < 2) {
    return { hasRegression: false, affectedFunctions: 0, affectedMetrics: [], comparable: false };
  }
  const [previous, latest] = snapshots.slice(-2);
  let affectedFunctions = 0;
  const affectedMetricSet = new Set<MetricKey>();

  for (const { name } of latest.functions) {
    const nowFn = uniqueFunction(latest, name);
    const beforeFn = uniqueFunction(previous, name);
    if (!nowFn || !beforeFn) continue;

    let fnRegressed = false;
    for (const key of METRIC_KEYS) {
      if (isMetricRegression(valueOf(beforeFn, key), valueOf(nowFn, key))) {
        fnRegressed = true;
        affectedMetricSet.add(key);
      }
    }
    if (fnRegressed) affectedFunctions += 1;
  }

  return {
    hasRegression: affectedFunctions > 0,
    affectedFunctions,
    affectedMetrics: METRIC_KEYS.filter(key => affectedMetricSet.has(key)),
    comparable: true,
  };
}

export interface NetworkSummary {
  network: string;
  count: number;
  lastGeneratedAt: string;
}

export function snapshotNetwork(snapshot: Snapshot): string {
  return snapshot.network || 'unknown';
}

// Summarizes distinct networks in a history, preserving order of first appearance,
// with each network's snapshot count and the timestamp of its latest snapshot.
export function summarizeNetworks(snapshots: Snapshot[]): NetworkSummary[] {
  const byNetwork = new Map<string, NetworkSummary>();
  for (const snapshot of snapshots) {
    const network = snapshotNetwork(snapshot);
    const existing = byNetwork.get(network);
    if (existing) {
      existing.count += 1;
      existing.lastGeneratedAt = snapshot.generated_at;
    } else {
      byNetwork.set(network, {
        network,
        count: 1,
        lastGeneratedAt: snapshot.generated_at,
      });
    }
  }
  return Array.from(byNetwork.values());
}

// The measure with the largest rise between the last two snapshots among those detectRegressions
// counts, for the regression card: largest relative rise first, a rise from zero before any
// percentage. Null when nothing rose past the limit.
export interface LargestRegression {
  name: string;
  metric: MetricKey;
  before: number;
  after: number;
  // null when the measure was 0 before.
  pct: number | null;
}

export function largestRegression(snapshots: Snapshot[]): LargestRegression | null {
  if (snapshots.length < 2) return null;
  const [previous, latest] = snapshots.slice(-2);
  let worst: LargestRegression | null = null;
  for (const { name } of latest.functions) {
    const nowFn = uniqueFunction(latest, name);
    const beforeFn = uniqueFunction(previous, name);
    if (!nowFn || !beforeFn) continue;
    for (const metric of METRIC_KEYS) {
      const before = valueOf(beforeFn, metric);
      const after = valueOf(nowFn, metric);
      if (before === null || after === null || !isMetricRegression(before, after)) continue;
      const pct = before === 0 ? null : ((after - before) / before) * 100;
      if (!worst || (pct ?? Infinity) > (worst.pct ?? Infinity)) worst = { name, metric, before, after, pct };
    }
  }
  return worst;
}

// One row per function in the history: its latest measurement, and whether the latest
// snapshot still contains it. Functions in the latest snapshot come first, in its order.
// One cell of the heat map: a function in one snapshot.
// absent: the snapshot does not contain the function. unknown: it does, but the value is not
// known (the name is repeated, or core did not record it). first: the value is known but there is
// no earlier known, non-zero value to compare it with. change: changePct is known (0 is no change).
export type HeatCellKind = 'absent' | 'unknown' | 'first' | 'change';

export interface HeatCell {
  kind: HeatCellKind;
  value: number | null;
  changePct: number | null;
}

export interface HeatRow {
  name: string;
  cells: HeatCell[];
}

// One row per function, one cell per snapshot, for one metric. Changes come from functionHistory,
// so each is measured from the function's previous measurement, across snapshots without it.
export function heatMapRows(snapshots: Snapshot[], names: string[], key: MetricKey): HeatRow[] {
  return names.map(name => ({
    name,
    cells: functionHistory(snapshots, name).map((row): HeatCell => {
      const value = row.values[key];
      const changePct = row.changePct[key];
      if (!row.present && !row.repeated) return { kind: 'absent', value: null, changePct: null };
      if (value === null) return { kind: 'unknown', value: null, changePct: null };
      if (changePct === null) return { kind: 'first', value, changePct: null };
      return { kind: 'change', value, changePct };
    }),
  }));
}

// How many of a function's measurements the Functions table's trend line shows.
export const TREND_WINDOW = 20;

export interface FunctionSummary {
  name: string;
  latest: FunctionRow;
  inLatestSnapshot: boolean;
  // The function's last TREND_WINDOW measurements (snapshots that contain it), oldest first. A
  // snapshot that repeats its name has unknown values there, so the trend line shows a gap.
  recent: FunctionRow[];
}

export function functionSummaries(snapshots: Snapshot[], base: ChangeBase = PREVIOUS_BASE): FunctionSummary[] {
  if (snapshots.length === 0) return [];
  const names: string[] = [];
  for (const snapshot of [...snapshots].reverse()) {
    for (const fn of snapshot.functions) {
      if (!names.includes(fn.name)) names.push(fn.name);
    }
  }
  const latestNames = new Set(snapshots[snapshots.length - 1].functions.map(f => f.name));
  return names.map(name => {
    // A function whose name was repeated in every snapshot that has it shows its latest repeated row.
    const rows = functionHistory(snapshots, name, base).filter(r => r.present || r.repeated);
    const measured = rows.filter(r => r.present);
    const latest = measured.length > 0 ? measured[measured.length - 1] : rows[rows.length - 1];
    return { name, latest, inLatestSnapshot: latestNames.has(name), recent: rows.slice(-TREND_WINDOW) };
  });
}

export interface NetworkCapEntry {
  name: string;
  pct: number;
  // Percentage points left before 100%; never below zero.
  room: number;
}

export interface NetworkCapRanking {
  ranked: NetworkCapEntry[];
  // Functions whose latest measurement has no recorded share (null in old snapshots).
  unrecorded: string[];
}

// Orders functions by their latest recorded share of the network cap, highest first.
// Missing shares stay apart and are never treated as 0%.
export function networkCapRanking(summaries: FunctionSummary[]): NetworkCapRanking {
  const ranked: NetworkCapEntry[] = [];
  const unrecorded: string[] = [];
  for (const summary of summaries) {
    const pct = summary.latest.present ? summary.latest.pctOfNetworkCap : null;
    if (pct === null) {
      unrecorded.push(summary.name);
      continue;
    }
    ranked.push({ name: summary.name, pct, room: Math.max(0, 100 - pct) });
  }
  ranked.sort((a, b) => b.pct - a.pct || compareFunctionNames(a.name, b.name));
  unrecorded.sort(compareFunctionNames);
  return { ranked, unrecorded };
}

export type MoverPeriod = 'last' | 'last10' | 'all';

export interface FunctionMover {
  name: string;
  before: number;
  after: number;
  delta: number;
  pctChange: number | null;
}

export interface TopMoversResult {
  rises: FunctionMover[];
  falls: FunctionMover[];
  excludedCount: number;
}

/**
 * Computes the largest rises and falls for a metric over the chosen period.
 * Functions without a comparable earlier value (or missing from the latest snapshot)
 * are excluded and counted in `excludedCount`.
 */
export function topMovers(
  snapshots: Snapshot[],
  metric: MetricKey,
  period: MoverPeriod,
  limit = 5
): TopMoversResult {
  const allNames = new Set<string>();
  for (const s of snapshots) {
    for (const f of s.functions) allNames.add(f.name);
  }
  if (snapshots.length < 2) {
    return { rises: [], falls: [], excludedCount: allNames.size };
  }

  const window = period === 'last' ? snapshots.slice(-2) : period === 'last10' ? snapshots.slice(-10) : snapshots;
  const latest = window[window.length - 1];
  const earlier = window.slice(0, -1);

  const comparables: FunctionMover[] = [];
  let excludedCount = 0;

  for (const name of allNames) {
    const afterFn = uniqueFunction(latest, name);
    const after = afterFn ? valueOf(afterFn, metric) : null;
    if (after === null) {
      excludedCount++;
      continue;
    }

    let before: number | null = null;
    for (const s of earlier) {
      const fn = uniqueFunction(s, name);
      const val = fn ? valueOf(fn, metric) : null;
      if (val !== null) {
        before = val;
        break;
      }
    }

    if (before === null) {
      excludedCount++;
      continue;
    }

    const delta = after - before;
    const pctChange = before !== 0 ? (delta / before) * 100 : null;
    comparables.push({ name, before, after, delta, pctChange });
  }

  const rises = comparables
    .filter(m => m.delta > 0)
    .sort((a, b) => b.delta - a.delta || a.name.localeCompare(b.name))
    .slice(0, limit);

  const falls = comparables
    .filter(m => m.delta < 0)
    .sort((a, b) => a.delta - b.delta || a.name.localeCompare(b.name))
    .slice(0, limit);

  return { rises, falls, excludedCount };
}

export interface PossibleRename {
  from: string;
  to: string;
  fixtureId: string;
}

export interface FunctionChangeEvent {
  commit: string;
  generatedAt: string;
  added: string[];
  removed: string[];
  renames: PossibleRename[];
}

function uniqueNamesWithFixture(snapshot: Snapshot): Map<string, string> {
  const map = new Map<string, string>();
  for (const fn of snapshot.functions) {
    if (!map.has(fn.name)) map.set(fn.name, fn.fixture_id);
  }
  return map;
}

function groupByFixture(names: string[], fixtureOf: Map<string, string>): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const name of names) {
    const fixtureId = fixtureOf.get(name) ?? '';
    if (!fixtureId) continue;
    const list = grouped.get(fixtureId) ?? [];
    list.push(name);
    grouped.set(fixtureId, list);
  }
  return grouped;
}

/**
 * Lists each commit (after the first snapshot) where the set of functions changed,
 * including possible renames when one removed and one added function share a fixture_id.
 */
export function functionChanges(snapshots: Snapshot[]): FunctionChangeEvent[] {
  if (snapshots.length < 2) return [];

  const events: FunctionChangeEvent[] = [];
  for (let i = 1; i < snapshots.length; i++) {
    const prev = snapshots[i - 1];
    const curr = snapshots[i];
    const prevMap = uniqueNamesWithFixture(prev);
    const currMap = uniqueNamesWithFixture(curr);

    const added = Array.from(currMap.keys()).filter(name => !prevMap.has(name));
    const removed = Array.from(prevMap.keys()).filter(name => !currMap.has(name));

    if (added.length === 0 && removed.length === 0) continue;

    const removedByFixture = groupByFixture(removed, prevMap);
    const addedByFixture = groupByFixture(added, currMap);
    const renames: PossibleRename[] = [];

    for (const [fixtureId, removedNames] of removedByFixture) {
      const addedNames = addedByFixture.get(fixtureId);
      if (removedNames.length === 1 && addedNames && addedNames.length === 1) {
        renames.push({ from: removedNames[0], to: addedNames[0], fixtureId });
      }
    }

    events.push({
      commit: curr.commit_sha.substring(0, 7),
      generatedAt: curr.generated_at,
      added,
      removed,
      renames,
    });
  }

  return events;
}

// Separators a project may use between a contract name and a function name. A snapshot
// has no contract field, so grouping by the text before the first separator is only an
// inference from the name and must stay a display choice.
export type FunctionGroupSeparator = '_' | '.' | '/' | '::';

export interface LargestFunctionChange {
  functionName: string;
  metric: MetricKey;
  changePct: number;
}

export interface FunctionGroup {
  name: string;
  summaries: FunctionSummary[];
  // The largest known percentage change in the group, by absolute value; null when no
  // function in the group has a known change. Unknown changes never count as 0.
  largestChange: LargestFunctionChange | null;
}

export interface GroupedFunctionSummaries {
  groups: FunctionGroup[];
  ungrouped: FunctionSummary[];
}

export function groupFunctionSummaries(
  summaries: FunctionSummary[],
  separator: FunctionGroupSeparator,
): GroupedFunctionSummaries {
  const byGroup = new Map<string, FunctionSummary[]>();
  const ungrouped: FunctionSummary[] = [];

  for (const summary of summaries) {
    const index = summary.name.indexOf(separator);
    if (index <= 0 || index + separator.length >= summary.name.length) {
      ungrouped.push(summary);
      continue;
    }
    const groupName = summary.name.slice(0, index);
    const group = byGroup.get(groupName);
    if (group) group.push(summary);
    else byGroup.set(groupName, [summary]);
  }

  const byFunctionName = (a: FunctionSummary, b: FunctionSummary) => compareFunctionNames(a.name, b.name);
  const groups = [...byGroup.entries()]
    .sort(([a], [b]) => compareFunctionNames(a, b))
    .map(([name, groupSummaries]) => {
      const sorted = [...groupSummaries].sort(byFunctionName);
      let largestChange: LargestFunctionChange | null = null;
      for (const summary of sorted) {
        for (const metric of METRIC_KEYS) {
          const changePct = summary.latest.changePct[metric];
          if (changePct === null) continue;
          if (!largestChange || Math.abs(changePct) > Math.abs(largestChange.changePct)) {
            largestChange = { functionName: summary.name, metric, changePct };
          }
        }
      }
      return { name, summaries: sorted, largestChange };
    });

  return { groups, ungrouped: [...ungrouped].sort(byFunctionName) };
}

// Chart rows keyed by series: `commit` is the x-axis label, every other key one series.
export type SeriesRow = { commit: string; [series: string]: string | number | null };

// The most functions one comparison draws; more lines than this stop being readable.
export const MAX_COMPARED = 5;

// Series keys carry a prefix so a function called `commit` cannot overwrite the x-axis label.
export function functionKey(name: string): string {
  return `fn:${name}`;
}

// One row per snapshot with the metric for each named function, as metricValue gives it for that
// function alone, so a gap in one function's history stays a gap.
export function comparisonRows(snapshots: Snapshot[], names: string[], key: MetricKey): SeriesRow[] {
  return snapshots.map(snapshot => {
    const row: SeriesRow = { commit: snapshot.commit_sha.substring(0, 7) };
    for (const name of names) row[functionKey(name)] = metricValue(snapshot, name, key);
    return row;
  });
}

// The largest functions a stack names on its own; the rest are grouped as 'other'.
export const STACK_NAMED = 5;
export const OTHER_KEY = 'other';

export interface StackPart {
  key: string;
  label: string;
  // The functions the part adds up: one, or several for 'other'.
  members: string[];
}

export interface StackedSeries {
  parts: StackPart[];
  rows: SeriesRow[];
  // The functions that are grouped as 'other' unless the group is opened; empty when none are.
  grouped: string[];
}

// Each function's part of metricValue(snapshot, 'all', key). A snapshot whose total is unknown is a
// gap for every part, so the stack never shows a partial total; a function absent from a snapshot
// has no part there. Parts are ordered by their sum over the history, largest first, so the order is
// the same at every commit. Grouping one function alone as 'other' would hide it for nothing.
export function stackedSeries(snapshots: Snapshot[], key: MetricKey, openOther: boolean): StackedSeries {
  const sums = new Map<string, number>();
  const known = snapshots.map(snapshot => metricValue(snapshot, 'all', key) !== null);
  snapshots.forEach((snapshot, i) => {
    if (!known[i]) return;
    // A known total means every value in the snapshot is a number.
    for (const fn of snapshot.functions) sums.set(fn.name, (sums.get(fn.name) ?? 0) + (valueOf(fn, key) ?? 0));
  });
  const ranked = [...sums.keys()].sort((a, b) => (sums.get(b) ?? 0) - (sums.get(a) ?? 0) || a.localeCompare(b));
  const grouped = ranked.length > STACK_NAMED + 1 ? ranked.slice(STACK_NAMED) : [];
  const named = openOther || grouped.length === 0 ? ranked : ranked.slice(0, STACK_NAMED);

  const parts: StackPart[] = named.map(name => ({ key: functionKey(name), label: name, members: [name] }));
  if (!openOther && grouped.length > 0) parts.push({ key: OTHER_KEY, label: `other (${grouped.length})`, members: grouped });

  const rows = snapshots.map((snapshot, i) => {
    const row: SeriesRow = { commit: snapshot.commit_sha.substring(0, 7) };
    for (const part of parts) {
      // Repeated names are each in the total, so their part adds every entry with the name.
      const entries = known[i] ? snapshot.functions.filter(fn => part.members.includes(fn.name)) : [];
      row[part.key] = entries.length > 0 ? entries.reduce((total, fn) => total + (valueOf(fn, key) ?? 0), 0) : null;
    }
    return row;
  });
  return { parts, rows, grouped };
}

// Where a series' percentage change is measured from in the relative view.
export type RelativeBase =
  // The first known, non-zero value. shifted: it is not in the first point given.
  | { status: 'ok'; commit: string; shifted: boolean }
  // Known values, but every one is 0, so a change cannot be expressed as a percentage.
  | { status: 'zero' }
  // No known value at all.
  | { status: 'unreported' };

// Each series in keys as percent change since its first known, non-zero value in points. Points
// before that value, and unknown values, stay null: an unknown value never becomes 0%.
export function toRelativePoints(points: SeriesRow[], keys: readonly string[]): { points: SeriesRow[]; bases: Record<string, RelativeBase> } {
  const relative = points.map(point => ({ ...point }));
  const bases: Record<string, RelativeBase> = {};
  for (const key of keys) {
    const index = points.findIndex(point => typeof point[key] === 'number' && point[key] !== 0);
    if (index === -1) {
      bases[key] = { status: points.some(point => typeof point[key] === 'number') ? 'zero' : 'unreported' };
      relative.forEach(point => { point[key] = null; });
      continue;
    }
    const base = points[index][key] as number;
    bases[key] = { status: 'ok', commit: points[index].commit, shifted: index > 0 };
    relative.forEach((point, i) => {
      const value = points[i][key];
      point[key] = i < index || typeof value !== 'number' ? null : ((value - base) / base) * 100;
    });
  }
  return { points: relative, bases };
}

// Everything recorded for one snapshot, for the details panel: its metadata and each function's
// row, with changes against the function's previous measurement as in functionHistory.
export interface SnapshotDetail {
  commit: string;
  generatedAt: string;
  network: string;
  schemaVersion: string;
  functions: { name: string; row: FunctionRow }[];
}

export function snapshotDetail(snapshots: Snapshot[], index: number): SnapshotDetail | null {
  const snapshot = snapshots[index];
  if (!snapshot) return null;
  const names = [...new Set(snapshot.functions.map(f => f.name))];
  return {
    commit: snapshot.commit_sha,
    generatedAt: snapshot.generated_at,
    network: snapshot.network,
    schemaVersion: snapshot.schema_version,
    functions: names.map(name => ({ name, row: functionHistory(snapshots, name)[index] })),
  };
}
