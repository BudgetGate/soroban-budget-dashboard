import { memo, useId, useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type { Snapshot } from '../api';
import { stackedSeries } from '../metrics';
import type { MetricKey } from '../metrics';

interface StackedChartProps {
  title: string;
  unit: string;
  metric: MetricKey;
  snapshots: Snapshot[];
}

const COLORS = ['var(--accent)', 'var(--alert)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
// Each part also gets its own texture, so the stack reads without color: solid, diagonal,
// horizontal, vertical, crossed, dotted, other diagonal, double horizontal, double vertical, grid.
// shortcut: textures repeat after ten parts (an opened 'other' with many functions); the tooltip still names each.
const TEXTURES = ['', 'M0 8L8 0', 'M0 4H8', 'M4 0V8', 'M0 8L8 0M0 0L8 8', 'M3 3h2v2h-2z', 'M0 0L8 8', 'M0 2H8M0 6H8', 'M2 0V8M6 0V8', 'M0 4H8M4 0V8'];

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const axisTick = { fill: 'var(--accent)', fontSize: 10, fontFamily: 'monospace' };

function StackedChart({ title, unit, metric, snapshots }: StackedChartProps) {
  const [openOther, setOpenOther] = useState(false);
  const { parts, rows, grouped } = useMemo(() => stackedSeries(snapshots, metric, openOther), [snapshots, metric, openOther]);
  // Pattern ids are page-wide, and useId's characters are not all valid in url(#...).
  const idPrefix = `stack-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const reported = rows.some(row => parts.some(p => typeof row[p.key] === 'number'));
  // Legend from the bottom of the stack up (largest first); tooltip from the top down, as drawn.
  const rank = (dataKey: unknown) => parts.findIndex(p => p.key === dataKey);

  return (
    <section className="p-6 bg-surface/40 border-t border-accent/20" aria-label={`${title} by function`}>
      <h3 className="text-sm font-bold text-accent uppercase tracking-widest mb-4">
        {title} by function <span className="text-dim font-normal">({unit})</span>
      </h3>
      {reported ? (
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
              <defs>
                {parts.map((part, i) => (
                  <pattern key={part.key} id={`${idPrefix}-${i}`} width="8" height="8" patternUnits="userSpaceOnUse">
                    <rect width="8" height="8" fill={COLORS[i % COLORS.length]} />
                    {i % TEXTURES.length > 0 && <path d={TEXTURES[i % TEXTURES.length]} stroke="var(--surface)" strokeWidth="1.5" fill="var(--surface)" />}
                  </pattern>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="2 2" stroke="color-mix(in_srgb,var(--accent)_10%,transparent)" vertical={false} />
              <XAxis dataKey="commit" stroke="var(--accent)" tick={axisTick} tickMargin={12} axisLine={{ stroke: 'var(--accent)', strokeOpacity: 0.3 }} tickLine={false} />
              <YAxis
                stroke="var(--accent)"
                tick={axisTick}
                tickFormatter={(value: number) => compact.format(value)}
                axisLine={{ stroke: 'var(--accent)', strokeOpacity: 0.3 }}
                tickLine={false}
                tickMargin={12}
                allowDecimals={false}
                label={{ value: unit, angle: -90, position: 'insideLeft', fill: 'var(--accent)', fontSize: 10, fontFamily: 'monospace' }}
              />
              <Tooltip
                contentStyle={{ backgroundColor: 'var(--tooltip-bg)', border: '1px solid var(--accent)', borderRadius: '0px', padding: '12px', fontFamily: 'monospace' }}
                itemStyle={{ color: 'var(--ink)', padding: '4px 0', fontSize: '12px' }}
                labelStyle={{ color: 'var(--accent)', marginBottom: '8px', fontWeight: 'bold', fontSize: '12px' }}
                formatter={(value) => `${Number(value).toLocaleString()} ${unit}`}
                cursor={{ fill: 'color-mix(in_srgb,var(--accent)_8%,transparent)' }}
                itemSorter={item => -rank(item.dataKey)}
              />
              <Legend wrapperStyle={{ paddingTop: '24px', fontFamily: 'monospace', fontSize: '12px' }} iconType="square" itemSorter={item => rank(item.dataKey)} />
              {parts.map((part, i) => (
                <Bar key={part.key} dataKey={part.key} name={part.label} stackId="total" fill={`url(#${idPrefix}-${i})`} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="text-xs text-dim uppercase">Not reported in these snapshots.</p>
      )}
      {grouped.length > 0 && (
        <p className="text-[10px] text-dim uppercase mt-4 flex flex-wrap items-center gap-3">
          <span>{openOther ? `Shown one by one: ${grouped.join(', ')}.` : `Other: ${grouped.join(', ')}.`}</span>
          <button type="button" className="glass-button px-3 py-1" aria-expanded={openOther} onClick={() => setOpenOther(open => !open)}>
            {openOther ? 'Group as other' : 'Show each one'}
          </button>
        </p>
      )}
    </section>
  );
}

export default memo(StackedChart);
