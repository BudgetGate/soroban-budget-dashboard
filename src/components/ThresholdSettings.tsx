import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  DEFAULT_THRESHOLDS, THRESHOLD_FIELDS, isDefaultThresholds, resetThresholds, validateThresholds,
} from '../thresholds';
import type { ThresholdKey, Thresholds } from '../thresholds';

interface ThresholdSettingsProps {
  thresholds: Thresholds;
  onChange: (thresholds: Thresholds) => void;
}

type Draft = Record<ThresholdKey, string>;

function toDraft(thresholds: Thresholds): Draft {
  return {
    regressionLimitPct: String(thresholds.regressionLimitPct),
    capWarningPct: String(thresholds.capWarningPct),
    creepTotalPct: String(thresholds.creepTotalPct),
  };
}

// Small settings panel for the alert limits. Values are kept in this browser; invalid values are
// refused with a message and leave the current limits unchanged.
function ThresholdSettings({ thresholds, onChange }: ThresholdSettingsProps) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(thresholds));
  const [errors, setErrors] = useState<Partial<Record<ThresholdKey, string>>>({});

  const apply = (next: Thresholds) => {
    onChange(next);
    setDraft(toDraft(next));
    setErrors({});
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: Thresholds = {
      regressionLimitPct: Number(draft.regressionLimitPct),
      capWarningPct: Number(draft.capWarningPct),
      creepTotalPct: Number(draft.creepTotalPct),
    };
    const found: Partial<Record<ThresholdKey, string>> = {};
    for (const { key } of THRESHOLD_FIELDS) {
      if (draft[key].trim() === '') found[key] = 'Enter a number.';
    }
    const invalid = validateThresholds(next);
    for (const [key, message] of Object.entries(invalid)) {
      if (!found[key as ThresholdKey]) found[key as ThresholdKey] = message;
    }
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    apply(next);
  };

  const reset = () => {
    apply(resetThresholds());
  };

  const custom = !isDefaultThresholds(thresholds);
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <section aria-label="Alert limits" className="glass-panel p-6 mb-8 font-mono border border-[#00ff9d]/30">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-bold tracking-widest uppercase text-[#00ff9d]">Alert limits</h2>
        <p className="text-[10px] text-[#00ff9d]/60 uppercase">
          Kept in this browser. Defaults: {DEFAULT_THRESHOLDS.regressionLimitPct}% regression, {DEFAULT_THRESHOLDS.capWarningPct}% cap level, {DEFAULT_THRESHOLDS.creepTotalPct}% creep.
        </p>
      </div>
      {custom && (
        <p role="status" className="text-xs text-[#ff0080] mb-3">
          Custom limits are in use: regression {thresholds.regressionLimitPct}%, cap level {thresholds.capWarningPct}%, creep {thresholds.creepTotalPct}%.
          These differ from the defaults ({DEFAULT_THRESHOLDS.regressionLimitPct}% / {DEFAULT_THRESHOLDS.capWarningPct}% / {DEFAULT_THRESHOLDS.creepTotalPct}%).
        </p>
      )}
      <form noValidate onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {THRESHOLD_FIELDS.map(({ key, label, hint }) => (
            <div key={key}>
              <label htmlFor={`threshold-${key}`} className="block text-xs text-[#00ff9d] font-bold uppercase tracking-widest mb-1">
                {label}
              </label>
              <input
                id={`threshold-${key}`}
                type="number"
                step="any"
                inputMode="decimal"
                value={draft[key]}
                aria-invalid={errors[key] ? true : undefined}
                aria-describedby={errors[key] ? `threshold-${key}-error` : `threshold-${key}-hint`}
                onChange={event => setDraft(current => ({ ...current, [key]: event.target.value }))}
                className="glass-input text-[#00ff9d] text-xs block w-full p-2 outline-none font-mono"
              />
              {errors[key] ? (
                <p id={`threshold-${key}-error`} className="text-[10px] text-[#ff0080] mt-1">{errors[key]}</p>
              ) : (
                <p id={`threshold-${key}-hint`} className="text-[10px] text-[#00ff9d]/50 mt-1">{hint}</p>
              )}
            </div>
          ))}
        </div>
        {hasErrors && (
          <p role="alert" className="text-xs text-[#ff0080]">
            The limits were not changed. Fix the highlighted fields and try again.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="glass-button px-3 py-2 text-xs uppercase">Apply limits</button>
          <button type="button" onClick={reset} disabled={!custom && !hasErrors} className="glass-button px-3 py-2 text-xs uppercase disabled:opacity-40">
            Restore defaults
          </button>
        </div>
      </form>
    </section>
  );
}

export default ThresholdSettings;
