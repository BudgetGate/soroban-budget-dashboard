import { memo, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, ListTree, History } from 'lucide-react';
import { groupFunctionSummaries, TREND_WINDOW } from '../metrics';
import TrendLine from './TrendLine';
import type { FunctionGroup, FunctionGroupSeparator, FunctionRow, FunctionSummary, MetricKey } from '../metrics';

const COLUMNS: { key: MetricKey; label: string }[] = [
  { key: 'cpu_instructions', label: 'CPU instructions' },
  { key: 'read_bytes', label: 'Read bytes' },
  { key: 'write_bytes', label: 'Write bytes' },
  { key: 'read_entries', label: 'All entries' },
  { key: 'write_entries', label: 'Read-write entries' },
];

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

const th = 'px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70 whitespace-nowrap';
const td = 'px-4 py-3 text-xs whitespace-nowrap';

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

// The trend column is left out on narrow screens, where the table already scrolls sideways.
const trendCell = 'hidden sm:table-cell';

function SummaryTable({
  summaries,
  onSelect,
  caption,
  trendMetric,
}: {
  summaries: FunctionSummary[];
  onSelect: (name: string) => void;
  caption: string;
  // The metric the trend line shows; null hides the column.
  trendMetric: MetricKey | null;
}) {
  const trendLabel = COLUMNS.find(c => c.key === trendMetric)?.label ?? '';
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse font-mono">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[#00ff9d]/20">
            <th className={th} scope="col">Function</th>
            <th className={th} scope="col">Measured at</th>
            {trendMetric && <th className={`${th} ${trendCell}`} scope="col">Trend, last {TREND_WINDOW}</th>}
            {COLUMNS.map(c => <th key={c.key} className={`${th} text-right`} scope="col">{c.label}</th>)}
            <th className={`${th} text-right`} scope="col">Of network cap</th>
          </tr>
        </thead>
        <tbody>
          {summaries.map(({ name, latest, inLatestSnapshot, recent }) => (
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
              {trendMetric && (
                <td className={`${td} ${trendCell}`}>
                  <TrendLine values={recent.map(r => r.values[trendMetric])} label={trendLabel} />
                </td>
              )}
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
  const [trendMetric, setTrendMetric] = useState<MetricKey | null>('cpu_instructions');
  const separator = choice.sourceKey === sourceKey ? choice.separator : readStoredGrouping(sourceKey);

  const grouped = useMemo(
    () => (separator ? groupFunctionSummaries(summaries, separator) : null),
    [summaries, separator],
  );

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
        <div className="flex flex-col sm:flex-row gap-4 shrink-0">
        <div className="hidden sm:block">
          <label htmlFor="function-trend" className="block text-xs text-[#00ff9d] font-bold uppercase tracking-widest mb-1">
            Trend line
          </label>
          <select
            id="function-trend"
            value={trendMetric ?? ''}
            onChange={event => setTrendMetric(COLUMNS.find(c => c.key === event.target.value)?.key ?? null)}
            aria-describedby="function-trend-hint"
            className="glass-input text-[#00ff9d] text-xs block w-full sm:w-48 p-2 outline-none cursor-pointer font-mono"
          >
            {COLUMNS.map(c => <option key={c.key} value={c.key} className="bg-[#030303]">{c.label}</option>)}
            <option value="" className="bg-[#030303]">Off</option>
          </select>
          <p id="function-trend-hint" className="text-[10px] text-[#00ff9d]/50 mt-1 max-w-48">
            Each function's last {TREND_WINDOW} measurements, scaled to its own range. Gaps are values not reported.
          </p>
        </div>
        <div>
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
      </div>

      {!grouped ? (
        <SummaryTable summaries={summaries} onSelect={onSelect} caption="All functions" trendMetric={trendMetric} />
      ) : (
        <div className="space-y-4">
          {grouped.groups.map(group => (
            <details key={group.name} open className="border border-[#00ff9d]/20 bg-[#00ff9d]/5">
              <summary className="cursor-pointer px-4 py-3 text-xs text-[#00ff9d] hover:bg-[#00ff9d]/10">
                <span className="font-bold">{group.name}</span>
                <span className="text-[#00ff9d]/60"> · {functionCount(group.summaries.length)} · {largestChangeText(group)}</span>
              </summary>
              <SummaryTable summaries={group.summaries} onSelect={onSelect} caption={`Functions in ${group.name}`} trendMetric={trendMetric} />
            </details>
          ))}
          {grouped.ungrouped.length > 0 && (
            <details open className="border border-[#00ff9d]/20">
              <summary className="cursor-pointer px-4 py-3 text-xs text-[#00ff9d] hover:bg-[#00ff9d]/10">
                <span className="font-bold">Ungrouped functions</span>
                <span className="text-[#00ff9d]/60"> · {functionCount(grouped.ungrouped.length)}</span>
              </summary>
              <SummaryTable summaries={grouped.ungrouped} onSelect={onSelect} caption="Functions without a group" trendMetric={trendMetric} />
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
function FunctionHistoryTableView({ name, rows, onBack }: FunctionHistoryTableProps) {
  const newestFirst = [...rows].reverse();
  return (
    <section className="p-6 bg-black/40 border-t border-[#00ff9d]/20" aria-label={`History of ${name}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-1 flex items-center gap-2">
            <History className="w-4 h-4" /> History: <span className="normal-case">{name}</span>
          </h3>
          <p className="text-[10px] text-[#00ff9d]/50 uppercase">
            Newest first. Changes are against the previous snapshot that contained this function.
          </p>
        </div>
        <button type="button" onClick={onBack} className="glass-button px-4 py-2 flex items-center gap-2 text-xs whitespace-nowrap">
          <ArrowLeft className="w-4 h-4" /> All functions
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono">
          <thead>
            <tr className="border-b border-[#00ff9d]/20">
              <th className={th} scope="col">Commit</th>
              <th className={th} scope="col">Generated</th>
              {COLUMNS.map(c => <th key={c.key} className={`${th} text-right`} scope="col">{c.label}</th>)}
              <th className={`${th} text-right`} scope="col">Of network cap</th>
            </tr>
          </thead>
          <tbody>
            {newestFirst.map((row, i) => (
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
