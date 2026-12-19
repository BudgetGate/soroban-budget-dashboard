import { DEFAULT_REGRESSION_LIMIT_PCT } from './metrics';
import { CAP_WARNING_PCT, CREEP_TOTAL_PCT } from './trends';

export interface AlertThresholds {
  regressionPct: number;
  capWarningPct: number;
  creepTotalPct: number;
}

export const DEFAULT_THRESHOLDS: AlertThresholds = {
  regressionPct: DEFAULT_REGRESSION_LIMIT_PCT,
  capWarningPct: CAP_WARNING_PCT,
  creepTotalPct: CREEP_TOTAL_PCT,
};

export const THRESHOLDS_STORAGE_KEY = 'soroban-budget-thresholds';

export function isDefaultThresholds(t: AlertThresholds): boolean {
  return (
    t.regressionPct === DEFAULT_THRESHOLDS.regressionPct &&
    t.capWarningPct === DEFAULT_THRESHOLDS.capWarningPct &&
    t.creepTotalPct === DEFAULT_THRESHOLDS.creepTotalPct
  );
}

function isValidPositiveNumber(n: unknown, max?: number): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 && (max === undefined || n <= max);
}

export function loadThresholds(): AlertThresholds {
  try {
    const raw = window.localStorage.getItem(THRESHOLDS_STORAGE_KEY);
    if (!raw) return DEFAULT_THRESHOLDS;
    const parsed = JSON.parse(raw) as Partial<AlertThresholds>;
    return {
      regressionPct: isValidPositiveNumber(parsed.regressionPct) ? parsed.regressionPct : DEFAULT_THRESHOLDS.regressionPct,
      capWarningPct: isValidPositiveNumber(parsed.capWarningPct, 100) ? parsed.capWarningPct : DEFAULT_THRESHOLDS.capWarningPct,
      creepTotalPct: isValidPositiveNumber(parsed.creepTotalPct) ? parsed.creepTotalPct : DEFAULT_THRESHOLDS.creepTotalPct,
    };
  } catch {
    return DEFAULT_THRESHOLDS;
  }
}

export function saveThresholds(t: AlertThresholds): void {
  try {
    window.localStorage.setItem(THRESHOLDS_STORAGE_KEY, JSON.stringify(t));
  } catch {
    // Ignore storage errors (e.g. private browsing quota).
  }
}

export function validateThresholds(raw: {
  regressionPct: string;
  capWarningPct: string;
  creepTotalPct: string;
}): { valid: true; value: AlertThresholds } | { valid: false; error: string } {
  const regressionPct = Number(raw.regressionPct.trim());
  const capWarningPct = Number(raw.capWarningPct.trim());
  const creepTotalPct = Number(raw.creepTotalPct.trim());

  if (!raw.regressionPct.trim() || !isValidPositiveNumber(regressionPct)) {
    return { valid: false, error: 'Regression limit must be a number greater than 0.' };
  }
  if (!raw.capWarningPct.trim() || !isValidPositiveNumber(capWarningPct, 100)) {
    return { valid: false, error: 'Cap level must be a number between 0 (exclusive) and 100.' };
  }
  if (!raw.creepTotalPct.trim() || !isValidPositiveNumber(creepTotalPct)) {
    return { valid: false, error: 'Creep limit must be a number greater than 0.' };
  }
  return { valid: true, value: { regressionPct, capWarningPct, creepTotalPct } };
}
