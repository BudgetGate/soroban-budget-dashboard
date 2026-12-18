import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, useXAxisInverseDataSnapScale } from 'recharts';
import type { PointDetail, RelativeBase, SeriesRow } from '../metrics';
import PointDetails from './PointDetails';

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
  // One entry per row of data: the commit, time and changes the tooltip shows.
  details?: PointDetail[];
  // The rows are the sum over all functions.
  sum?: boolean;
}

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const signed = new Intl.NumberFormat('en', { signDisplay: 'exceptZero', maximumFractionDigits: 1 });

function percent(value: number): string {
  return `${signed.format(value)}%`;
}

// A short description of each series for screen readers, since the chart itself is an image.
function textAlternative(data: SeriesRow[], s: MetricSeries, unit: string, bases?: Record<string, RelativeBase>): string {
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

type NearestPoint = (x: number) => unknown;

// Hands the wrapper the function that maps an x position in the chart to the nearest point.
// Recharts' own hover index is updated after the click on a touch screen, so it can name the wrong
// point; the position of the click cannot.
function PointFinder({ onFound }: { onFound: (nearest: NearestPoint | undefined) => void }) {
  const nearest = useXAxisInverseDataSnapScale();
  useEffect(() => {
    onFound(nearest);
    return () => onFound(undefined);
  }, [onFound, nearest]);
  return null;
}

// The point whose details stay open. It lives outside the chart's render: moving it re-renders the
// panel and the highlight only, not the Recharts tree, which with 200 points is slow.
function createPickStore() {
  let index: number | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => index,
    set(next: number | null) {
      if (next === index) return;
      index = next;
      listeners.forEach(listener => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

type PickStore = ReturnType<typeof createPickStore>;

// The vertical line through the picked point.
function PickedLine({ store, data }: { store: PickStore; data: SeriesRow[] }) {
  const index = useSyncExternalStore(store.subscribe, store.get);
  if (index === null || !data[index]) return null;
  return <ReferenceLine x={data[index].commit} stroke="#ffffff" strokeOpacity={0.8} strokeDasharray="4 4" />;
}

// Where an arrow key, Home or End moves the picked point; null for any other key.
function movedTo(key: string, current: number | null, length: number): number | null | undefined {
  const last = length - 1;
  if (key === 'ArrowRight') return current === null ? 0 : Math.min(current + 1, last);
  if (key === 'ArrowLeft') return current === null ? last : Math.max(current - 1, 0);
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  return key === 'Escape' ? null : undefined;
}

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(3, 3, 3, 0.95)',
  border: '1px solid #00ff9d',
  borderRadius: '0px',
  padding: '12px',
  width: 'min(20rem, calc(100vw - 6rem))',
  boxSizing: 'border-box',
  whiteSpace: 'normal',
} as const;

function MetricChart({ title, unit, data, series, bases, fitAxis, details, sum = false }: MetricChartProps) {
  const [store] = useState(createPickStore);
  const picked = useSyncExternalStore(store.subscribe, store.get);
  // A new range or source can leave the picked point past the end of the data.
  const pickedIndex = picked !== null && picked < data.length ? picked : null;
  const pickedDetail = pickedIndex !== null ? details?.[pickedIndex] : undefined;
  const finderRef = useRef<NearestPoint>(undefined);
  const setFinder = useCallback((nearest: NearestPoint | undefined) => { finderRef.current = nearest; }, []);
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

  // The chart element is rebuilt only when its data changes, never when the picked point moves.
  const chart = useMemo(
    () => (
            <div
              className="h-[300px] w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              role="group"
              tabIndex={0}
              aria-label={`${title} chart. Press the left and right arrow keys to move between points and Escape to close the details.`}
              onKeyDown={event => {
                const next = movedTo(event.key, store.get(), data.length);
                if (next === undefined) return;
                store.set(next);
                event.preventDefault();
              }}
              onClick={event => {
                const svg = event.currentTarget.querySelector('svg.recharts-surface');
                const found = svg && finderRef.current?.(event.clientX - svg.getBoundingClientRect().left);
                const index = typeof found === 'number' && data[found] ? found : data.findIndex(row => row.commit === found);
                if (index >= 0) store.set(store.get() === index ? null : index);
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={data}
                  margin={{ top: 10, right: 30, left: 20, bottom: 10 }}
                  accessibilityLayer={false}
                >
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
                    // On a phone the box is as wide as the chart, so it cannot sit beside the point: pin it to the chart's corner.
                    position={window.matchMedia?.('(max-width: 480px)').matches ? { x: 0, y: 0 } : undefined}
                    contentStyle={TOOLTIP_STYLE}
                    wrapperStyle={{ zIndex: 10, maxWidth: '100%' }}
                    cursor={{ stroke: 'rgba(0,255,157,0.5)', strokeWidth: 1, strokeDasharray: '4 4' }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0].payload as SeriesRow;
                      const detail = details?.[data.indexOf(row)];
                      return (
                        <div style={TOOLTIP_STYLE}>
                          {detail ? (
                            <PointDetails detail={detail} series={series} unit={unit} sum={sum} shown={bases ? { row, bases } : undefined} />
                          ) : (
                            <p className="font-mono text-xs text-white">{String(label)}</p>
                          )}
                        </div>
                      );
                    }}
                  />
                  <PointFinder onFound={setFinder} />
                  <PickedLine store={store} data={data} />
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
                      dot={{ r: 4, strokeWidth: 0, fill: s.color }}
                      activeDot={{ r: 5, strokeWidth: 0, fill: s.color }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
    ),
    [data, series, relative, bases, fitAxis, details, sum, title, unit, axisUnit, store, setFinder]
  );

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
          {chart}
          {pickedDetail && (
            <div role="status" aria-label={`${title} details`} className="mt-3 p-3 border border-[#00ff9d]/40 bg-black/60">
              <PointDetails detail={pickedDetail} series={series} unit={unit} sum={sum} shown={bases ? { row: data[pickedIndex as number], bases } : undefined} />
              <button type="button" onClick={() => store.set(null)} className="glass-button px-3 py-1 mt-3 text-xs uppercase">Close details</button>
            </div>
          )}
          {!pickedDetail && details && (
            <p className="text-[10px] text-[#00ff9d]/60 uppercase mt-2">Click or tap a point, or focus the chart and use the arrow keys, to keep its details open.</p>
          )}
          {notes.map(note => (
            <p key={note} className="text-[10px] text-[#00ff9d]/70 uppercase mt-2">{note}</p>
          ))}
          <ul className="sr-only" aria-label={`${title} summary`}>
            {series.map(s => <li key={s.key}>{textAlternative(data, s, unit, bases)}</li>)}
          </ul>
        </>
      ) : (
        <p className="text-xs text-[#00ff9d]/60 uppercase">Not reported in these snapshots.</p>
      )}
    </section>
  );
}

export default memo(MetricChart);
