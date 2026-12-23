import { compareFunctionNames } from './metrics';
import type { FunctionRow, FunctionSummary, MetricKey } from './metrics';

// Sorting for the function tables, kept pure so the ordering rules can be checked without
// a page. The rules that matter here are the dashboard's usual ones: an unknown value is
// never a 0, so it stays last whichever way a column is sorted, and rows a sort cannot
// tell apart keep the order they were given in.

export type SortDirection = 'asc' | 'desc';

// A metric cell shows a value and its change, so a metric column can be sorted by either.
// Columns without a change (the network cap, names, commits) ignore this.
export type MetricSortBy = 'value' | 'change';

export type SummarySortKey = 'name' | 'measured' | MetricKey | 'cap';
export type HistorySortKey = 'commit' | 'generated' | MetricKey | 'cap';

export interface SortSpec<K extends string> {
  key: K;
  direction: SortDirection;
}

// An empty list is the table's original order. More than one spec is a multi-column sort,
// applied in list order: the first spec decides, the next only breaks its ties.
export interface SortState<K extends string> {
  sort: SortSpec<K>[];
  metricBy: MetricSortBy;
}

// What selecting a column heading does. A plain selection sorts by that column alone and
// cycles ascending, descending, then back to the original order. An additive one
// (Shift-click) adds the column after the ones already sorted by, or cycles just that
// column in place, removing it after descending.
export function nextSort<K extends string>(current: SortSpec<K>[], key: K, additive: boolean): SortSpec<K>[] {
  const existing = current.find(spec => spec.key === key);
  if (!additive) {
    if (current.length !== 1 || !existing) return [{ key, direction: 'asc' }];
    return existing.direction === 'asc' ? [{ key, direction: 'desc' }] : [];
  }
  if (!existing) return [...current, { key, direction: 'asc' }];
  if (existing.direction === 'asc') {
    return current.map(spec => (spec.key === key ? { key, direction: 'desc' as const } : spec));
  }
  return current.filter(spec => spec.key !== key);
}

// A sort remembered in storage is text another visit (or another version) wrote, so it is
// only trusted as far as it matches the columns this table has. Anything else is the
// original order rather than a guess.
export function parseStoredSort<K extends string>(raw: string | null, keys: readonly K[]): SortState<K> {
  const fallback: SortState<K> = { sort: [], metricBy: 'value' };
  if (!raw) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (typeof parsed !== 'object' || parsed === null) return fallback;
  const { sort, metricBy } = parsed as { sort?: unknown; metricBy?: unknown };
  const specs: SortSpec<K>[] = [];
  if (Array.isArray(sort)) {
    for (const entry of sort) {
      if (typeof entry !== 'object' || entry === null) continue;
      const { key, direction } = entry as { key?: unknown; direction?: unknown };
      const known = keys.find(candidate => candidate === key);
      if (!known || (direction !== 'asc' && direction !== 'desc')) continue;
      if (!specs.some(spec => spec.key === known)) specs.push({ key: known, direction });
    }
  }
  return { sort: specs, metricBy: metricBy === 'change' ? 'change' : 'value' };
}

const factor = (direction: SortDirection) => (direction === 'asc' ? 1 : -1);

// Numbers in the chosen direction, with unknown (null) last in both. A known 0 is a
// measurement and sorts with the other numbers.
function compareNumbers(a: number | null, b: number | null, direction: SortDirection): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return (a - b) * factor(direction);
}

// A snapshot time as a number; missing or unreadable times are unknown, not the epoch.
function timeOf(generatedAt: string): number | null {
  const time = Date.parse(generatedAt);
  return Number.isNaN(time) ? null : time;
}

// One row's number for a metric or cap column. A row that was not measured has nulls
// already, so a gap sorts as unknown without a special case.
function rowNumber(row: FunctionRow, key: MetricKey | 'cap', metricBy: MetricSortBy): number | null {
  if (key === 'cap') return row.pctOfNetworkCap;
  return metricBy === 'change' ? row.changePct[key] : row.values[key];
}

function compareSummary(
  a: FunctionSummary,
  b: FunctionSummary,
  { key, direction }: SortSpec<SummarySortKey>,
  metricBy: MetricSortBy,
): number {
  if (key === 'name') return compareFunctionNames(a.name, b.name) * factor(direction);
  if (key === 'measured') {
    // Status first, as the cell shows it: ascending puts the functions still in the latest
    // snapshot first, descending the ones missing from it. The measurement time then
    // orders each status, with an unrecorded time last either way.
    const status = (Number(!a.inLatestSnapshot) - Number(!b.inLatestSnapshot)) * factor(direction);
    return status || compareNumbers(timeOf(a.latest.generatedAt), timeOf(b.latest.generatedAt), direction);
  }
  return compareNumbers(rowNumber(a.latest, key, metricBy), rowNumber(b.latest, key, metricBy), direction);
}

function compareHistoryRow(
  a: FunctionRow,
  b: FunctionRow,
  { key, direction }: SortSpec<HistorySortKey>,
  metricBy: MetricSortBy,
): number {
  if (key === 'generated') return compareNumbers(timeOf(a.generatedAt), timeOf(b.generatedAt), direction);
  if (key === 'commit') {
    // An unrecorded commit is unknown, so it stays last in both directions.
    if (!a.commit || !b.commit) return a.commit === b.commit ? 0 : a.commit ? -1 : 1;
    return (a.commit < b.commit ? -1 : a.commit > b.commit ? 1 : 0) * factor(direction);
  }
  return compareNumbers(rowNumber(a, key, metricBy), rowNumber(b, key, metricBy), direction);
}

// Applies every spec in order and falls back to the given order, so equal rows (and rows
// that are all unknown in the sorted columns) never shuffle between visits.
function sorted<T, K extends string>(
  rows: T[],
  sort: SortSpec<K>[],
  compare: (a: T, b: T, spec: SortSpec<K>) => number,
): T[] {
  if (sort.length === 0) return rows;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      for (const spec of sort) {
        const result = compare(a.row, b.row, spec);
        if (result !== 0) return result;
      }
      return a.index - b.index;
    })
    .map(({ row }) => row);
}

export function sortSummaries(
  summaries: FunctionSummary[],
  sort: SortSpec<SummarySortKey>[],
  metricBy: MetricSortBy,
): FunctionSummary[] {
  return sorted(summaries, sort, (a, b, spec) => compareSummary(a, b, spec, metricBy));
}

// Rows are given in the table's default order (newest first), which an empty sort keeps
// and equal rows fall back to.
export function sortHistoryRows(
  rows: FunctionRow[],
  sort: SortSpec<HistorySortKey>[],
  metricBy: MetricSortBy,
): FunctionRow[] {
  return sorted(rows, sort, (a, b, spec) => compareHistoryRow(a, b, spec, metricBy));
}
