import { memo, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, Ref, SyntheticEvent } from 'react';
import { heatMapRows } from '../metrics';
import type { HeatCell, HeatRow, MetricKey } from '../metrics';
import type { Snapshot } from '../api';

// The same metrics and labels as the Functions table.
const METRICS: { key: MetricKey; label: string }[] = [
  { key: 'cpu_instructions', label: 'CPU instructions' },
  { key: 'read_bytes', label: 'Read bytes' },
  { key: 'write_bytes', label: 'Write bytes' },
  { key: 'read_entries', label: 'All entries' },
  { key: 'write_entries', label: 'Read-write entries' },
];

// A change above the regression limit gets a ring as well as colour. Default 10% (#117).
const LARGE = 10;
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function changeText(pct: number): string {
  const rounded = Math.round(pct * 10) / 10;
  if (pct === 0) return 'no change';
  if (rounded === 0) return `${pct > 0 ? '+' : '-'}less than 0.1%`;
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function cellText(cell: HeatCell): string {
  switch (cell.kind) {
    case 'absent':
      return 'not in this snapshot';
    case 'unknown':
      return 'not reported';
    case 'first':
      return `${integer.format(cell.value ?? 0)}, no earlier value to compare`;
    case 'change':
      return `${integer.format(cell.value ?? 0)}, ${changeText(cell.changePct ?? 0)} since the previous measurement`;
  }
}

// Colour shows direction and size; the glyph, pattern and ring carry the same without colour.
function cellLook(cell: HeatCell, limitPct = LARGE): { className: string; glyph: string } {
  if (cell.kind === 'absent') return { className: '', glyph: '·' };
  if (cell.kind === 'unknown') return { className: 'bg-[repeating-linear-gradient(45deg,rgba(0,255,157,0.35)_0_2px,transparent_2px_5px)] text-[#00ff9d]/80', glyph: '?' };
  if (cell.kind === 'first') return { className: 'bg-[#00ff9d]/10 text-[#00ff9d]/70', glyph: '○' };
  const pct = cell.changePct ?? 0;
  if (pct === 0) return { className: 'bg-[#00ff9d]/10', glyph: '' };
  const size = Math.abs(pct);
  const strength = size > limitPct ? 'font-bold ring-1 ring-inset ring-white' : '';
  if (pct > 0) {
    const shade = size > limitPct ? 'bg-[#ff0080]' : size > 1 ? 'bg-[#ff0080]/60' : 'bg-[#ff0080]/30';
    return { className: `${shade} ${strength} text-white`, glyph: '▲' };
  }
  const shade = size > limitPct ? 'bg-[#00b3ff]' : size > 1 ? 'bg-[#00b3ff]/60' : 'bg-[#00b3ff]/30';
  return { className: `${shade} ${strength} text-white`, glyph: '▼' };
}

function commitLabel(snapshot: Snapshot): string {
  return snapshot.commit_sha === '' ? 'no commit' : snapshot.commit_sha.substring(0, 7);
}

function timeLabel(snapshot: Snapshot): string {
  const time = Date.parse(snapshot.generated_at);
  return Number.isNaN(time) ? 'time not recorded' : new Date(time).toLocaleString();
}

function legendFor(limitPct: number): { cell: HeatCell; text: string }[] {
  return [
    { cell: { kind: 'change', value: 1, changePct: limitPct + 2 }, text: `rose more than ${limitPct}%` },
    { cell: { kind: 'change', value: 1, changePct: Math.max(1, limitPct / 2) }, text: 'rose' },
    { cell: { kind: 'change', value: 1, changePct: -5 }, text: 'fell' },
    { cell: { kind: 'change', value: 1, changePct: 0 }, text: 'no change' },
    { cell: { kind: 'first', value: 1, changePct: null }, text: 'nothing earlier to compare' },
    { cell: { kind: 'unknown', value: null, changePct: null }, text: 'not reported' },
    { cell: { kind: 'absent', value: null, changePct: null }, text: 'not in the snapshot' },
  ];
}

const cellBox = 'w-5 h-5 min-w-5 p-0 text-center align-middle text-[9px] leading-5 border border-black/60';

// One row of cells. Memoised, so moving focus re-renders only the rows it leaves and enters.
const HeatRowView = memo(function HeatRowView({ row, r, commits, activeCol, limitPct }: { row: HeatRow; r: number; commits: string[]; activeCol: number; limitPct: number }) {
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-10 bg-[#030303] px-2 text-left text-xs font-normal text-[#00ff9d] whitespace-nowrap">
        {row.name}
      </th>
      {row.cells.map((cell, c) => {
        const look = cellLook(cell, limitPct);
        return (
          <td
            key={c}
            role="gridcell"
            data-cell={`${r}:${c}`}
            tabIndex={c === activeCol ? 0 : -1}
            aria-label={`${commits[c]}: ${cellText(cell)}`}
            className={`${cellBox} ${look.className} cursor-pointer outline-none focus:ring-2 focus:ring-[#00ff9d] focus:ring-inset`}
          >
            <span aria-hidden="true">{look.glyph}</span>
          </td>
        );
      })}
    </tr>
  );
});

// The line that reads out the cell pointed at or focused. It keeps its own state, so pointing
// re-renders only this line, not the grid.
interface ReadoutHandle {
  show: (text: string | null) => void;
}

function Readout({ ref }: { ref: Ref<ReadoutHandle> }) {
  const [text, setText] = useState<string | null>(null);
  useImperativeHandle(ref, () => ({ show: setText }), []);
  return (
    <p className="text-xs text-white min-h-5 mb-2 font-mono" role="status" aria-label="Selected cell">
      {text ?? 'Point at or move to a cell to read it.'}
    </p>
  );
}

interface HeatMapProps {
  snapshots: Snapshot[];
  names: string[];
  // The section of the history shown, as the history range sets it.
  startIndex: number;
  endIndex: number;
  onSelect: (name: string) => void;
  // The regression limit in use; defaults to 10%.
  regressionLimitPct?: number;
}

export default function HeatMap({ snapshots, names, startIndex, endIndex, onSelect, regressionLimitPct = LARGE }: HeatMapProps) {
  const [metric, setMetric] = useState<MetricKey>('cpu_instructions');
  const [active, setActive] = useState({ row: 0, col: Number.MAX_SAFE_INTEGER });
  const readout = useRef<ReadoutHandle>(null);
  const grid = useRef<HTMLTableElement>(null);
  const label = METRICS.find(m => m.key === metric)?.label ?? metric;

  // Changes are worked out over the whole history, so the first column shown still compares with
  // the measurement before it; then only the columns in the range are kept.
  const rows = useMemo(
    () => heatMapRows(snapshots, names, metric).map(r => ({ ...r, cells: r.cells.slice(startIndex, endIndex + 1) })),
    [snapshots, names, metric, startIndex, endIndex]
  );
  const columns = useMemo(() => snapshots.slice(startIndex, endIndex + 1), [snapshots, startIndex, endIndex]);
  const commits = useMemo(() => columns.map(commitLabel), [columns]);
  const lastCol = columns.length - 1;
  // The cell that takes focus: the newest commit of the first function until another is chosen.
  const at = { row: Math.min(active.row, rows.length - 1), col: Math.min(active.col, lastCol) };

  const describe = (row: number, col: number) =>
    `${rows[row].name} at ${commitLabel(columns[col])}, ${timeLabel(columns[col])}: ${label} ${cellText(rows[row].cells[col])}`;

  const moveTo = (row: number, col: number) => {
    const next = { row: Math.max(0, Math.min(rows.length - 1, row)), col: Math.max(0, Math.min(lastCol, col)) };
    setActive(next);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${next.row}:${next.col}"]`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const moves: Record<string, [number, number]> = {
      ArrowRight: [at.row, at.col + 1],
      ArrowLeft: [at.row, at.col - 1],
      ArrowDown: [at.row + 1, at.col],
      ArrowUp: [at.row - 1, at.col],
      Home: [at.row, 0],
      End: [at.row, lastCol],
      PageUp: [0, at.col],
      PageDown: [rows.length - 1, at.col],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      moveTo(move[0], move[1]);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(rows[at.row].name);
    }
  };

  // The cell an event came from, as [row, col].
  const cellOf = (event: SyntheticEvent): [number, number] | null => {
    const at = (event.target as HTMLElement).closest<HTMLElement>('[data-cell]')?.dataset.cell;
    if (!at) return null;
    const [row, col] = at.split(':').map(Number);
    return [row, col];
  };

  if (rows.length === 0 || columns.length === 0) return null;

  return (
    <section className="p-6 bg-black/40 border-t border-[#00ff9d]/20" aria-label="Heat map">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-4">
        <div>
          <h3 className="text-sm text-[#00ff9d] font-bold uppercase tracking-widest">Heat map</h3>
          <p className="text-[10px] text-[#00ff9d]/60 mt-1 max-w-xl" id="heat-map-hint">
            Each cell is a function at one commit: how the metric changed since that function's previous measurement.
            Point at a cell or move with the arrow keys to read it; choose it (click or Enter) to open the function's
            history. Columns follow the history range.
          </p>
        </div>
        <div>
          <label htmlFor="heat-map-metric" className="block text-xs text-[#00ff9d] font-bold uppercase tracking-widest mb-1">
            Metric
          </label>
          <select
            id="heat-map-metric"
            value={metric}
            onChange={event => setMetric(METRICS.find(m => m.key === event.target.value)?.key ?? 'cpu_instructions')}
            className="glass-input text-[#00ff9d] text-xs block w-full sm:w-48 p-2 outline-none cursor-pointer font-mono"
          >
            {METRICS.map(m => <option key={m.key} value={m.key} className="bg-[#030303]">{m.label}</option>)}
          </select>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 mb-3 text-[10px] text-[#00ff9d]/70" aria-label="Heat map key">
        {legendFor(regressionLimitPct).map(({ cell, text }) => {
          const look = cellLook(cell, regressionLimitPct);
          return (
            <li key={text} className="flex items-center gap-1">
              <span className={`inline-block ${cellBox} ${look.className}`} aria-hidden="true">{look.glyph}</span>
              {text}
            </li>
          );
        })}
      </ul>

      <Readout ref={readout} />

      <div className="overflow-auto max-h-[70vh] border border-[#00ff9d]/20">
        <table
          ref={grid}
          role="grid"
          aria-label={`${label} change by function and commit`}
          aria-describedby="heat-map-hint"
          aria-rowcount={rows.length + 1}
          aria-colcount={columns.length + 1}
          className="border-collapse font-mono"
          onKeyDown={onKeyDown}
          onMouseOver={event => {
            const cell = cellOf(event);
            if (cell) readout.current?.show(describe(cell[0], cell[1]));
          }}
          onMouseLeave={() => readout.current?.show(null)}
          onFocus={event => {
            const cell = cellOf(event);
            if (!cell) return;
            if (cell[0] !== at.row || cell[1] !== at.col) setActive({ row: cell[0], col: cell[1] });
            readout.current?.show(describe(cell[0], cell[1]));
          }}
          onClick={event => {
            const cell = cellOf(event);
            if (cell) onSelect(rows[cell[0]].name);
          }}
        >
          <thead>
            <tr>
              <th scope="col" className="sticky top-0 left-0 z-20 bg-[#030303] px-2 text-left text-[10px] text-[#00ff9d]/70 uppercase">
                Function
              </th>
              {columns.map((snapshot, col) => (
                <th
                  key={`${col}:${snapshot.commit_sha}`}
                  scope="col"
                  aria-label={`${commitLabel(snapshot)}, ${timeLabel(snapshot)}`}
                  className="sticky top-0 z-10 bg-[#030303] w-5 min-w-5 h-16 p-0 align-bottom text-[9px] font-normal text-[#00ff9d]/60"
                >
                  <span className="inline-block [writing-mode:vertical-rl] rotate-180 pb-1">{commits[col]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <HeatRowView key={row.name} row={row} r={r} commits={commits} activeCol={r === at.row ? at.col : -1} limitPct={regressionLimitPct} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
