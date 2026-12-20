import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, ListTree, History, X } from 'lucide-react';
import { groupFunctionSummaries, TREND_WINDOW } from '../metrics';
import TrendLine from './TrendLine';
import type { FunctionGroup, FunctionGroupSeparator, FunctionRow, FunctionSummary, MetricKey, SnapshotDetail } from '../metrics';
import {
  METRIC_COLUMNS,
  formatCommit,
  functionsTable, historyTable, toCsv, toMarkdown, toPlainText,
} from '../tableExport';
import type { ExportContext, ExportTable } from '../tableExport';
import CopyActions from './CopyActions';
import { Time } from './Time';
import { formatChange, formatDecimal, METRIC_UNITS, numberFormatter } from '../numbers';
import type { ShownNumber } from '../numbers';
import { NumberSettingsContext } from '../numberContext';
import { Num } from './Num';
import { formatChange as formatMetricChange, isSmallBase } from '../changeFormat';
import type { ChangeMode } from '../changeFormat';
import HelpTip from './HelpTip';
import { helpFor } from '../metricHelp';
import { useI18n } from '../i18n';
import type { Translate } from '../i18n';

const COLUMNS = METRIC_COLUMNS;

const GROUPING_OPTIONS: { value: '' | FunctionGroupSeparator; key: string }[] = [
  { value: '', key: 'tables.off' },
  { value: '_', key: 'tables.underscore' },
  { value: '.', key: 'tables.dot' },
  { value: '/', key: 'tables.slash' },
  { value: '::', key: 'tables.doubleColon' },
];

// Copy buttons for a table: Markdown for GitHub, CSV for a spreadsheet, plain text, all from
// the same rows the page shows, in the same order.
function TableCopy({ table, context }: { table: () => ExportTable; context: ExportContext }) {
  const { t } = useI18n();
  const name = table().title;
  return (
    <CopyActions
      prefix={t('tables.copyAs')}
      options={[
        { label: t('tables.markdown'), description: t('tables.copyMarkdown', { name }), text: () => toMarkdown(table(), context) },
        { label: t('tables.csv'), description: t('tables.copyCsv', { name }), text: () => toCsv(table()) },
        { label: t('tables.text'), description: t('tables.copyText', { name }), text: () => toPlainText(table(), context) },
      ]}
    />
  );
}

type ColumnFormats = Record<MetricKey, (value: number) => ShownNumber>;

// One formatter per column, over the values the table shows, so that different values in a
// column never look the same.
function useColumnFormats(rows: FunctionRow[]): ColumnFormats {
  const settings = useContext(NumberSettingsContext);
  return useMemo(
    () => Object.fromEntries(
      COLUMNS.map(c => [c.key, numberFormatter(rows.map(r => (r.present ? r.values[c.key] : null)), METRIC_UNITS[c.key], settings)]),
    ) as ColumnFormats,
    [rows, settings],
  );
}

// Memory has its own column format, like each metric's (see useColumnFormats).
function useMemoryFormat(rows: FunctionRow[]): (value: number) => ShownNumber {
  const settings = useContext(NumberSettingsContext);
  return useMemo(() => numberFormatter(rows.map(r => (r.present ? r.memory : null)), 'bytes', settings), [rows, settings]);
}

// The share on the page; exports keep tableExport's formatCap, which does not round.
function formatCap(pct: number | null, t: Translate): string {
  return pct === null ? t('common.notRecorded') : `${formatDecimal(pct, 2)}%`;
}

function functionCount(count: number, t: Translate): string {
  return t(count === 1 ? 'tables.functionCountOne' : 'tables.functionCountMany', { count });
}

