import { describe, it, expect } from 'vitest';
import { describeTrend, TREND_HEIGHT, TREND_WIDTH, trendShape } from './trendLine';

describe('trendShape', () => {
  it('draws one path through known values, rising upwards', () => {
    const shape = trendShape([100, 150, 200]);
    expect(shape.paths).toEqual([`M2 ${TREND_HEIGHT - 2} L40 10 L78 2`]);
    expect(shape.dots).toEqual([]);
    expect(shape.last).toEqual({ x: TREND_WIDTH - 2, y: 2 });
  });

  it('breaks the line at an unknown value, never drawing it as zero', () => {
    const shape = trendShape([100, 200, null, 100, 200]);
    expect(shape.paths).toHaveLength(2);
    expect(shape.paths.join(' ')).not.toContain('NaN');
    // The gap leaves no point at the unknown value's x position (40).
    expect(shape.paths.join(' ')).not.toMatch(/[ML]40 /);
  });

  it('draws a lone known value between gaps as a dot', () => {
    const shape = trendShape([null, 100, null]);
    expect(shape.paths).toEqual([]);
    expect(shape.dots).toEqual([{ x: 40, y: TREND_HEIGHT / 2 }]);
  });

  it('draws a flat line through the middle when nothing changes', () => {
    expect(trendShape([5, 5, 5]).paths).toEqual(['M2 10 L40 10 L78 10']);
  });

  it('draws nothing when nothing is known', () => {
    expect(trendShape([null, null])).toEqual({ paths: [], dots: [], last: null });
    expect(trendShape([])).toEqual({ paths: [], dots: [], last: null });
  });
});

describe('describeTrend', () => {
  it.each([
    [[100, 105, 112], 'rose 12% over 3 measurements'],
    [[200, 150], 'fell 25% over 2 measurements'],
    [[7, 7, 7], 'no change over 3 measurements'],
    [[100, null, 110], 'rose 10% over 3 measurements, 1 not reported'],
    [[0, 5], 'rose from 0 over 2 measurements'],
    [[1_000_000, 1_000_001], 'rose less than 0.1% over 2 measurements'],
    [[42], 'one reported value in 1 measurement'],
    [[null, 42], 'one reported value in 2 measurements, 1 not reported'],
    [[null, null], 'not reported in 2 measurements'],
    [[], 'no measurements'],
  ])('%j reads "%s"', (values, text) => {
    expect(describeTrend(values)).toBe(text);
  });
});
