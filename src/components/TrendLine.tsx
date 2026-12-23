import { describeTrend, TREND_HEIGHT, TREND_WIDTH, trendShape } from '../trendLine';

// A plain SVG line, not a chart: cheap enough for a table of 50 functions.
export default function TrendLine({ values, label }: { values: (number | null)[]; label: string }) {
  const shape = trendShape(values);
  const text = `${label} ${describeTrend(values)}`;
  return (
    <svg
      role="img"
      aria-label={text}
      width={TREND_WIDTH}
      height={TREND_HEIGHT}
      viewBox={`0 0 ${TREND_WIDTH} ${TREND_HEIGHT}`}
      className="inline-block align-middle overflow-visible"
    >
      <title>{text}</title>
      {shape.paths.map(d => (
        <path key={d} d={d} fill="none" stroke="var(--accent)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {shape.dots.map(p => <circle key={`${p.x},${p.y}`} cx={p.x} cy={p.y} r={1.5} fill="var(--accent)" />)}
      {shape.last && <circle cx={shape.last.x} cy={shape.last.y} r={2} fill="var(--alert)" />}
    </svg>
  );
}
