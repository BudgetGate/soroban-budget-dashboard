import { memo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import { REGRESSION_LIMIT_PCT, riseKey } from '../metrics';
import type { RelativeBase, SeriesRow } from '../metrics';

export interface MetricSeries {
  key: string;
  name: string;
  color: string;
  // A dash pattern (SVG stroke-dasharray) tells the series apart without relying on color.
  dash?: string;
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
  // Mark the points whose rise since the previous measurement is above the regression limit. The
  // rows must carry the rises (withRegressionMarks); without them nothing is marked.
  markers?: boolean;
  // The rows are the sum over all functions, so a marker refers to the sum, not to one function.
  sum?: boolean;
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat('en', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });

function percent(value: number): string {
  return `${signed.format(value)}%`;
}

function riseOf(row: SeriesRow | undefined, series: string): number | null {
  const rise = row?.[riseKey(series)];
  return typeof rise === 'number' ? rise : null;
}

const MARKER_RADIUS = 7;

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: SeriesRow;
}

// The dot of a point: a circle, or a diamond with a white outline where the metric rose above the
// limit, so the marker differs by shape and not only by color.
function pointDot(s: MetricSeries, markers: boolean, radius: number) {
  return function PointDot({ cx, cy, payload }: DotProps) {
    if (typeof cx !== 'number' || typeof cy !== 'number') return <g />;
    if (markers && riseOf(payload, s.key) !== null) {
      const r = MARKER_RADIUS + radius - 4;
      return (
        <path
          data-testid="regression-marker"
          d={`M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`}
          fill={s.color}
          stroke="#ffffff"
          strokeWidth={2}
        />
      );
    }
    return <circle cx={cx} cy={cy} r={radius} fill={s.color} />;
  };
}

// A short description of each series for screen readers, since the chart itself is an image.
function textAlternative(data: SeriesRow[], s: MetricSeries, unit: string, bases?: Record<string, RelativeBase>, markers?: boolean, sum?: boolean): string {
  return `${describe(data, s, unit, bases)}${markers ? regressionText(data, s, sum) : ''}`;
}

function regressionText(data: SeriesRow[], s: MetricSeries, sum?: boolean): string {
  const rises = data.flatMap(row => {
    const rise = riseOf(row, s.key);
    return rise === null ? [] : [`${row.commit} ${percent(rise)}`];
  });
  if (rises.length === 0) return '';
  return ` Rose by more than ${REGRESSION_LIMIT_PCT}% since the previous measurement${sum ? ' (the sum over all functions)' : ''}: ${rises.join(', ')}.`;
}

function describe(data: SeriesRow[], s: MetricSeries, unit: string, bases?: Record<string, RelativeBase>): string {
  const known = data.filter(point => typeof point[s.key] === 'number');
  const base = bases?.[s.key];
  if (base?.status === 'zero') return `${s.name}: every known value is 0, so no percent change can be shown.`;
  if (known.length === 0) return `${s.name}: not reported.`;
  const first = known[0];
  const last = known[known.length - 1];
  if (base?.status === 'ok') {
    return `${s.name}: ${percent(last[s.key] as number)} at ${last.commit} since ${base.commit}.`;
  }
  return `${s.name}: ${(first[s.key] as number).toLocaleString()} ${unit} at ${first.commit}, ${(last[s.key] as number).toLocaleString()} ${unit} at ${last.commit}.`;
}

function MetricChart({ title, unit, data, series, bases, fitAxis, markers = false, sum = false }: MetricChartProps) {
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

  const marked = markers && data.some(row => series.some(s => riseOf(row, s.key) !== null));

  return (
    <section className="p-6 bg-black/40 border-t border-[#00ff9d]/20" aria-label={title}>
      <h3 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-4">
        {title}{' '}
        <span className="text-[#00ff9d]/60 font-normal">
          ({relative ? `% change since ${data[0]?.commit ?? 'the first snapshot'}` : unit})
        </span>
      </h3>
      {reported ? (
        <>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
                <CartesianGrid strokeDasharray="2 2" stroke="rgba(0,255,157,0.1)" vertical={false} />
                <XAxis
                  dataKey="commit"
                  stroke="#00ff9d"
                  tick={{ fill: '#00ff9d', fontSize: 10, fontFamily: 'monospace' }}
                  tickMargin={12}
                  axisLine={{ stroke: '#00ff9d', strokeOpacity: 0.3 }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#00ff9d"
                  tick={{ fill: '#00ff9d', fontSize: 10, fontFamily: 'monospace' }}
                  tickFormatter={(value: number) => (relative ? percent(value) : compact.format(value))}
                  axisLine={{ stroke: '#00ff9d', strokeOpacity: 0.3 }}
                  tickLine={false}
                  tickMargin={12}
                  allowDecimals={relative}
                  domain={fitAxis || relative ? ['auto', 'auto'] : undefined}
                  label={{ value: axisUnit, angle: -90, position: 'insideLeft', fill: '#00ff9d', fontSize: 10, fontFamily: 'monospace' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(3, 3, 3, 0.9)',
                    border: '1px solid #00ff9d',
                    borderRadius: '0px',
                    padding: '12px',
                    fontFamily: 'monospace'
                  }}
                  itemStyle={{ color: '#ffffff', padding: '4px 0', fontSize: '12px' }}
                  labelStyle={{ color: '#00ff9d', marginBottom: '8px', fontWeight: 'bold', fontSize: '12px' }}
                  formatter={(value, _name, item) => {
                    const n = Number(value);
                    const text = !relative ? `${n.toLocaleString()} ${unit}` : n === 0 ? '0% (no change)' : percent(n);
                    const rise = markers ? riseOf(item.payload as SeriesRow | undefined, String(item.dataKey)) : null;
                    if (rise === null) return text;
                    return `${text} ◆ ${percent(rise)} since the previous measurement${sum ? ' (sum of all functions)' : ''}`;
                  }}
                  cursor={{ stroke: 'rgba(0,255,157,0.5)', strokeWidth: 1, strokeDasharray: '4 4' }}
                />
                {relative && (
                  <ReferenceLine
                    y={0}
                    stroke="#ffffff"
                    strokeOpacity={0.6}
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
                {series.map(s => (
                  <Line
                    key={s.key}
                    type="step"
                    dataKey={s.key}
                    name={s.name}
                    stroke={s.color}
                    strokeWidth={2}
                    strokeDasharray={s.dash}
                    dot={pointDot(s, markers, 4)}
                    activeDot={pointDot(s, markers, 5)}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {marked && (
            <p className="text-[10px] text-[#00ff9d]/70 uppercase mt-2">
              ◆ A diamond marks a rise of more than {REGRESSION_LIMIT_PCT}% since the previous measurement.
              {sum && ' With all functions selected, a marker refers to the sum over all functions, not to one function.'}
            </p>
          )}
          {notes.map(note => (
            <p key={note} className="text-[10px] text-[#00ff9d]/70 uppercase mt-2">{note}</p>
          ))}
          <ul className="sr-only" aria-label={`${title} summary`}>
            {series.map(s => <li key={s.key}>{textAlternative(data, s, unit, bases, markers, sum)}</li>)}
          </ul>
        </>
      ) : (
        <p className="text-xs text-[#00ff9d]/60 uppercase">Not reported in these snapshots.</p>
      )}
    </section>
  );
}

export default memo(MetricChart);
