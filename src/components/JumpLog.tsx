import { memo, useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import type { Snapshot } from '../api';
import { METRIC_LABELS, metricJumps, sortJumps } from '../metrics';
import type { JumpSort } from '../metrics';
import { Time } from './Time';

const PAGE = 20;
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });

function pctText(pct: number | null): string {
  if (pct === null) return 'rise from 0';
  const rounded = Math.round(pct * 10) / 10;
  return `+${rounded}%`;
}

interface JumpLogProps {
  snapshots: Snapshot[];
  limitPct: number;
  // Opens the function's history at the commit of the jump.
  onOpen: (name: string, commit: string) => void;
}

// Every past rise above the regression limit, not only the last two snapshots. Sorted by date
// newest first, or by size largest first; a jump later returned to its old value or below is marked.
function JumpLog({ snapshots, limitPct, onOpen }: JumpLogProps) {
  const [sortBy, setSortBy] = useState<JumpSort>('date');
  const [showAll, setShowAll] = useState(false);
  const jumps = useMemo(() => sortJumps(metricJumps(snapshots, limitPct), sortBy), [snapshots, limitPct, sortBy]);
  const shown = showAll ? jumps : jumps.slice(0, PAGE);

  return (
    <section aria-label="Cost jumps" className="glass-panel p-6 mb-8 font-mono border border-[#00ff9d]/30">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 text-[#00ff9d]">
          <TrendingUp className="w-5 h-5" />
          <h2 className="text-sm font-bold tracking-widest uppercase">Cost jumps</h2>
        </div>
        {jumps.length > 0 && (
          <div role="group" aria-label="Sort cost jumps" className="flex items-center gap-2 text-xs">
            <span className="text-[#00ff9d] font-bold uppercase tracking-widest">Sort:</span>
            <button
              type="button"
              aria-pressed={sortBy === 'date'}
              onClick={() => setSortBy('date')}
              className={`glass-button px-3 py-1 ${sortBy === 'date' ? 'bg-[#00ff9d]/20 underline' : 'opacity-70'}`}
            >
              Newest first
            </button>
            <button
              type="button"
              aria-pressed={sortBy === 'size'}
              onClick={() => setSortBy('size')}
              className={`glass-button px-3 py-1 ${sortBy === 'size' ? 'bg-[#00ff9d]/20 underline' : 'opacity-70'}`}
            >
              Largest first
            </button>
          </div>
        )}
      </div>

      <p className="text-[10px] text-[#00ff9d]/50 uppercase mb-4">
        Rises above the regression limit of {limitPct}% since the previous measurement, or any rise from 0.
      </p>

      {jumps.length === 0 ? (
        <p className="text-xs text-[#00ff9d]/80">
          {snapshots.length < 2
            ? 'At least two snapshots are needed to find cost jumps.'
            : `No metric rose above the ${limitPct}% limit in this history.`}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-mono">
              <caption className="sr-only">Past cost jumps above {limitPct}%</caption>
              <thead>
                <tr className="border-b border-[#00ff9d]/20">
                  <th scope="col" className="px-3 py-2 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70">Commit</th>
                  <th scope="col" className="px-3 py-2 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70">Date</th>
                  <th scope="col" className="px-3 py-2 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70">Function</th>
                  <th scope="col" className="px-3 py-2 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70">Metric</th>
                  <th scope="col" className="px-3 py-2 text-right text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70">Old value</th>
                  <th scope="col" className="px-3 py-2 text-right text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70">New value</th>
                  <th scope="col" className="px-3 py-2 text-left text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70">Change</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(jump => (
                  <tr key={`${jump.functionName}:${jump.metric}:${jump.commit}:${jump.generatedAt}`} className="border-b border-[#00ff9d]/10 hover:bg-[#00ff9d]/5">
                    <td className="px-3 py-2 text-xs text-white whitespace-nowrap">{jump.commit || 'not recorded'}</td>
                    <td className="px-3 py-2 text-xs text-[#00ff9d]/70 whitespace-nowrap"><Time value={jump.generatedAt} relative={false} /></td>
                    <td className="px-3 py-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpen(jump.functionName, jump.commit)}
                        className="text-[#00ff9d] font-bold hover:underline"
                        aria-label={`Show history of ${jump.functionName} at commit ${jump.commit || 'not recorded'}`}
                      >
                        {jump.functionName}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-xs text-[#00ff9d]/80 whitespace-nowrap">{METRIC_LABELS[jump.metric]}</td>
                    <td className="px-3 py-2 text-xs text-right tabular-nums text-white whitespace-nowrap">{integer.format(jump.before)}</td>
                    <td className="px-3 py-2 text-xs text-right tabular-nums text-white whitespace-nowrap">{integer.format(jump.after)}</td>
                    <td className="px-3 py-2 text-xs text-[#ff0080] whitespace-nowrap">
                      {pctText(jump.pct)}
                      {jump.undone && (
                        <span className="ml-2 text-[#00ff9d] uppercase">
                          undone at {jump.undoneCommit ?? 'not recorded'} ({jump.undoneValue === null ? 'not reported' : integer.format(jump.undoneValue)})
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {jumps.length > PAGE && !showAll && (
            <button type="button" onClick={() => setShowAll(true)} className="glass-button mt-3 px-3 py-2 text-xs uppercase">
              Show all {jumps.length} jumps
            </button>
          )}
          {jumps.length > PAGE && showAll && (
            <button type="button" onClick={() => setShowAll(false)} className="glass-button mt-3 px-3 py-2 text-xs uppercase">
              Show first {PAGE}
            </button>
          )}
        </>
      )}
    </section>
  );
}

export default memo(JumpLog);
