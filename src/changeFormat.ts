import type { MetricKey } from './metrics';

// How a change is written: as a percentage, as a number, or both.
export type ChangeMode = 'percent' | 'number' | 'both';

export const CHANGE_MODES: { value: ChangeMode; label: string }[] = [
  { value: 'percent', label: 'Percent' },
  { value: 'number', label: 'Number' },
  { value: 'both', label: 'Both' },
];

const MODE_KEY = 'soroban-budget-dashboard:change-mode';

export function loadChangeMode(): ChangeMode {
  try {
    const stored = window.localStorage.getItem(MODE_KEY);
    return CHANGE_MODES.some(m => m.value === stored) ? (stored as ChangeMode) : 'percent';
  } catch {
    return 'percent';
  }
}

export function saveChangeMode(mode: ChangeMode): void {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    // The choice then lasts until the page is closed.
  }
}

const UNITS: Record<MetricKey, [string, string]> = {
  cpu_instructions: ['instruction', 'instructions'],
  read_bytes: ['byte', 'bytes'],
  write_bytes: ['byte', 'bytes'],
  read_entries: ['entry', 'entries'],
  write_entries: ['entry', 'entries'],
};

export function unitName(metric: MetricKey, count: number): string {
  const [one, many] = UNITS[metric];
  return Math.abs(count) === 1 ? one : many;
}

// Below this, a metric is so small that a large percentage says little about cost.
const SMALL_BASE: Record<MetricKey, number> = {
  cpu_instructions: 10_000,
  read_bytes: 1_024,
  write_bytes: 1_024,
  read_entries: 10,
  write_entries: 10,
};
const LARGE_RELATIVE_CHANGE = 50;

const integer = new Intl.NumberFormat('en-US');
const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

// The sign is always shown, so a reader never has to guess the direction.
export function formatDelta(delta: number): string {
  const rounded = Math.round(delta);
  if (rounded === 0) return '±0';
  return `${rounded > 0 ? '+' : '-'}${integer.format(Math.abs(rounded))}`;
}

export function formatPercent(pct: number): string {
  const rounded = Math.round(pct * 10) / 10;
  if (rounded === 0) return '±0%';
  return `${rounded > 0 ? '+' : '-'}${oneDecimal.format(Math.abs(rounded))}%`;
}

// A metric change against its base: `delta` is value - base, `pct` is null when the base is 0 or unknown.
export interface MetricChange {
  delta: number | null;
  pct: number | null;
  base: number | null;
}

// True when a large percentage comes from a tiny base value.
export function isSmallBase(metric: MetricChange & { metric: MetricKey }): boolean {
  return metric.pct !== null && metric.base !== null && metric.base > 0 && metric.base < SMALL_BASE[metric.metric] && Math.abs(metric.pct) >= LARGE_RELATIVE_CHANGE;
}

// The change as text, or null when it is unknown. A rise from zero has no percentage, so it is
// always written as a number, whatever the mode.
export function formatChange(metric: MetricKey, change: MetricChange, mode: ChangeMode): string | null {
  const { delta, pct } = change;
  if (delta === null) return null;
  if (delta === 0) return mode === 'number' ? `±0 ${unitName(metric, 0)}` : '±0%';
  const number = `${formatDelta(delta)} ${unitName(metric, delta)}`;
  if (pct === null) return number;
  if (mode === 'percent') return formatPercent(pct);
  if (mode === 'number') return number;
  return `${number} (${formatPercent(pct)})`;
}
