import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import type { Snapshot } from '../api';
import { compareSnapshots } from '../metrics';
import type { MetricKey } from '../metrics';

const COLUMNS: { key: MetricKey; label: string }[] = [
  { key: 'cpu_instructions', label: 'CPU instructions' },
  { key: 'read_bytes', label: 'Read bytes' },
  { key: 'write_bytes', label: 'Write bytes' },
  { key: 'read_entries', label: 'All entries' },
  { key: 'write_entries', label: 'Read-write entries' },
];

const integer = new Intl.NumberFormat('en-US');

function shortCommit(snapshot: Snapshot): string {
  return snapshot.commit_sha === '' ? 'not recorded' : snapshot.commit_sha.substring(0, 7);
}

function dateOf(snapshot: Snapshot): string {
  if (snapshot.generated_at === '') return 'no date';
  const time = Date.parse(snapshot.generated_at);
  return Number.isNaN(time) ? 'no date' : new Date(time).toLocaleDateString();
}

function snapshotLabel(snapshot: Snapshot): string {
  return `${shortCommit(snapshot)} — ${dateOf(snapshot)}`;
}

function valueText(value: number | null): string {
  return value === null ? 'not reported' : integer.format(value);
}

function deltaText(delta: number | null): string {
  if (delta === null) return 'not reported';
  if (delta === 0) return '±0';
  return `${delta > 0 ? '+' : ''}${integer.format(delta)}`;
}

function percentText(change: number | null): string {
  if (change === null) return 'not reported';
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return '±0%';
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

const th = 'px-4 py-3 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70 whitespace-nowrap';
const td = 'px-4 py-3 text-xs whitespace-nowrap';

// Two snapshots side by side: every function and metric with its value in each, the absolute
// change and the percentage change. The comparison is between the two chosen snapshots only;
// the charts and tables above keep the whole history.
function SnapshotCompare({ snapshots }: { snapshots: Snapshot[] }) {
  const lastIndex = snapshots.length - 1;
  // null until picked, so a new history starts again at its oldest and newest snapshots.
  const [fromChoice, setFromChoice] = useState<number | null>(null);
  const [toChoice, setToChoice] = useState<number | null>(null);
  const from = fromChoice === null ? 0 : Math.min(fromChoice, lastIndex);
  const to = toChoice === null ? lastIndex : Math.min(toChoice, lastIndex);
  const comparisons = useMemo(
    () => compareSnapshots(snapshots[from], snapshots[to]),
    [snapshots, from, to],
  );

  return (
    <section className="glass-panel p-6 mt-8 font-mono" aria-label="Compare snapshots">
      <h2 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-1 flex items-center gap-2">
        <ArrowLeftRight className="w-4 h-4" /> Compare snapshots
      </h2>
      <p className="text-[10px] text-[#00ff9d]/50 uppercase mb-4">
        Pick two snapshots from this history to see what changed for every function and metric.
      </p>

      <div className="flex flex-col sm:flex-row gap-4 mb-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="compare-from" className="text-xs text-[#00ff9d] font-bold uppercase tracking-widest">
            From
          </label>
          <select
            id="compare-from"
            value={from}
            onChange={event => setFromChoice(Number(event.target.value))}
            className="glass-input text-[#00ff9d] text-xs p-2 outline-none cursor-pointer font-mono"
          >
            {snapshots.map((snapshot, index) => (
              <option key={index} value={index} className="bg-[#030303]">
                {snapshotLabel(snapshot)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="compare-to" className="text-xs text-[#00ff9d] font-bold uppercase tracking-widest">
            To
          </label>
          <select
            id="compare-to"
            value={to}
            onChange={event => setToChoice(Number(event.target.value))}
            className="glass-input text-[#00ff9d] text-xs p-2 outline-none cursor-pointer font-mono"
          >
            {snapshots.map((snapshot, index) => (
              <option key={index} value={index} className="bg-[#030303]">
                {snapshotLabel(snapshot)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p role="note" aria-label="Compare direction" className="text-[10px] text-[#00ff9d]/60 uppercase mb-4 leading-relaxed">
        A From snapshot later than To shows negative changes. Values from a snapshot that repeats a function name say
        &quot;not measured&quot; and have no change; missing or null values say &quot;not reported&quot; and never count as 0.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono">
          <caption className="sr-only">
            Changes from {snapshotLabel(snapshots[from])} to {snapshotLabel(snapshots[to])}
          </caption>
          <thead>
            <tr className="border-b border-[#00ff9d]/20">
              <th className={th} scope="col">Function</th>
              <th className={th} scope="col">Metric</th>
              <th className={`${th} text-right`} scope="col">From</th>
              <th className={`${th} text-right`} scope="col">To</th>
              <th className={`${th} text-right`} scope="col">Change</th>
              <th className={`${th} text-right`} scope="col">% change</th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map(comparison => (
              COLUMNS.map((column, columnIndex) => {
                const metric = comparison.metrics[column.key];
                return (
                  <tr key={`${comparison.name}-${column.key}`} className="border-b border-[#00ff9d]/10">
                    {columnIndex === 0 && (
                      <th className={`${td} text-left text-[#00ff9d] font-bold align-top`} scope="rowgroup" rowSpan={COLUMNS.length}>
                        {comparison.name}
                        {comparison.presence !== 'both' && (
                          <span className="ml-2 text-[10px] uppercase text-[#ff0080]">{comparison.presence}</span>
                        )}
                      </th>
                    )}
                    <td className={`${td} text-[#00ff9d]/70`}>{column.label}</td>
                    <td className={`${td} text-right ${metric.from === null ? 'text-[#00ff9d]/40' : 'text-white'}`}>
                      {comparison.fromRepeated ? 'not measured' : valueText(metric.from)}
                    </td>
                    <td className={`${td} text-right ${metric.to === null ? 'text-[#00ff9d]/40' : 'text-white'}`}>
                      {comparison.toRepeated ? 'not measured' : valueText(metric.to)}
                    </td>
                    <td className={`${td} text-right ${metric.delta === null ? 'text-[#00ff9d]/40' : 'text-white'}`}>
                      {deltaText(metric.delta)}
                    </td>
                    <td className={`${td} text-right ${metric.pctChange === null ? 'text-[#00ff9d]/40' : 'text-white'}`}>
                      {percentText(metric.pctChange)}
                    </td>
                  </tr>
                );
              })
            ))}
          </tbody>
        </table>
        {comparisons.length === 0 && (
          <p className="text-xs text-[#00ff9d]/60 mt-2">Neither snapshot lists any functions.</p>
        )}
      </div>
    </section>
  );
}

export default SnapshotCompare;
