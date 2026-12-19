import { useState } from 'react';
import type { FormEvent } from 'react';
import { SlidersHorizontal, RotateCcw } from 'lucide-react';
import { DEFAULT_THRESHOLDS, isDefaultThresholds, validateThresholds } from '../thresholds';
import type { AlertThresholds } from '../thresholds';

interface ThresholdSettingsProps {
  thresholds: AlertThresholds;
  onChange: (next: AlertThresholds) => void;
}

function ThresholdSettings({ thresholds, onChange }: ThresholdSettingsProps) {
  const [open, setOpen] = useState(false);
  const [regressionInput, setRegressionInput] = useState(String(thresholds.regressionPct));
  const [capInput, setCapInput] = useState(String(thresholds.capWarningPct));
  const [creepInput, setCreepInput] = useState(String(thresholds.creepTotalPct));
  const [error, setError] = useState<string | null>(null);

  const customized = !isDefaultThresholds(thresholds);

  const handleToggle = () => {
    if (!open) {
      setRegressionInput(String(thresholds.regressionPct));
      setCapInput(String(thresholds.capWarningPct));
      setCreepInput(String(thresholds.creepTotalPct));
      setError(null);
    }
    setOpen(prev => !prev);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validateThresholds({
      regressionPct: regressionInput,
      capWarningPct: capInput,
      creepTotalPct: creepInput,
    });
    if (!result.valid) {
      setError(result.error);
      return;
    }
    setError(null);
    onChange(result.value);
  };

  const handleReset = () => {
    setRegressionInput(String(DEFAULT_THRESHOLDS.regressionPct));
    setCapInput(String(DEFAULT_THRESHOLDS.capWarningPct));
    setCreepInput(String(DEFAULT_THRESHOLDS.creepTotalPct));
    setError(null);
    onChange(DEFAULT_THRESHOLDS);
  };

  return (
    <section aria-label="Alert limits" className="glass-panel p-4 mb-8 font-mono border border-[#00ff9d]/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs">
          <SlidersHorizontal className="w-4 h-4 text-[#00ff9d]" />
          <span className="font-bold text-[#00ff9d] uppercase tracking-widest">Alert limits</span>
          <span className="text-[#00ff9d]/60">
            Regression &gt;{thresholds.regressionPct}% · Cap {thresholds.capWarningPct}% · Creep ≥{thresholds.creepTotalPct}%
          </span>
          {customized && (
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-[#ff0080] text-[#ff0080] bg-[#ff0080]/10">
              Custom limits active
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={open}
          className="glass-button px-3 py-1.5 text-xs uppercase tracking-wider"
        >
          {open ? 'Close settings' : 'Edit limits'}
        </button>
      </div>

      {open && (
        <form onSubmit={handleSubmit} className="mt-4 pt-4 border-t border-[#00ff9d]/20 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="regression-limit-input" className="block text-[10px] text-[#00ff9d]/70 uppercase tracking-widest mb-1">
                Regression limit (%)
              </label>
              <input
                id="regression-limit-input"
                type="text"
                inputMode="decimal"
                value={regressionInput}
                onChange={e => setRegressionInput(e.target.value)}
                className="glass-input text-[#00ff9d] text-xs w-full p-2 outline-none font-mono"
              />
            </div>
            <div>
              <label htmlFor="cap-level-input" className="block text-[10px] text-[#00ff9d]/70 uppercase tracking-widest mb-1">
                Cap level (%)
              </label>
              <input
                id="cap-level-input"
                type="text"
                inputMode="decimal"
                value={capInput}
                onChange={e => setCapInput(e.target.value)}
                className="glass-input text-[#00ff9d] text-xs w-full p-2 outline-none font-mono"
              />
            </div>
            <div>
              <label htmlFor="creep-limit-input" className="block text-[10px] text-[#00ff9d]/70 uppercase tracking-widest mb-1">
                Creep limit (%)
              </label>
              <input
                id="creep-limit-input"
                type="text"
                inputMode="decimal"
                value={creepInput}
                onChange={e => setCreepInput(e.target.value)}
                className="glass-input text-[#00ff9d] text-xs w-full p-2 outline-none font-mono"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[#ff0080]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="glass-button px-4 py-1.5 text-xs uppercase tracking-wider">
              Apply limits
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="glass-button px-4 py-1.5 text-xs uppercase tracking-wider flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore defaults
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export default ThresholdSettings;
