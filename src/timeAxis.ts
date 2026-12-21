// A time scale for the charts' horizontal axis: snapshots placed by when they were generated,
// instead of one equal step per commit.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// generated_at as milliseconds, or null when it is missing or is not a date (old snapshots can
// hold '' or a word). A date must start year-month-day, so a stray number is not read as a year.
export function parseTime(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

export interface TimedSnapshots<T> {
  // The snapshots with a valid time, oldest first (equal times keep their order).
  snapshots: T[];
  times: number[];
  // Each snapshot's position in the list given, so a chart row can be traced back to it.
  indexes: number[];
  // How many were left out for having no valid time.
  skipped: number;
}

export function sortByTime<T extends { generated_at: string }>(snapshots: T[]): TimedSnapshots<T> {
  const timed = snapshots
    .map((snapshot, index) => ({ snapshot, index, time: parseTime(snapshot.generated_at) }))
    .filter((entry): entry is { snapshot: T; index: number; time: number } => entry.time !== null)
    .sort((a, b) => a.time - b.time || a.index - b.index);
  return {
    snapshots: timed.map(entry => entry.snapshot),
    times: timed.map(entry => entry.time),
    indexes: timed.map(entry => entry.index),
    skipped: snapshots.length - timed.length,
  };
}

const SUB_DAY_STEPS = [MINUTE, 2 * MINUTE, 5 * MINUTE, 10 * MINUTE, 15 * MINUTE, 30 * MINUTE, HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR];
const DAY_STEPS = [1, 2, 7, 14];
const MONTH_STEPS = [1, 2, 3, 6, 12, 24, 60];

// Tick positions on whole minutes, hours, days, weeks or months of the reader's time zone, about
// `target` of them. Sub-day steps are aligned with the zone's offset at the start of the range.
export function timeTicks(min: number, max: number, target = 6): number[] {
  if (!(max > min)) return [min];
  const span = max - min;
  const ticks: number[] = [];

  const subDay = SUB_DAY_STEPS.find(step => span / step <= target);
  if (subDay !== undefined) {
    const offset = new Date(min).getTimezoneOffset() * MINUTE;
    for (let t = Math.ceil((min - offset) / subDay) * subDay + offset; t <= max && ticks.length < 100; t += subDay) ticks.push(t);
    return ticks;
  }

  const days = DAY_STEPS.find(step => span / (step * DAY) <= target);
  if (days !== undefined) {
    const d = new Date(min);
    d.setHours(0, 0, 0, 0);
    if (d.getTime() < min) d.setDate(d.getDate() + 1);
    for (; d.getTime() <= max && ticks.length < 100; d.setDate(d.getDate() + days)) ticks.push(d.getTime());
    return ticks;
  }

  const months = MONTH_STEPS.find(step => span / (step * 30.44 * DAY) <= target) ?? 120;
  const d = new Date(min);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  if (d.getTime() < min) d.setMonth(d.getMonth() + 1);
  for (; d.getTime() <= max && ticks.length < 100; d.setMonth(d.getMonth() + months)) ticks.push(d.getTime());
  return ticks;
}

export interface FormatOptions {
  // Both default to the reader's own; tests and callers can pin them.
  timeZone?: string;
  locale?: string;
}

// A tick label that suits the length of the period: the time of day within a day or so, day and
// time within two weeks, the day within four months, the month beyond that.
export function formatTick(time: number, span: number, { timeZone, locale }: FormatOptions = {}): string {
  let options: Intl.DateTimeFormatOptions;
  if (span <= 1.5 * DAY) options = { hour: '2-digit', minute: '2-digit', hour12: false };
  else if (span <= 14 * DAY) options = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false };
  else if (span <= 120 * DAY) options = { day: 'numeric', month: 'short' };
  else options = { month: 'short', year: 'numeric' };
  return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(time);
}

// Date and time to the second, as the tooltip shows them: snapshots minutes apart differ here
// even where their points overlap on the axis.
export function formatFull(time: number, { timeZone, locale }: FormatOptions = {}): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone,
  }).format(time);
}

// "Africa/Lagos (GMT+1)": the zone times are shown in.
export function zoneLabel(time: number, { timeZone, locale }: FormatOptions = {}): string {
  const zone = timeZone ?? new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const short = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'short' }).formatToParts(time).find(part => part.type === 'timeZoneName')?.value;
  return short && short !== zone ? `${zone} (${short})` : zone;
}
