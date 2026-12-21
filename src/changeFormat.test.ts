import { describe, expect, it } from 'vitest';
import { formatChange, formatDelta, formatPercent, isSmallBase, loadChangeMode, saveChangeMode, unitName } from './changeFormat';

describe('change wording', () => {
  it('always shows the sign, and numbers have separators', () => {
    expect(formatDelta(1234567)).toBe('+1,234,567');
    expect(formatDelta(-1000)).toBe('-1,000');
    expect(formatDelta(0)).toBe('±0');
    expect(formatPercent(12345.64)).toBe('+12345.6%');
    // A small real change never reads as zero (numbers.ts): this is the rule everywhere on the page.
    expect(formatPercent(-0.04)).toBe('-0.04%');
    expect(formatPercent(-7.26)).toBe('-7.3%');
  });

  it('uses the right unit, singular and plural', () => {
    expect(unitName('cpu_instructions', 2)).toBe('instructions');
    expect(unitName('read_bytes', 1)).toBe('byte');
    expect(unitName('write_entries', -1)).toBe('entry');
    expect(unitName('read_entries', 3)).toBe('entries');
  });

  it('writes a change as a percentage, a number, or both', () => {
    const c = { delta: 50, pct: 50, base: 100 };
    expect(formatChange('write_bytes', c, 'percent')).toBe('+50%');
    expect(formatChange('write_bytes', c, 'number')).toBe('+50 bytes');
    expect(formatChange('write_bytes', c, 'both')).toBe('+50 bytes (+50%)');
  });

  it('writes a rise from zero as a number in every mode', () => {
    const c = { delta: 1, pct: null, base: 0 };
    for (const mode of ['percent', 'number', 'both'] as const) expect(formatChange('read_entries', c, mode)).toBe('+1 entry');
  });

  it('writes no change, and says nothing for an unknown change', () => {
    expect(formatChange('read_bytes', { delta: 0, pct: 0, base: 5 }, 'percent')).toBe('±0%');
    expect(formatChange('read_bytes', { delta: 0, pct: 0, base: 5 }, 'number')).toBe('±0 bytes');
    expect(formatChange('read_bytes', { delta: null, pct: null, base: null }, 'both')).toBeNull();
  });

  it('marks a large percentage of a small base only', () => {
    expect(isSmallBase({ metric: 'read_entries', delta: 1, pct: 50, base: 2 })).toBe(true);
    expect(isSmallBase({ metric: 'read_entries', delta: 2, pct: 20, base: 10 })).toBe(false);
    expect(isSmallBase({ metric: 'read_entries', delta: 20, pct: 100, base: 20 })).toBe(false);
    expect(isSmallBase({ metric: 'cpu_instructions', delta: 5, pct: null, base: 0 })).toBe(false);
  });

  it('keeps the choice in this browser, and falls back to percent', () => {
    window.localStorage.clear();
    expect(loadChangeMode()).toBe('percent');
    saveChangeMode('both');
    expect(loadChangeMode()).toBe('both');
    window.localStorage.setItem('soroban-budget-dashboard:change-mode', 'nonsense');
    expect(loadChangeMode()).toBe('percent');
    window.localStorage.clear();
  });
});