function largestChangeText(group: FunctionGroup, t: Translate): string {
  if (!group.largestChange) return t('tables.largestChangeNone');
  return t('tables.largestChange', {
    function: group.largestChange.functionName,
    metric: t(`metric.${group.largestChange.metric}`),
    change: formatChange(group.largestChange.changePct),
  });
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

function MetricCell({ row, metric, format, mode }: { row: FunctionRow; metric: MetricKey; format: (value: number) => ShownNumber; mode: ChangeMode }) {
  const { t } = useI18n();
  const value = row.values[metric];
  const measured = { delta: row.change[metric], pct: row.changePct[metric], base: row.base[metric] };
  const change = formatMetricChange(metric, measured, mode);
  const up = (measured.delta ?? 0) > 0;
  const small = isSmallBase({ ...measured, metric });
  return (
    <td className={`${td} text-right tabular-nums ${value === null ? 'text-[#00ff9d]/40' : 'text-white'}`}>
      {value === null ? t('tables.notReported') : <Num shown={format(value)} />}
      {change && (
        // The sign carries the direction; color only repeats it.
        <span className={`ml-2 ${small ? 'text-[#00ff9d]/40' : up ? 'text-[#ff0080]' : 'text-[#00ff9d]/60'}`}>
          {change}
          {small && <span className="ml-1 text-[10px] uppercase" title={t('tables.smallBaseTitle')}>{t('tables.smallBase')}</span>}
        </span>
      )}
    </td>
  );
}

// The trend column is left out on narrow screens, where the table already scrolls sideways.
const trendCell = 'hidden sm:table-cell';

// Memory, only when the history has a usable value (see usableMemory in metrics.ts).
function MemoryCell({ row, format }: { row: FunctionRow; format: (value: number) => ShownNumber }) {
  const { t } = useI18n();
  const change = formatChange(row.memoryChangePct);
  const up = (row.memoryChangePct ?? 0) > 0;
  return (
    <td className={`${td} text-right tabular-nums ${row.memory === null ? 'text-[#00ff9d]/40' : 'text-white'}`}>
      {row.memory === null ? t('tables.notReported') : <Num shown={format(row.memory)} />}
      {change && <span className={`ml-2 ${up ? 'text-[#ff0080]' : 'text-[#00ff9d]/60'}`}>{change}</span>}
    </td>
  );
}

function SummaryTable({
  summaries,
  onSelect,
  caption,
  trendMetric,
  showMemory,
  context,
  mode,
}: {
  summaries: FunctionSummary[];
  onSelect: (name: string) => void;
  caption: string;
  showMemory: boolean;
  context: ExportContext;
  // The metric the trend line shows; null hides the column.
  trendMetric: MetricKey | null;
  mode: ChangeMode;
}) {
  const { t } = useI18n();
  const trendLabel = trendMetric ? t(`metric.${trendMetric}`) : '';
  const latestRows = useMemo(() => summaries.map(s => s.latest), [summaries]);
  const formats = useColumnFormats(latestRows);
  const memoryFormat = useMemoryFormat(latestRows);
  return (
    <>
    <div className="px-4 pt-2 pb-1">
      <TableCopy table={() => functionsTable(summaries, caption)} context={context} />
    </div>
    <div className="overflow-x-auto">
      <table className="w-full border-collapse font-mono">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[#00ff9d]/20">
            <th className={th} scope="col">{t('tables.function')}</th>
            <th className={th} scope="col">{t('tables.measuredAt')}</th>
            {trendMetric && <th className={`${th} ${trendCell}`} scope="col">{t('tables.trend', { count: TREND_WINDOW })}</th>}
            {COLUMNS.map(c => <th key={c.key} className={`${th} text-right`} scope="col">{t(`metric.${c.key}`)}<HelpTip help={helpFor(c.label)!} /></th>)}
            {showMemory && <th className={`${th} text-right`} scope="col">{t('tables.memoryBytes')}</th>}
            <th className={`${th} text-right`} scope="col">{t('tables.ofNetworkCap')}<HelpTip help={helpFor('Of network cap')!} /></th>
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
                  aria-label={t('tables.showHistory', { name })}
                >
                  {name}
                  <ChevronRight className="w-3 h-3" />
                </button>
              </th>
              <td className={`${td} text-[#00ff9d]/70`}>
                {formatCommit(latest.commit)}
                {!inLatestSnapshot && <span className="ml-2 text-[#ff0080] uppercase">{t('tables.notInLatest')}</span>}
              </td>
              {trendMetric && (
                <td className={`${td} ${trendCell}`}>
                  <TrendLine values={recent.map(r => r.values[trendMetric])} label={trendLabel} />
                </td>
              )}
              {latest.present ? (
                <>
                  {COLUMNS.map(c => <MetricCell key={c.key} row={latest} metric={c.key} format={formats[c.key]} mode={mode} />)}
                  {showMemory && <MemoryCell row={latest} format={memoryFormat} />}
                  <td className={`${td} text-right tabular-nums text-[#00ff9d]/70`}>{formatCap(latest.pctOfNetworkCap, t)}</td>
                </>
              ) : (
                <td className={`${td} text-[#ff0080] uppercase`} colSpan={COLUMNS.length + (showMemory ? 2 : 1)}>{t('tables.repeatedNote')}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

interface FunctionsTableProps {
  summaries: FunctionSummary[];
  onSelect: (name: string) => void;
  // Identifies the data source, so the grouping choice is remembered per source.
  sourceKey: string;
  // Show a memory column: only when the history has a usable memory value.
  showMemory?: boolean;
  // Source, network, commit and date written above a copied table.
  context: ExportContext;
  mode: ChangeMode;
}

// Latest measurement of every function in the history; each row opens that function's history.
// Grouping by contract is off by default and only inferred from function names, so it is
// presented as a display choice rather than a property of the snapshot.
function FunctionsTableView({ summaries, onSelect, sourceKey, context, showMemory = false, mode }: FunctionsTableProps) {
  const { t } = useI18n();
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
    <section className="p-6 bg-black/40 border-t border-[#00ff9d]/20" aria-label={t('tables.functions')}>
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-1 flex items-center gap-2">
            <ListTree className="w-4 h-4" /> {t('tables.functions')}
          </h3>
          <p className="text-[10px] text-[#00ff9d]/50 uppercase">
            {t('tables.functionsNote')}
          </p>
          <p className="text-[10px] text-[#00ff9d]/50 mt-1 max-w-3xl">{t('tables.capNote')}</p>
        </div>
        <div data-print="hide" className="flex flex-col sm:flex-row gap-4 shrink-0">
        <div className="hidden sm:block">
          <label htmlFor="function-trend" className="block text-xs text-[#00ff9d] font-bold uppercase tracking-widest mb-1">
            {t('tables.trendLine')}
          </label>
          <select
            id="function-trend"
            value={trendMetric ?? ''}
            onChange={event => setTrendMetric(COLUMNS.find(c => c.key === event.target.value)?.key ?? null)}
            aria-describedby="function-trend-hint"
            className="glass-input text-[#00ff9d] text-xs block w-full sm:w-48 p-2 outline-none cursor-pointer font-mono"
          >
            {COLUMNS.map(c => <option key={c.key} value={c.key} className="bg-[#030303]">{t(`metric.${c.key}`)}</option>)}
            <option value="" className="bg-[#030303]">{t('tables.off')}</option>
          </select>
          <p id="function-trend-hint" className="text-[10px] text-[#00ff9d]/50 mt-1 max-w-48">
            {t('tables.trendHint', { count: TREND_WINDOW })}
          </p>
        </div>
        <div>
          <label htmlFor="function-grouping" className="block text-xs text-[#00ff9d] font-bold uppercase tracking-widest mb-1">
            {t('tables.groupBy')}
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
                {t(option.key)}
              </option>
            ))}
          </select>
          <p id="function-grouping-hint" className="text-[10px] text-[#00ff9d]/50 mt-1 max-w-56">
            {t('tables.groupHint')}
          </p>
        </div>
        </div>
      </div>

      {!grouped ? (
        <SummaryTable summaries={summaries} onSelect={onSelect} caption={t('tables.allFunctions')} context={context} showMemory={showMemory} trendMetric={trendMetric} mode={mode} />
      ) : (
        <div className="space-y-4">
          {grouped.groups.map(group => (
            <details key={group.name} open className="border border-[#00ff9d]/20 bg-[#00ff9d]/5">
              <summary className="cursor-pointer px-4 py-3 text-xs text-[#00ff9d] hover:bg-[#00ff9d]/10">
                <span className="font-bold">{group.name}</span>
                <span className="text-[#00ff9d]/60"> · {functionCount(group.summaries.length, t)} · {largestChangeText(group, t)}</span>
              </summary>
              <SummaryTable summaries={group.summaries} onSelect={onSelect} caption={t('tables.functionsIn', { group: group.name })} context={context} showMemory={showMemory} trendMetric={trendMetric} mode={mode} />
            </details>
          ))}
          {grouped.ungrouped.length > 0 && (
            <details open className="border border-[#00ff9d]/20">
              <summary className="cursor-pointer px-4 py-3 text-xs text-[#00ff9d] hover:bg-[#00ff9d]/10">
                <span className="font-bold">{t('tables.ungrouped')}</span>
                <span className="text-[#00ff9d]/60"> · {functionCount(grouped.ungrouped.length, t)}</span>
              </summary>
              <SummaryTable summaries={grouped.ungrouped} onSelect={onSelect} caption={t('tables.functionsWithoutGroup')} context={context} showMemory={showMemory} trendMetric={trendMetric} mode={mode} />
            </details>
          )}
          {grouped.groups.length === 0 && grouped.ungrouped.length === 0 && (
            <p className="text-xs text-[#00ff9d]/60">{t('tables.noFunctions')}</p>
          )}
        </div>
      )}
    </section>
  );
}

interface HistoryRowProps {
  row: FunctionRow;
  index: number;
  highlighted: boolean;
  pinned: boolean;
  formats: ColumnFormats;
  // The memory column's format, or null when the table has no memory column.
  memoryFormat: ((value: number) => ShownNumber) | null;
  onOpen: (index: number) => void;
  // The reader's note on this commit ('' for none).
  note: string;
  mode: ChangeMode;
}

// Memoized, so moving the highlight re-renders only the row it leaves and the row it reaches.
const HistoryRow = memo(function HistoryRow({ row, index, highlighted, pinned, formats, memoryFormat, onOpen, note, mode }: HistoryRowProps) {
  const { t } = useI18n();
  return (
    <tr
      aria-current={pinned ? 'true' : undefined}
      className={`border-b border-[#00ff9d]/10 ${highlighted ? 'bg-[#00ff9d]/15 outline outline-1 outline-[#00ff9d]' : ''}`}
    >
      <th className={`${td} text-left`} scope="row">
        <button
          type="button"
          onClick={() => onOpen(index)}
          className="flex items-center gap-1 text-[#00ff9d] font-bold hover:underline"
          aria-label={t('tables.openCommit', { commit: formatCommit(row.commit) })}
        >
          {formatCommit(row.commit)}
          <ChevronRight className="w-3 h-3" />
        </button>
      </th>
      <td className={`${td} text-[#00ff9d]/70`}><Time value={row.generatedAt} /></td>
      {row.present ? (
        <>
          {COLUMNS.map(c => <MetricCell key={c.key} row={row} metric={c.key} format={formats[c.key]} mode={mode} />)}
          {memoryFormat && <MemoryCell row={row} format={memoryFormat} />}
          <td className={`${td} text-right tabular-nums text-[#00ff9d]/70`}>{formatCap(row.pctOfNetworkCap, t)}</td>
        </>
      ) : (
        <td className={`${td} text-[#ff0080] uppercase`} colSpan={COLUMNS.length + (memoryFormat ? 2 : 1)}>
          {row.repeated ? t('tables.repeatedNote') : t('tables.notInSnapshot')}
        </td>
      )}
      <td className="px-4 py-3 text-xs min-w-48 max-w-80 whitespace-normal break-words text-[#00ff9d]/80">{note}</td>
    </tr>
  );
});

interface FunctionHistoryTableProps {
  name: string;
  rows: FunctionRow[];
  onBack: () => void;
  context: ExportContext;
  // Snapshot index of the commit highlighted on the charts, and of the one chosen for comparison.
  highlightedIndex: number | null;
  pinnedIndex: number | null;
  onOpen: (index: number) => void;
  // Show a memory column: only when the history has a usable memory value.
  showMemory?: boolean;
  // The reader's notes by commit (first seven characters).
  commitNotes?: Record<string, string>;
  mode: ChangeMode;
}

// Every snapshot's measurement of one function, newest first, so a jump can be traced to its commit.
function FunctionHistoryTableView({ name, rows, onBack, context, highlightedIndex, pinnedIndex, onOpen, showMemory = false, commitNotes, mode }: FunctionHistoryTableProps) {
  const { t } = useI18n();
  const newestFirst = [...rows].reverse();
  const formats = useColumnFormats(rows);
  const memoryFormat = useMemoryFormat(rows);
  return (
    <section className="p-6 bg-black/40 border-t border-[#00ff9d]/20" aria-label={t('tables.historyAria', { name })}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-1 flex items-center gap-2">
            <History className="w-4 h-4" /> {t('tables.history')} <span className="normal-case">{name}</span>
          </h3>
          <p className="text-[10px] text-[#00ff9d]/50 uppercase">
            {t('tables.historyNote')}
          </p>
          <p className="text-[10px] text-[#00ff9d]/50 mt-1 max-w-3xl">{t('tables.capNote')}</p>
        </div>
        <button type="button" onClick={onBack} className="glass-button px-4 py-2 flex items-center gap-2 text-xs whitespace-nowrap">
          <ArrowLeft className="w-4 h-4" /> {t('tables.allFunctionsButton')}
        </button>
      </div>
      <div className="mb-3">
        <TableCopy table={() => historyTable(name, rows)} context={context} />
        <p className="text-[10px] text-[#00ff9d]/50 mt-1">{t('tables.copyNote')}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono">
          <thead>
            <tr className="border-b border-[#00ff9d]/20">
              <th className={th} scope="col">{t('tables.commit')}</th>
              <th className={th} scope="col">{t('tables.generated')}</th>
              {COLUMNS.map(c => <th key={c.key} className={`${th} text-right`} scope="col">{t(`metric.${c.key}`)}<HelpTip help={helpFor(c.label)!} /></th>)}
              {showMemory && <th className={`${th} text-right`} scope="col">{t('tables.memoryBytes')}</th>}
              <th className={`${th} text-right`} scope="col">{t('tables.ofNetworkCap')}<HelpTip help={helpFor('Of network cap')!} /></th>
              <th className={th} scope="col">{t('tables.yourNote')}</th>
            </tr>
          </thead>
          <tbody>
            {newestFirst.map((row, i) => {
              const index = rows.length - 1 - i;
              return (
                <HistoryRow
                  key={`${row.commit}-${i}`}
                  row={row}
                  index={index}
                  highlighted={index === highlightedIndex}
                  pinned={index === pinnedIndex}
                  formats={formats}
                  memoryFormat={showMemory ? memoryFormat : null}
                  onOpen={onOpen}
                  mode={mode}
                  note={commitNotes?.[row.commit] ?? ''}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function notRecorded(value: string, t: Translate): string {
  return value === '' ? t('common.notRecorded') : value;
}

interface SnapshotDetailsProps {
  detail: SnapshotDetail;
  index: number;
  count: number;
  onMove: (index: number) => void;
  onClose: () => void;
}

// One snapshot's metadata and every function's values, opened from a chart point or a history row.
// Escape or the close button releases the commit; the opener returns focus to the chart.
export function SnapshotDetails({ detail, index, count, onMove, onClose }: SnapshotDetailsProps) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const formats = useColumnFormats(useMemo(() => detail.functions.map(f => f.row), [detail]));
  const title = t('tables.snapshot', { commit: notRecorded(detail.commit.substring(0, 7), t) });
  return (
    <section
      role="dialog"
      aria-labelledby="snapshot-details-title"
      className="p-6 bg-black/60 border-t-2 border-white/60"
      onKeyDown={e => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
        <div>
          <h3 id="snapshot-details-title" ref={heading} tabIndex={-1} className="text-sm font-bold text-white uppercase tracking-widest mb-2 outline-none">
            {title} <span className="text-[#00ff9d]/60 font-normal">{t('tables.snapshotOf', { index: index + 1, count })}</span>
          </h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[10px] uppercase text-[#00ff9d]/70">
            <dt>{t('tables.commit')}</dt><dd className="text-white normal-case break-all">{notRecorded(detail.commit, t)}</dd>
            <dt>{t('tables.generated')}</dt><dd className="text-white"><Time value={detail.generatedAt} /></dd>
            <dt>{t('tables.network')}</dt><dd className="text-white">{notRecorded(detail.network, t)}</dd>
            <dt>{t('tables.schema')}</dt><dd className="text-white">{notRecorded(detail.schemaVersion, t)}</dd>
          </dl>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => onMove(index - 1)} disabled={index === 0} className="glass-button px-3 py-2 flex items-center gap-1 text-xs disabled:opacity-30" aria-label={t('tables.previousAria')}>
            <ChevronLeft className="w-4 h-4" /> {t('tables.previous')}
          </button>
          <button type="button" onClick={() => onMove(index + 1)} disabled={index === count - 1} className="glass-button px-3 py-2 flex items-center gap-1 text-xs disabled:opacity-30" aria-label={t('tables.nextAria')}>
            {t('tables.next')} <ChevronRight className="w-4 h-4" />
          </button>
          <button type="button" onClick={onClose} className="glass-button px-3 py-2 flex items-center gap-1 text-xs" aria-label={t('tables.closeAria')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      {detail.functions.length === 0 ? (
        <p className="text-xs text-[#00ff9d]/60 uppercase">{t('tables.noFunctionsSnapshot')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse font-mono">
            <thead>
              <tr className="border-b border-[#00ff9d]/20">
                <th className={th} scope="col">{t('tables.function')}</th>
                {COLUMNS.map(c => <th key={c.key} className={`${th} text-right`} scope="col">{t(`metric.${c.key}`)}</th>)}
                <th className={`${th} text-right`} scope="col">{t('tables.ofNetworkCap')}</th>
              </tr>
            </thead>
            <tbody>
              {detail.functions.map(({ name, row }) => (
                <tr key={name} className="border-b border-[#00ff9d]/10">
                  <th className={`${td} text-left text-[#00ff9d] font-bold`} scope="row">{name}</th>
                  {row.present ? (
                    <>
                      {COLUMNS.map(c => <MetricCell key={c.key} row={row} metric={c.key} format={formats[c.key]} mode="percent" />)}
                      <td className={`${td} text-right tabular-nums text-[#00ff9d]/70`}>{formatCap(row.pctOfNetworkCap, t)}</td>
                    </>
                  ) : (
                    <td className={`${td} text-[#ff0080] uppercase`} colSpan={COLUMNS.length + 1}>{t('tables.repeatedNote')}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export const FunctionsTable = memo(FunctionsTableView);
export const FunctionHistoryTable = memo(FunctionHistoryTableView);
