// Alert limits the reader can change. The defaults match core's flags (--max-delta-pct 10,
// --cap-warning-pct 80) and the creep rule in trends.ts. Values stay in this browser only.

export interface Thresholds {
  // Percent rise above which the regression card and markers flag a metric.
  regressionLimitPct: number;
  // Share of the network cap at which a cap alert fires.
  capWarningPct: number;
  // Percent total rise across the creep window at which a creep alert fires.
  creepTotalPct: number;
}

export type ThresholdKey = keyof Thresholds;

export const DEFAULT_THRESHOLDS: Thresholds = {
  regressionLimitPct: 10,
  capWarningPct: 80,
  creepTotalPct: 10,
};

export const THRESHOLD_FIELDS: { key: ThresholdKey; label: string; hint: string }[] = [
  { key: 'regressionLimitPct', label: 'Regression limit (%)', hint: 'A rise above this percent between two snapshots is flagged. Default 10.' },
  { key: 'capWarningPct', label: 'Cap alert level (%)', hint: 'A share of the network cap projected to reach this percent alerts. Default 80.' },
  { key: 'creepTotalPct', label: 'Creep limit (%)', hint: 'A total rise of this percent or more across the creep window alerts. Default 10.' },
];

export const THRESHOLDS_KEY = 'budgetgate.thresholds.v1';

// A message for a value that cannot be used, or null when it is valid.
export function thresholdError(key: ThresholdKey, value: number): string | null {
  if (!Number.isFinite(value)) return 'Enter a number.';
  if (key === 'capWarningPct') {
    if (value <= 0 || value > 100) return 'The cap alert level must be more than 0 and at most 100.';
    return null;
  }
  if (value <= 0 || value > 1000) return 'The limit must be more than 0 and at most 1000.';
  return null;
}

// All messages for a complete set of limits, empty when every value is valid.
export function validateThresholds(thresholds: Thresholds): Partial<Record<ThresholdKey, string>> {
  const errors: Partial<Record<ThresholdKey, string>> = {};
  for (const { key } of THRESHOLD_FIELDS) {
    const message = thresholdError(key, thresholds[key]);
    if (message) errors[key] = message;
  }
  return errors;
}

export function isDefaultThresholds(thresholds: Thresholds): boolean {
  return THRESHOLD_FIELDS.every(({ key }) => thresholds[key] === DEFAULT_THRESHOLDS[key]);
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readStored(storage: StorageLike): Partial<Thresholds> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(THRESHOLDS_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const value = parsed as Record<string, unknown>;
    const valid: Partial<Thresholds> = {};
    for (const { key } of THRESHOLD_FIELDS) {
      const n = value[key];
      if (typeof n === 'number' && thresholdError(key, n) === null) valid[key] = n;
    }
    return valid;
  } catch {
    return {};
  }
}

// The limits saved in this browser; any missing or invalid value falls back to its default.
export function loadThresholds(storage: StorageLike | null = browserStorage()): Thresholds {
  if (!storage) return { ...DEFAULT_THRESHOLDS };
  return { ...DEFAULT_THRESHOLDS, ...readStored(storage) };
}

// Saves the limits; the default set removes the entry so a fresh visit starts from defaults.
export function saveThresholds(thresholds: Thresholds, storage: StorageLike | null = browserStorage()): void {
  if (!storage) return;
  try {
    if (isDefaultThresholds(thresholds)) storage.removeItem(THRESHOLDS_KEY);
    else storage.setItem(THRESHOLDS_KEY, JSON.stringify(thresholds));
  } catch {
    // Storage can be full or blocked; the limits then last for this visit only.
  }
}

export function resetThresholds(storage: StorageLike | null = browserStorage()): Thresholds {
  saveThresholds(DEFAULT_THRESHOLDS, storage);
  return { ...DEFAULT_THRESHOLDS };
}
