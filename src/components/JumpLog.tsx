import { memo, useState, useMemo } from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import type { CostJump, MetricKey } from '../metrics';

const METRIC_LABELS: Record<MetricKey, string> = {
  cpu_instructions: 'CPU instructions',
  read_bytes: 'Read bytes',
  write_bytes: 'Write bytes',
  read_entries: 'All entries',
  write_entries: 'Read-write entries',
};

const PAGE_LIMIT = 10;
const integer = new Intl.NumberFormat('en-US');
const oneDecimal = (n: number) => String(Math.round(n * 10) / 10);

interface JumpLogProps {
  jumps: CostJump[];
  limitPct: number;
  onSelectJump: (fnName: string, commit: string) => void;
}

function JumpLog({ jumps, limitPct, onSelectJump }: JumpLogProps) {
  const [sortBy, setSortBy] = useState<'date' | 'size'>('date');
  const [showAll, setShowAll] = useState(false);

  const sorted = useMemo(() => {
    if (sortBy === 'date') return jumps;
    return [...jumps].sort((a, b) => b.changePct - a.changePct);
  }, [jumps, sortBy]);

  const visible = showAll ? sorted : sorted.slice(0, PAGE_LIMIT);
  const hasMore = sorted.length > PAGE_LIMIT;

  return (
    <section
      aria-label="Past cost jumps"
      className="glass-panel p-6 mb-8 font-mono border border-[#00ff9d]/30"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 text-[#00ff9d]">
          {jumps.length > 0 ? <ArrowUpRight className="w-5 h-5 text-[#ff0080]" /> : <CheckCircle2 className="w-5 h-5" />}
          <h2 className="text-sm font-bold tracking-widest uppercase">
            Past cost jumps ({jumps.length})
          </h2>
        </div>

        {jumps.length > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#00ff9d]/60 uppercase text-[10px] tracking-widest">Sort by:</span>
            <button
              type="button"
              onClick={() => setSortBy('date')}
              aria-pressed={sortBy === 'date'}
              className={`px-2.5 py-1 border text-[10px] uppercase tracking-wider ${
                sortBy === 'date'
                  ? 'border-[#00ff9d] text-[#00ff9d] bg-[#00ff9d]/10'
                  : 'border-[#00ff9d]/20 text-[#00ff9d]/60 hover:text-[#00ff9d]'
              }`}
            >
              Date
            </button>
            <button
              type="button"
              onClick={() => setSortBy('size')}
              aria-pressed={sortBy === 'size'}
              className={`px-2.5 py-1 border text-[10px] uppercase tracking-wider ${
                sortBy === 'size'
                  ? 'border-[#00ff9d] text-[#00ff9d] bg-[#00ff9d]/10'
                  : 'border-[#00ff9d]/20 text-[#00ff9d]/60 hover:text-[#00ff9d]'
              }`}
            >
              Size
            </button>
          </div>
        )}
      </div>

      {jumps.length === 0 ? (
        <p className="text-xs text-[#00ff9d]/80">
          No cost jumps above {limitPct}% in this history.
        </p>
      ) : (
        <>
          <ul className="space-y-2">
            {visible.map(jump => (
              <li
                key={jump.id}
                className="text-xs border-l-2 border-[#ff0080] pl-3 py-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#00ff9d]/5"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectJump(jump.fnName, jump.commit)}
                      className="text-[#00ff9d] font-bold hover:underline"
                      aria-label={`Open ${jump.fnName} history at ${jump.commit || 'commit'}`}
                    >
                      {jump.fnName}
                    </button>
                    <span className="text-white">{METRIC_LABELS[jump.metric]}</span>
                    <span className="text-[#ff0080] font-bold">+{oneDecimal(jump.changePct)}%</span>
                    {jump.undone && (
                      <span className="px-1.5 py-0.5 text-[10px] uppercase border border-[#00ff9d]/40 text-[#00ff9d] bg-[#00ff9d]/10">
                        Undone
                      </span>
                    )}
                  </div>
                  <p className="text-[#00ff9d]/60">
                    {integer.format(jump.oldValue)} → {integer.format(jump.newValue)}
                  </p>
                </div>
                <div className="text-[11px] text-[#00ff9d]/60 sm:text-right shrink-0">
                  <span className="text-[#00ff9d] font-bold">{jump.commit || 'not recorded'}</span>
                  {' · '}
                  <span>{jump.generatedAt ? new Date(jump.generatedAt).toLocaleString() : 'not recorded'}</span>
                </div>
              </li>
            ))}
          </ul>

          {hasMore && (
            <button
              type="button"
              onClick={() => setShowAll(prev => !prev)}
              className="mt-4 glass-button px-3 py-1.5 text-xs uppercase tracking-wider"
            >
              {showAll ? `Show fewer (${PAGE_LIMIT})` : `Show all ${sorted.length} jumps`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

export default memo(JumpLog);
