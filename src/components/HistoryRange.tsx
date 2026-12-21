import { memo } from 'react';
import { LineChart, Line, Brush, ResponsiveContainer, XAxis } from 'recharts';
import type { ChartPoint } from '../metrics';
import { useI18n } from '../i18n';

export interface IndexRange {
  startIndex: number;
  endIndex: number;
}

interface HistoryRangeProps {
  data: ChartPoint[];
  range: IndexRange;
  onChange: (range: IndexRange | null) => void;
}

// Chooses the section of the history the charts show. The handles are sliders: drag them,
// or focus one and use the arrow keys; drag the band between them to move the section.
function HistoryRange({ data, range, onChange }: HistoryRangeProps) {
  const { t } = useI18n();
  const whole = range.startIndex === 0 && range.endIndex === data.length - 1;
  const count = range.endIndex - range.startIndex + 1;

  return (
    <section data-print="hide" className="p-6 border-b border-accent/20" aria-label={t('range.aria')}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <p className="text-xs text-accent uppercase" role="status" aria-label={t('range.visibleAria')}>
          {whole
            ? t('range.all', { count: data.length })
            : t('range.some', { count, total: data.length, from: data[range.startIndex].commit, to: data[range.endIndex].commit })}
        </p>
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={whole}
          className="glass-button px-4 py-2 text-xs uppercase disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {t('range.whole')}
        </button>
      </div>
      <div className="h-[70px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 0, right: 70, left: 70, bottom: 0 }}>
            <XAxis dataKey="commit" hide />
            <Brush
              dataKey="commit"
              height={60}
              stroke="var(--accent)"
              fill="var(--surface)"
              travellerWidth={12}
              startIndex={range.startIndex}
              endIndex={range.endIndex}
              onChange={({ startIndex, endIndex }) => {
                if (startIndex !== undefined && endIndex !== undefined) onChange({ startIndex, endIndex });
              }}
            >
              <LineChart data={data}>
                <Line type="step" dataKey="cpu_instructions" stroke="var(--accent)" strokeOpacity={0.5} dot={false} isAnimationActive={false} />
              </LineChart>
            </Brush>
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[10px] text-accent/60 uppercase mt-3">
        {t('range.note')}
      </p>
    </section>
  );
}

export default memo(HistoryRange);
