import { memo, useId, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, ListTree, History } from 'lucide-react';
import { groupFunctionSummaries } from '../metrics';
import type { FunctionGroup, FunctionGroupSeparator, FunctionRow, FunctionSummary, MetricKey } from '../metrics';
import { nextSort, parseStoredSort, sortHistoryRows, sortSummaries } from '../tableSort';
import type { HistorySortKey, MetricSortBy, SortSpec, SortState, SummarySortKey } from '../tableSort';

const COLUMNS: { key: MetricKey; label: string }[] = [
  { key: 'cpu_instructions', label: 'CPU instructions' },
  { key: 'read_bytes', label: 'Read bytes' },
  { key: 'write_bytes', label: 'Write bytes' },
  { key: 'read_entries', label: 'All entries' },
  { key: 'write_entries', label: 'Read-write entries' },
];

interface SortColumn<K extends string> {
  key: K;
  label: string;
  right?: boolean;
}

const SUMMARY_COLUMNS: SortColumn<SummarySortKey>[] = [
  { key: 'name', label: 'Function' },
  { key: 'measured', label: 'Measured at' },
  ...COLUMNS.map(column => ({ ...column, right: true })),
  { key: 'cap', label: 'Of network cap', right: true },
];

const HISTORY_COLUMNS: SortColumn<HistorySortKey>[] = [
  { key: 'commit', label: 'Commit' },
  { key: 'generated', label: 'Generated' },
  ...COLUMNS.map(column => ({ ...column, right: true })),
  { key: 'cap', label: 'Of network cap', right: true },
];

const SORT_HINT = 'Select a heading to sort, again to reverse it, a third time for the original order. Shift-click adds another column. Unknown values stay last.';

const GROUPING_OPTIONS: { value: '' | FunctionGroupSeparator; label: string }[] = [
  { value: '', label: 'Off' },
  { value: '_', label: 'Underscore (_)' },
  { value: '.', label: 'Dot (.)' },
  { value: '/', label: 'Slash (/)' },
  { value: '::', label: 'Double colon (::)' },
];

const integer = new Intl.NumberFormat('en-US');

// A snapshot with two entries for one name (core before v0.2.3) does not say which is the function.
const REPEATED_NOTE = 'Name repeated in this snapshot, not measured';

function formatValue(value: number | null): string {
  return value === null ? 'not reported' : integer.format(value);
}

