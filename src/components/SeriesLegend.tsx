import type { MetricSeries } from './MetricChart';

interface SeriesLegendProps {
  title: string;
  series: MetricSeries[];
  // Keys of the lines that are hidden. At least one line is always left visible.
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onOnly: (key: string) => void;
  onShowAll: () => void;
  // Said when the last visible line cannot be hidden.
  refused: boolean;
}

// The chart's legend as real buttons: choosing an entry hides or shows its line. The state is
// said in words ("hidden", struck-through name, a faded sample) as well as in aria-pressed, so
// it does not depend on colour.
function SeriesLegend({ title, series, hidden, onToggle, onOnly, onShowAll, refused }: SeriesLegendProps) {
  const visibleCount = series.filter(s => !hidden.has(s.key)).length;
  return (
    <div role="group" aria-label={`${title} lines`} className="pt-6 flex flex-wrap justify-center gap-x-6 gap-y-3 text-xs font-mono">
      {series.map(s => {
        const shown = !hidden.has(s.key);
        const last = shown && visibleCount === 1;
        const alone = last && series.length > 1;
        return (
          <span key={s.key} className="inline-flex items-center gap-2">
            <button
              type="button"
              aria-pressed={shown}
              aria-disabled={last || undefined}
              title={last ? 'At least one line has to stay visible' : shown ? `Hide ${s.name}` : `Show ${s.name}`}
              onClick={() => onToggle(s.key)}
              className={`inline-flex items-center gap-2 px-2 py-1 border ${shown ? 'border-[#00ff9d]/40 text-[#00ff9d]' : 'border-dashed border-[#00ff9d]/40 text-[#00ff9d]/60'} ${last ? 'cursor-not-allowed' : 'hover:border-[#00ff9d]'}`}
            >
              <svg width="24" height="8" aria-hidden="true" className="shrink-0">
                <line x1="0" y1="4" x2="24" y2="4" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} opacity={shown ? 1 : 0.3} />
              </svg>
              <span className={shown ? '' : 'line-through'}>{s.name}</span>
              {!shown && <span aria-hidden="true" className="text-[10px] uppercase">(hidden)</span>}
            </button>
            <button
              type="button"
              aria-label={alone ? 'Show all lines' : `Show only ${s.name}`}
              onClick={() => (alone ? onShowAll() : onOnly(s.key))}
              className="px-1 text-[10px] uppercase text-[#00ff9d]/70 underline hover:text-white"
            >
              {alone ? 'all' : 'only'}
            </button>
          </span>
        );
      })}
      <p role="status" className="w-full text-center text-[10px] uppercase text-[#00ff9d]/70">
        {refused ? 'At least one line has to stay visible.' : visibleCount < series.length ? `Showing ${visibleCount} of ${series.length} lines.` : ''}
      </p>
    </div>
  );
}

export default SeriesLegend;
