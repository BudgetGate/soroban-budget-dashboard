// The small trend line in each Functions table row: its shape as SVG paths, and its meaning as
// text, from a function's recent measurements of one metric. Unknown values stay gaps.

export const TREND_WIDTH = 80;
export const TREND_HEIGHT = 20;
const PAD = 2;

export interface TrendShape {
  // One SVG path per run of known values, so a gap breaks the line.
  paths: string[];
  // Known values with no known neighbour, drawn as dots so they are not lost.
  dots: { x: number; y: number }[];
  // The last known value, marked.
  last: { x: number; y: number } | null;
}

const round = (n: number) => Math.round(n * 10) / 10;

// Each row is scaled to its own lowest and highest value: the line shows the shape of the
// change (a jump, a slow rise, nothing), not its size against other functions.
export function trendShape(values: (number | null)[]): TrendShape {
  const known = values.filter((v): v is number => v !== null);
  if (known.length === 0) return { paths: [], dots: [], last: null };
  const min = Math.min(...known);
  const max = Math.max(...known);
  const x = (i: number) => round(values.length === 1 ? TREND_WIDTH / 2 : PAD + (i / (values.length - 1)) * (TREND_WIDTH - 2 * PAD));
  const y = (v: number) => round(max === min ? TREND_HEIGHT / 2 : TREND_HEIGHT - PAD - ((v - min) / (max - min)) * (TREND_HEIGHT - 2 * PAD));

  const paths: string[] = [];
  const dots: { x: number; y: number }[] = [];
  let run: { x: number; y: number }[] = [];
  const close = () => {
    if (run.length === 1) dots.push(run[0]);
    else if (run.length > 1) paths.push(run.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' '));
    run = [];
  };
  let last: { x: number; y: number } | null = null;
  values.forEach((v, i) => {
    if (v === null) {
      close();
      return;
    }
    last = { x: x(i), y: y(v) };
    run.push(last);
  });
  close();
  return { paths, dots, last };
}

const measurements = (n: number) => `${n} ${n === 1 ? 'measurement' : 'measurements'}`;

// A short text alternative: the change from the first to the last known value.
export function describeTrend(values: (number | null)[]): string {
  const n = values.length;
  if (n === 0) return 'no measurements';
  const known = values.filter((v): v is number => v !== null);
  const unknown = n - known.length;
  if (known.length === 0) return `not reported in ${measurements(n)}`;
  const gaps = unknown > 0 ? `, ${unknown} not reported` : '';
  if (known.length === 1) return `one reported value in ${measurements(n)}${gaps}`;
  const first = known[0];
  const last = known[known.length - 1];
  let change: string;
  if (first === last) change = 'no change';
  else if (first === 0) change = 'rose from 0';
  else {
    const pct = ((last - first) / first) * 100;
    const shown = Math.abs(round(pct));
    change = `${pct > 0 ? 'rose' : 'fell'} ${shown === 0 ? 'less than 0.1' : shown}%`;
  }
  return `${change} over ${measurements(n)}${gaps}`;
}