function formatChange(change: number | null): string | null {
  if (change === null) return null;
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return '±0%';
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function formatCommit(commit: string): string {
  return commit === '' ? 'not recorded' : commit;
}

function formatCap(pct: number | null): string {
  return pct === null ? 'not recorded' : `${pct}%`;
}

function functionCount(count: number): string {
  return `${count} ${count === 1 ? 'function' : 'functions'}`;
}

function largestChangeText(group: FunctionGroup): string {
  if (!group.largestChange) return 'Largest change not reported';
  const metric = COLUMNS.find(column => column.key === group.largestChange?.metric);
  return `Largest change: ${group.largestChange.functionName} ${metric?.label ?? group.largestChange.metric} ${formatChange(group.largestChange.changePct)}`;
}

function groupingStorageKey(sourceKey: string): string {
  return `soroban-budget-dashboard:function-grouping:${encodeURIComponent(sourceKey)}`;
}

function readStoredGrouping(sourceKey: string): '' | FunctionGroupSeparator {
  try {
    const stored = window.localStorage.getItem(groupingStorageKey(sourceKey));
    return GROUPING_OPTIONS.some(option => option.value === stored) ? (stored as '' | FunctionGroupSeparator) : '';
  } catch {
    return '';
  }
}

// The sort is remembered per source, like the grouping, so it survives opening a function
// and coming back. The source is hashed rather than copied into the key: it is a URL, and
// a URL can carry a query string that has no business in another storage entry. This is a
// short non-cryptographic hash, so two sources sharing one would only share a sort.
function sortStorageKey(sourceKey: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < sourceKey.length; i++) {
    hash ^= sourceKey.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `soroban-budget-dashboard:function-sort:${(hash >>> 0).toString(16)}-${sourceKey.length}`;
}

function readStoredSort(sourceKey: string): SortState<SummarySortKey> {
  try {
    return parseStoredSort(window.localStorage.getItem(sortStorageKey(sourceKey)), SUMMARY_COLUMNS.map(c => c.key));
  } catch {
    return { sort: [], metricBy: 'value' };
  }
}

const th = 'px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70 whitespace-nowrap';
const td = 'px-4 py-3 text-xs whitespace-nowrap';

const controlLabel = 'block text-xs text-[#00ff9d] font-bold uppercase tracking-widest mb-1';
const toggleClass = (active: boolean) =>
  `glass-button px-3 py-2 text-xs uppercase whitespace-nowrap ${active ? 'bg-[#00ff9d]/20 underline' : 'opacity-70'}`;

// A heading that sorts. It is a real button, so it works from the keyboard, and the
// heading itself carries aria-sort; the arrow only repeats that on screen. Only the
// first sort column carries aria-sort, as ARIA allows one per table; the priority
// of the rest is in the button's name.
function SortableHeader<K extends string>({
  column,
  sort,
  onSort,
}: {
  column: SortColumn<K>;
  sort: SortSpec<K>[];
  onSort: (key: K, additive: boolean) => void;
}) {
  const index = sort.findIndex(spec => spec.key === column.key);
  const spec = sort[index];
  return (
    <th
      className={`${th} ${column.right ? 'text-right' : ''}`}
      scope="col"
      aria-sort={index === 0 && spec ? (spec.direction === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <button
        type="button"
        onClick={event => onSort(column.key, event.shiftKey)}
        className="inline-flex items-center gap-1 uppercase tracking-widest cursor-pointer hover:underline focus-visible:outline focus-visible:outline-[#00ff9d]"
      >
        {column.label}
        {spec && (
          <span aria-hidden="true">
            {spec.direction === 'asc' ? '↑' : '↓'}
            {sort.length > 1 ? index + 1 : ''}
          </span>
        )}
        {spec && sort.length > 1 && <span className="sr-only">, sort column {index + 1} of {sort.length}</span>}
      </button>
    </th>
  );
}

// A metric cell shows a value and its change; this says which of the two metric columns
// sort by. The network cap has no change and is not affected.
function MetricSortToggle({ metricBy, onChange }: { metricBy: MetricSortBy; onChange: (next: MetricSortBy) => void }) {
  return (
    <div>
      <span className={controlLabel}>Sort metrics by</span>
      <div className="flex gap-2" role="group" aria-label="Sort metrics by">
        {([{ value: 'value', label: 'Value' }, { value: 'change', label: 'Change' }] as const).map(option => (
          <button
            key={option.value}
            type="button"
            aria-pressed={metricBy === option.value}
            onClick={() => onChange(option.value)}
            className={toggleClass(metricBy === option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// On a narrow screen the headings are off to the side of a scrolling table, so the same
// single-column sorts are offered here, where they can be reached without scrolling.
function SortSelect<K extends string>({
  id,
  label,
  columns,
  sort,
  defaultLabel,
  onChange,
}: {
  id: string;
  label: string;
  columns: SortColumn<K>[];
  sort: SortSpec<K>[];
  defaultLabel: string;
  onChange: (next: SortSpec<K>[]) => void;
}) {
  const value = sort.length === 1 ? `${sort[0].key}:${sort[0].direction}` : sort.length > 1 ? 'multiple' : '';
  const handleChange = (next: string) => {
    if (next === '') return onChange([]);
    const [key, direction] = next.split(':');
    const column = columns.find(candidate => candidate.key === key);
    if (column && (direction === 'asc' || direction === 'desc')) onChange([{ key: column.key, direction }]);
  };
  return (
    <div className="md:hidden">
      <label htmlFor={id} className={controlLabel}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={event => handleChange(event.target.value)}
        className="glass-input text-[#00ff9d] text-xs block w-full p-2 outline-none cursor-pointer font-mono"
      >
        <option value="" className="bg-[#030303]">{defaultLabel}</option>
        {sort.length > 1 && <option value="multiple" className="bg-[#030303]">Multiple columns</option>}
        {columns.flatMap(column =>
          (['asc', 'desc'] as const).map(direction => (
            <option key={`${column.key}:${direction}`} value={`${column.key}:${direction}`} className="bg-[#030303]">
              {column.label}, {direction === 'asc' ? 'ascending' : 'descending'}
            </option>
          )),
        )}
      </select>
    </div>
  );
}

function MetricCell({ row, metric }: { row: FunctionRow; metric: MetricKey }) {
  const value = row.values[metric];
  const change = formatChange(row.changePct[metric]);
  const up = (row.changePct[metric] ?? 0) > 0;
  return (
    <td className={`${td} text-right ${value === null ? 'text-[#00ff9d]/40' : 'text-white'}`}>
      {formatValue(value)}
      {change && (
        // The sign carries the direction; color only repeats it.
        <span className={`ml-2 ${up ? 'text-[#ff0080]' : 'text-[#00ff9d]/60'}`}>{change}</span>
      )}
    </td>
  );
}

function SummaryTable({
  summaries,
  onSelect,
  caption,
  sort,
  onSort,
}: {
  summaries: FunctionSummary[];
  onSelect: (name: string) => void;
  caption: string;
  sort: SortSpec<SummarySortKey>[];
  onSort: (key: SummarySortKey, additive: boolean) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse font-mono">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[#00ff9d]/20">
            {SUMMARY_COLUMNS.map(column => (
              <SortableHeader key={column.key} column={column} sort={sort} onSort={onSort} />
            ))}
          </tr>
        </thead>
        <tbody>
          {summaries.map(({ name, latest, inLatestSnapshot }) => (
            <tr key={name} className="border-b border-[#00ff9d]/10 hover:bg-[#00ff9d]/5">
              <th className={`${td} text-left`} scope="row">
                <button
                  type="button"
                  onClick={() => onSelect(name)}
                  className="flex items-center gap-1 text-[#00ff9d] font-bold hover:underline"
                  aria-label={`Show history of ${name}`}
                >
                  {name}
                  <ChevronRight className="w-3 h-3" />
                </button>
              </th>
              <td className={`${td} text-[#00ff9d]/70`}>
                {formatCommit(latest.commit)}
                {!inLatestSnapshot && <span className="ml-2 text-[#ff0080] uppercase">not in latest snapshot</span>}
              </td>
              {latest.present ? (
                <>
                  {COLUMNS.map(c => <MetricCell key={c.key} row={latest} metric={c.key} />)}
                  <td className={`${td} text-right text-[#00ff9d]/70`}>{formatCap(latest.pctOfNetworkCap)}</td>
                </>
              ) : (
                <td className={`${td} text-[#ff0080] uppercase`} colSpan={COLUMNS.length + 1}>{REPEATED_NOTE}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The quick filters beside the search box. Rose and fell are about CPU, the headline
// metric the regression card also watches, and say so; a function whose CPU change is
// unknown (no previous measurement, or one that was 0) has neither risen nor fallen.
const QUICK_FILTERS = [
  { value: 'rose', label: 'CPU rose' },
  { value: 'fell', label: 'CPU fell' },
  { value: 'missing', label: 'Not in latest snapshot' },
] as const;

type QuickFilter = (typeof QUICK_FILTERS)[number]['value'] | '';

function matchesQuickFilter(summary: FunctionSummary, filter: QuickFilter): boolean {
  const change = summary.latest.changePct.cpu_instructions;
  if (filter === 'rose') return change !== null && change > 0;
  if (filter === 'fell') return change !== null && change < 0;
  if (filter === 'missing') return !summary.inLatestSnapshot;
  return true;
}

interface FunctionsTableProps {
  summaries: FunctionSummary[];
  onSelect: (name: string) => void;
  // Identifies the data source, so the grouping choice is remembered per source.
  sourceKey: string;
}

// Latest measurement of every function in the history; each row opens that function's history.
// Grouping by contract is off by default and only inferred from function names, so it is
// presented as a display choice rather than a property of the snapshot.
function FunctionsTableView({ summaries, onSelect, sourceKey }: FunctionsTableProps) {
  const [choice, setChoice] = useState(() => ({ sourceKey, separator: readStoredGrouping(sourceKey) }));
  const separator = choice.sourceKey === sourceKey ? choice.separator : readStoredGrouping(sourceKey);
  const [sortChoice, setSortChoice] = useState(() => ({ sourceKey, ...readStoredSort(sourceKey) }));
  const { sort, metricBy } = sortChoice.sourceKey === sourceKey ? sortChoice : readStoredSort(sourceKey);
  // The filter lives in this memoized section alone, so typing in it re-renders the table
  // and never the charts above it.
  const [query, setQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('');
  const searchId = useId();
  const sortSelectId = useId();

  // Filtering comes first, so group counts and the match count describe what is shown.
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return summaries.filter(
      summary => (!needle || summary.name.toLowerCase().includes(needle)) && matchesQuickFilter(summary, quickFilter),
    );
  }, [summaries, query, quickFilter]);

  const grouped = useMemo(
    () => (separator ? groupFunctionSummaries(filtered, separator) : null),
    [filtered, separator],
  );

  const applySort = (next: SortState<SummarySortKey>) => {
    setSortChoice({ sourceKey, ...next });
    try {
      window.localStorage.setItem(sortStorageKey(sourceKey), JSON.stringify(next));
    } catch {
      // The sort still applies for this visit when storage is unavailable.
    }
  };
  const handleSort = (key: SummarySortKey, additive: boolean) => applySort({ sort: nextSort(sort, key, additive), metricBy });
  const clearFilter = () => {
    setQuery('');
    setQuickFilter('');
  };

  const handleGroupingChange = (value: string) => {
    const next = GROUPING_OPTIONS.some(option => option.value === value)
      ? (value as '' | FunctionGroupSeparator)
      : '';
    setChoice({ sourceKey, separator: next });
    try {
      window.localStorage.setItem(groupingStorageKey(sourceKey), next);
    } catch {
      // The choice still applies for this visit when storage is unavailable.
    }
  };

  return (
    <section className="p-6 bg-black/40 border-t border-[#00ff9d]/20" aria-label="Functions">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-1 flex items-center gap-2">
            <ListTree className="w-4 h-4" /> Functions
          </h3>
          <p className="text-[10px] text-[#00ff9d]/50 uppercase">
            Latest measurement of each function, with the change since its previous one. Select a function for its full history.
          </p>
        </div>
        <div className="shrink-0">
          <label htmlFor="function-grouping" className="block text-xs text-[#00ff9d] font-bold uppercase tracking-widest mb-1">
            Group by contract
          </label>
          <select
            id="function-grouping"
            value={separator}
            onChange={event => handleGroupingChange(event.target.value)}
            aria-describedby="function-grouping-hint"
            className="glass-input text-[#00ff9d] text-xs block w-full lg:w-56 p-2 outline-none cursor-pointer font-mono"
          >
            {GROUPING_OPTIONS.map(option => (
              <option key={option.value || 'off'} value={option.value} className="bg-[#030303]">
                {option.label}
              </option>
            ))}
          </select>
          <p id="function-grouping-hint" className="text-[10px] text-[#00ff9d]/50 mt-1 max-w-56">
            Inferred from function names; display only. Remembered for this data source.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-4 mb-2">
        <div>
          <label htmlFor={searchId} className={controlLabel}>Search functions</label>
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            className="glass-input text-[#00ff9d] text-xs block w-56 p-2 outline-none font-mono"
          />
        </div>
        <div>
          <span className={controlLabel}>Show only</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Quick filters">
            {QUICK_FILTERS.map(filter => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={quickFilter === filter.value}
                onClick={() => setQuickFilter(quickFilter === filter.value ? '' : filter.value)}
                className={toggleClass(quickFilter === filter.value)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
        <MetricSortToggle metricBy={metricBy} onChange={next => applySort({ sort, metricBy: next })} />
        <SortSelect
          id={sortSelectId}
          label="Sort by"
          columns={SUMMARY_COLUMNS}
          sort={sort}
          defaultLabel="Original order"
          onChange={next => applySort({ sort: next, metricBy })}
        />
      </div>
      <p role="status" aria-label="Matching functions" aria-live="polite" className="text-xs text-[#00ff9d]/70 mb-1">
        Showing {filtered.length} of {functionCount(summaries.length)}
      </p>
      <p className="text-[10px] text-[#00ff9d]/50 mb-4">{SORT_HINT}</p>

      {filtered.length === 0 && summaries.length > 0 ? (
        <div className="border border-[#00ff9d]/20 px-4 py-6 text-center">
          <p className="text-xs text-[#00ff9d]/70 mb-3">No functions match this filter.</p>
          <button type="button" onClick={clearFilter} className="glass-button px-4 py-2 text-xs uppercase">
            Clear filter
          </button>
        </div>
      ) : !grouped ? (
        <SummaryTable summaries={sortSummaries(filtered, sort, metricBy)} onSelect={onSelect} caption="All functions" sort={sort} onSort={handleSort} />
      ) : (
        <div className="space-y-4">
          {grouped.groups.map(group => (
            <details key={group.name} open className="border border-[#00ff9d]/20 bg-[#00ff9d]/5">
              <summary className="cursor-pointer px-4 py-3 text-xs text-[#00ff9d] hover:bg-[#00ff9d]/10">
                <span className="font-bold">{group.name}</span>
                <span className="text-[#00ff9d]/60"> · {functionCount(group.summaries.length)} · {largestChangeText(group)}</span>
              </summary>
              {/* Grouping orders the groups; the sort orders the rows inside each one. */}
              <SummaryTable summaries={sortSummaries(group.summaries, sort, metricBy)} onSelect={onSelect} caption={`Functions in ${group.name}`} sort={sort} onSort={handleSort} />
            </details>
          ))}
          {grouped.ungrouped.length > 0 && (
            <details open className="border border-[#00ff9d]/20">
              <summary className="cursor-pointer px-4 py-3 text-xs text-[#00ff9d] hover:bg-[#00ff9d]/10">
                <span className="font-bold">Ungrouped functions</span>
                <span className="text-[#00ff9d]/60"> · {functionCount(grouped.ungrouped.length)}</span>
              </summary>
              <SummaryTable summaries={sortSummaries(grouped.ungrouped, sort, metricBy)} onSelect={onSelect} caption="Functions without a group" sort={sort} onSort={handleSort} />
            </details>
          )}
          {grouped.groups.length === 0 && grouped.ungrouped.length === 0 && (
            <p className="text-xs text-[#00ff9d]/60">No functions to group.</p>
          )}
        </div>
      )}
    </section>
  );
}

interface FunctionHistoryTableProps {
  name: string;
  rows: FunctionRow[];
  onBack: () => void;
}

// Every snapshot's measurement of one function, newest first, so a jump can be traced to its commit.
// The headings sort like the functions table's, and a third selection returns to newest
// first; the sort is not remembered, so a history always opens in time order.
function FunctionHistoryTableView({ name, rows, onBack }: FunctionHistoryTableProps) {
  const [{ sort, metricBy }, setSortState] = useState<SortState<HistorySortKey>>({ sort: [], metricBy: 'value' });
  const sortSelectId = useId();
  const shown = sortHistoryRows([...rows].reverse(), sort, metricBy);
  const handleSort = (key: HistorySortKey, additive: boolean) =>
    setSortState({ sort: nextSort(sort, key, additive), metricBy });
  return (
    <section className="p-6 bg-black/40 border-t border-[#00ff9d]/20" aria-label={`History of ${name}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-1 flex items-center gap-2">
            <History className="w-4 h-4" /> History: <span className="normal-case">{name}</span>
          </h3>
          <p className="text-[10px] text-[#00ff9d]/50 uppercase">
            {sort.length === 0 ? 'Newest first. ' : 'Sorted by the selected column. '}
            Changes are against the previous snapshot that contained this function.
          </p>
        </div>
        <button type="button" onClick={onBack} className="glass-button px-4 py-2 flex items-center gap-2 text-xs whitespace-nowrap">
          <ArrowLeft className="w-4 h-4" /> All functions
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-4 mb-2">
        <MetricSortToggle metricBy={metricBy} onChange={next => setSortState({ sort, metricBy: next })} />
        <SortSelect
          id={sortSelectId}
          label={`Sort ${name} history by`}
          columns={HISTORY_COLUMNS}
          sort={sort}
          defaultLabel="Newest first"
          onChange={next => setSortState({ sort: next, metricBy })}
        />
      </div>
      <p className="text-[10px] text-[#00ff9d]/50 mb-4">{SORT_HINT}</p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono">
          <thead>
            <tr className="border-b border-[#00ff9d]/20">
              {HISTORY_COLUMNS.map(column => (
                <SortableHeader key={column.key} column={column} sort={sort} onSort={handleSort} />
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={`${row.commit}-${i}`} className="border-b border-[#00ff9d]/10">
                <th className={`${td} text-left text-[#00ff9d] font-bold`} scope="row">{formatCommit(row.commit)}</th>
                <td className={`${td} text-[#00ff9d]/70`}>{row.generatedAt ? new Date(row.generatedAt).toLocaleString() : 'not recorded'}</td>
                {row.present ? (
                  <>
                    {COLUMNS.map(c => <MetricCell key={c.key} row={row} metric={c.key} />)}
                    <td className={`${td} text-right text-[#00ff9d]/70`}>{formatCap(row.pctOfNetworkCap)}</td>
                  </>
                ) : (
                  <td className={`${td} text-[#ff0080] uppercase`} colSpan={COLUMNS.length + 1}>
                    {row.repeated ? REPEATED_NOTE : 'Not in this snapshot'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export const FunctionsTable = memo(FunctionsTableView);
export const FunctionHistoryTable = memo(FunctionHistoryTableView);
