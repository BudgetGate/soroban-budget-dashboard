import { memo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import type { RelativeBase, SeriesRow } from '../metrics';

export interface MetricSeries {
  key: string;
  name: string;
  color: string;
  // A dash pattern (SVG stroke-dasharray) tells the series apart without relying on color.
  dash?: string;
  // A dot shape tells the series apart without relying on color.
  dotShape?: 'circle' | 'square' | 'diamond' | 'triangle';
}

interface MetricChartProps {
  title: string;
  unit: string;
  data: SeriesRow[];
  series: MetricSeries[];
  // Set in the relative view: data holds percent change, measured from each series' base.
  bases?: Record<string, RelativeBase>;
  // Fit the vertical axis to the data instead of starting it at 0, for a section of the history.
  fitAxis?: boolean;
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat('en', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });

function percent(value: number): string {
  return `${signed.format(value)}%`;
}

function gapCount(data: SeriesRow[], key: string): number {
  let gaps = 0;
  for (const point of data) {
    if (typeof point[key] !== 'number') gaps += 1;
  }
  return gaps;
}

// A short description of each series for screen readers, since the chart itself is an image.
function textAlternative(data: SeriesRow[], s: MetricSeries, unit: string, bases?: Record<string, RelativeBase>): string {
  const known = data.filter(point => typeof point[s.key] === 'number');
  const gaps = gapCount(data, s.key);
  const base = bases?.[s.key];
  if (base?.status === 'zero') {
    const gapText = gaps > 0 ? ` ${gaps} of ${data.length} snapshots not measured.` : '';
    return `${s.name}: every known value is 0, so no percent change can be shown.${gapText}`;
  }
  if (known.length === 0) return `${s.name}: not reported.`;
  const first = known[0];
  const last = known[known.length - 1];
  const gapText = gaps > 0 ? ` ${gaps} of ${data.length} snapshots not measured;` : '';
  if (base?.status === 'ok') {
    return `${s.name}: ${data.length} snapshots,${gapText} latest ${percent(last[s.key] as number)} at ${last.commit} since ${base.commit}.`;
  }
  return `${s.name}: ${data.length} snapshots,${gapText} first ${(first[s.key] as number).toLocaleString()} ${unit} at ${first.commit}, latest ${(last[s.key] as number).toLocaleString()} ${unit} at ${last.commit}.`;
}

interface DotProps {
  cx?: number;
  cy?: number;
  stroke?: string;
}

function renderDot(shape: MetricSeries['dotShape'], hollow: boolean, props: DotProps) {
  const cx = props.cx ?? 0;
  const cy = props.cy ?? 0;
  const color = props.stroke ?? 'currentColor';
  const fill = hollow ? '#030303' : color;
  const common = { fill, stroke: color, strokeWidth: 1.5 };
  if (shape === 'square') return <rect x={cx - 3.5} y={cy - 3.5} width={7} height={7} {...common} />;
  if (shape === 'diamond') return <polygon points={`${cx},${cy - 4.5} ${cx + 4.5},${cy} ${cx},${cy + 4.5} ${cx - 4.5},${cy}`} {...common} />;
  if (shape === 'triangle') return <polygon points={`${cx},${cy - 4.5} ${cx + 4.5},${cy + 3.5} ${cx - 4.5},${cy + 3.5}`} {...common} />;
  return <circle cx={cx} cy={cy} r={3.5} {...common} />;
}

function MetricChart({ title, unit, data, series, bases, fitAxis }: MetricChartProps) {
  const relative = bases !== undefined;
  const reported = relative
    ? series.some(s => bases[s.key]?.status !== 'unreported')
    : data.some(point => series.some(s => typeof point[s.key] === 'number'));
  const axisUnit = relative ? '% change' : unit;
  const notes = relative
    ? series.flatMap(s => {
        const base = bases[s.key];
        if (base?.status === 'ok' && base.shifted) return [`${s.name} is measured from ${base.commit}, its first known non-zero value in this range.`];
        if (base?.status === 'zero') return [`${s.name} is 0 at every known point, so it has no percent change.`];
        return [];
      })
    : [];
  const gapNotes = series.flatMap(s => {
    const gaps = gapCount(data, s.key);
    if (gaps === 0 || gaps === data.length) return [];
    return [`${s.name}: ${gaps} of ${data.length} snapshots not measured.`];
  });

  return (
    <section className="p-6 bg-black/40 border-t border-[color:var(--border)]" aria-label={title}>
      <h3 className="text-sm font-bold text-[color:var(--green)] uppercase tracking-widest mb-4">
        {title}{' '}
        <span className="text-[color:var(--muted)] font-normal">
          ({relative ? `% change since ${data[0]?.commit ?? 'the first snapshot'}` : unit})
        </span>
      </h3>
      {reported ? (
        <>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="2 2" stroke="var(--grid)" vertical={false} />
                <XAxis
                  dataKey="commit"
                  stroke="var(--green)"
                  tick={{ fill: 'var(--green)', fontSize: 10, fontFamily: 'monospace' }}
                  tickMargin={12}
                  axisLine={{ stroke: 'var(--green)', strokeOpacity: 0.4 }}
                  tickLine={false}
                />
                <YAxis
                  stroke="var(--green)"
                  tick={{ fill: 'var(--green)', fontSize: 10, fontFamily: 'monospace' }}
                  tickFormatter={(value: number) => (relative ? percent(value) : compact.format(value))}
                  axisLine={{ stroke: 'var(--green)', strokeOpacity: 0.4 }}
                  tickLine={false}
                  tickMargin={12}
                  allowDecimals={relative}
                  domain={fitAxis || relative ? ['auto', 'auto'] : undefined}
                  label={{ value: axisUnit, angle: -90, position: 'insideLeft', fill: 'var(--green)', fontSize: 10, fontFamily: 'monospace' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(3, 3, 3, 0.95)',
                    border: '1px solid var(--green)',
                    borderRadius: '0px',
                    padding: '12px',
                    fontFamily: 'monospace'
                  }}
                  itemStyle={{ color: '#ffffff', padding: '4px 0', fontSize: '12px' }}
                  labelStyle={{ color: 'var(--green)', marginBottom: '8px', fontWeight: 'bold', fontSize: '12px' }}
                  formatter={(value) => {
                    const n = Number(value);
                    if (!relative) return `${n.toLocaleString()} ${unit}`;
                    return n === 0 ? '0% (no change)' : percent(n);
                  }}
                  cursor={{ stroke: 'rgba(0,255,157,0.5)', strokeWidth: 1, strokeDasharray: '4 4' }}
                />
                {relative && (
                  <ReferenceLine
                    y={0}
                    stroke="#ffffff"
                    strokeOpacity={0.7}
                    strokeDasharray="2 4"
                    label={{ value: '0% no change', position: 'insideTopRight', fill: '#ffffff', fontSize: 10, fontFamily: 'monospace' }}
                  />
                )}
                {series.length > 1 && (
                  <Legend
                    wrapperStyle={{ paddingTop: '24px', fontFamily: 'monospace', fontSize: '12px' }}
                    iconType="plainline"
                  />
                )}
                {series.map((s, i) => {
                  const dotShape = s.dotShape ?? (i === 0 ? 'circle' : 'square');
                  return (
                    <Line
                      key={s.key}
                      type="step"
                      dataKey={s.key}
                      name={s.name}
                      stroke={s.color}
                      strokeWidth={2}
                      strokeDasharray={s.dash}
                      dot={(props: DotProps) => renderDot(dotShape, i > 0, props)}
                      activeDot={(props: DotProps) => renderDot(dotShape, false, props)}
                      connectNulls={false}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {gapNotes.map(note => (
            <p key={note} role="note" className="text-[10px] text-[color:var(--muted)] uppercase mt-2">{note}</p>
          ))}
          {notes.map(note => (
            <p key={note} className="text-[10px] text-[color:var(--muted)] uppercase mt-2">{note}</p>
          ))}
          <ul className="sr-only" aria-label={`${title} summary`}>
            {series.map(s => <li key={s.key}>{textAlternative(data, s, unit, bases)}</li>)}
          </ul>
        </>
      ) : (
        <p className="text-xs text-[color:var(--muted)] uppercase">Not reported in these snapshots.</p>
      )}
    </section>
  );
}

export default memo(MetricChart);
