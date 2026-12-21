import type { SeriesChange } from './metrics';
import { formatDelta } from './changeFormat';
import { formatChange } from './numbers';
import { formatFull } from './timeAxis';

// What the chart tooltip shows for one row of data (#125): its full commit, its time and each
// series' change since the previous measurement, keyed by series key.
export interface TooltipChanges {
  commit: string;
  generatedAt: string;
  series: Record<string, SeriesChange>;
}

export function timeText(generatedAt: string): string {
  const time = Date.parse(generatedAt);
  return Number.isNaN(time) ? 'time not recorded' : formatFull(time);
}

// A series' change in the tooltip: the absolute change and the percentage since the previous
// measurement, a note when the previous value is older than the point before, and for the total
// the functions that moved it most.
export function changeText(c: SeriesChange, sum: boolean): string {
  if (c.value === null) return '';
  if (c.previous === null) return 'first measurement';
  const since = `since ${c.previous.commit.substring(0, 7) || 'a commit not recorded'}`;
  let text: string;
  if (c.change === null) text = `change unknown ${since}: the previous value is not recorded`;
  else if (c.changePct === null) text = `${formatDelta(c.change)} ${since}, no percentage from 0`;
  else text = `${formatDelta(c.change)} (${formatChange(c.changePct) ?? ''}) ${since}`;
  if (c.skipped > 0) text += `; ${c.skipped} ${c.skipped === 1 ? 'snapshot' : 'snapshots'} in between did not measure it`;
  if (sum && c.contributors.length > 0) text += `; most from ${c.contributors.map(f => `${f.name} ${formatDelta(f.change)}`).join(', ')}`;
  return text;
}
