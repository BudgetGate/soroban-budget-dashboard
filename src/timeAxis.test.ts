import { beforeAll, describe, it, expect, vi } from 'vitest';
import { formatFull, formatTick, parseTime, sortByTime, timeTicks, zoneLabel } from './timeAxis';

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso);

beforeAll(() => {
  // Tick alignment follows the runtime's zone; pin it so the tests do not depend on the machine.
  vi.stubEnv('TZ', 'UTC');
});

describe('parseTime', () => {
  it.each([
    ['2026-10-27T12:00:00Z', at('2026-10-27T12:00:00Z')],
    ['2026-10-27T12:00:00+01:00', at('2026-10-27T11:00:00Z')],
    ['2026-10-27', at('2026-10-27')],
  ])('reads %s', (value, time) => {
    expect(parseTime(value)).toBe(time);
  });

  it.each(['', 'dynamic', '1', '12', 'yesterday', '2026-13-45T99:00:00Z', null, undefined, 5])('rejects %j', value => {
    expect(parseTime(value)).toBeNull();
  });
});

describe('sortByTime', () => {
  const s = (id: string, generated_at: string) => ({ id, generated_at });

  it('leaves out snapshots without a valid time, counts them, and orders the rest', () => {
    const result = sortByTime([
      s('c', '2026-10-03T00:00:00Z'),
      s('none', ''),
      s('a', '2026-10-01T00:00:00Z'),
      s('word', 'dynamic'),
      s('b', '2026-10-02T00:00:00Z'),
    ]);
    expect(result.snapshots.map(x => x.id)).toEqual(['a', 'b', 'c']);
    expect(result.times).toEqual([at('2026-10-01T00:00:00Z'), at('2026-10-02T00:00:00Z'), at('2026-10-03T00:00:00Z')]);
    expect(result.skipped).toBe(2);
    // Each row's position in the list given, so a chart row leads back to its snapshot.
    expect(result.indexes).toEqual([2, 4, 0]);
  });

  it('keeps the order of snapshots with the same time', () => {
    const result = sortByTime([s('first', '2026-10-01T00:00:00Z'), s('second', '2026-10-01T00:00:00Z')]);
    expect(result.snapshots.map(x => x.id)).toEqual(['first', 'second']);
  });

  it('handles an empty history', () => {
    expect(sortByTime([])).toEqual({ snapshots: [], times: [], indexes: [], skipped: 0 });
  });
});

describe('timeTicks', () => {
  const iso = (t: number) => new Date(t).toISOString();

  it('uses whole hours for a day', () => {
    const ticks = timeTicks(at('2026-10-01T02:10:00Z'), at('2026-10-01T20:40:00Z'));
    expect(ticks.map(iso)).toEqual(['2026-10-01T06:00:00.000Z', '2026-10-01T12:00:00.000Z', '2026-10-01T18:00:00.000Z']);
  });

  it('uses minutes when snapshots are minutes apart', () => {
    const ticks = timeTicks(at('2026-10-01T10:00:20Z'), at('2026-10-01T10:04:10Z'));
    expect(ticks.map(iso)[0]).toBe('2026-10-01T10:01:00.000Z');
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(ticks.every(t => t % 60_000 === 0)).toBe(true);
  });

  it('uses midnights for a few weeks', () => {
    const ticks = timeTicks(at('2026-10-01T12:00:00Z'), at('2026-10-31T12:00:00Z'));
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(ticks.length).toBeLessThanOrEqual(8);
    expect(ticks.every(t => t % DAY === 0)).toBe(true);
  });

  it('uses the first of the month for a year', () => {
    const ticks = timeTicks(at('2026-01-15T00:00:00Z'), at('2026-12-15T00:00:00Z'));
    expect(ticks.length).toBeLessThanOrEqual(8);
    expect(ticks.every(t => new Date(t).getUTCDate() === 1 && t % DAY === 0)).toBe(true);
  });

  it('gives one tick for a single moment', () => {
    expect(timeTicks(at('2026-10-01T00:00:00Z'), at('2026-10-01T00:00:00Z'))).toEqual([at('2026-10-01T00:00:00Z')]);
  });
});

describe('labels', () => {
  const utc = { timeZone: 'UTC', locale: 'en-GB' };
  const t = at('2026-10-27T14:05:09Z');

  it('suit the length of the period', () => {
    expect(formatTick(t, 6 * 3_600_000, utc)).toBe('14:05');
    expect(formatTick(t, 5 * DAY, utc)).toBe('27 Oct, 14:05');
    expect(formatTick(t, 60 * DAY, utc)).toBe('27 Oct');
    expect(formatTick(t, 400 * DAY, utc)).toBe('Oct 2026');
  });

  it('shows the full time to the second, so snapshots minutes apart differ', () => {
    expect(formatFull(t, utc)).toBe('27 Oct 2026, 14:05:09');
    expect(formatFull(t + 90_000, utc)).toBe('27 Oct 2026, 14:06:39');
  });

  it('is in the reader zone, and names it', () => {
    expect(formatFull(t, { timeZone: 'Asia/Tokyo', locale: 'en-GB' })).toBe('27 Oct 2026, 23:05:09');
    expect(zoneLabel(t, { timeZone: 'Asia/Tokyo', locale: 'en-GB' })).toBe('Asia/Tokyo (GMT+9)');
    expect(zoneLabel(t, { timeZone: 'UTC', locale: 'en-GB' })).toBe('UTC');
    expect(zoneLabel(t)).toMatch(/\S/);
  });
});
