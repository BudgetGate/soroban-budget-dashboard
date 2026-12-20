import { Activity, AlertTriangle, CheckCircle2, Database, Info, Server } from 'lucide-react';
import type { Snapshot } from '../api';
import { Time } from './Time';
import { METRIC_LABELS } from '../metrics';
import type { RegressionSummary } from '../metrics';

interface StatusCardsProps {
  latestSnapshot: Snapshot;
  regression: RegressionSummary;
  functionCount: number;
}

function StatusCards({ latestSnapshot, regression, functionCount }: StatusCardsProps) {
  // With a single snapshot there is nothing to compare, so no regression state either.
  const hasComparison = regression.comparable;
  const regressionStatus = !hasComparison ? 'Not enough snapshots' : regression.hasRegression ? 'Regression Detected' : 'Clear';
  // Tailwind classes for each state: no comparison, clear, regression.
  const tone = (none: string, clear: string, regressed: string) =>
    !hasComparison ? none : regressionStatus === 'Clear' ? clear : regressed;
  const affectedLabel = regression.hasRegression
    ? `${regression.affectedFunctions} ${regression.affectedFunctions === 1 ? 'function' : 'functions'}: ${regression.affectedMetrics.map(m => METRIC_LABELS[m]).join(', ')}`
    : null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <div className="glass-panel p-6 flex flex-col justify-center relative overflow-hidden group hover:border-accent transition-all duration-300">
        <div className="flex items-center gap-3 mb-3 text-accent">
          <Database className="w-5 h-5" />
          <h3 className="font-bold text-xs tracking-widest uppercase">Latest commit</h3>
        </div>
        <p className="text-3xl font-bold text-ink tracking-tight mb-1">{latestSnapshot.commit_sha ? latestSnapshot.commit_sha.substring(0, 7) : 'not recorded'}</p>
        <p className="text-[10px] text-dim uppercase mt-1">The commit of the newest snapshot.</p>
        <p className="text-xs text-dim mt-2 uppercase">Measured at: <Time value={latestSnapshot.generated_at} /></p>
      </div>

      <div className={`glass-panel p-6 flex items-center justify-between relative overflow-hidden group transition-all duration-300 ${tone('border-accent/30', 'border-accent/40 shadow-[0_0_15px_color-mix(in_srgb,var(--accent)_10%,transparent)]', 'border-alert shadow-[0_0_30px_color-mix(in_srgb,var(--alert)_30%,transparent)] bg-alert/5')}`}>
        <div className="relative z-10 flex flex-col justify-center">
          <div className={`flex items-center gap-3 mb-3 ${tone('text-soft', 'text-accent', 'text-alert')}`}>
            <Activity className="w-5 h-5" />
            <h3 className="font-bold text-xs tracking-widest uppercase">Regression status</h3>
          </div>
          <p className={`text-xl font-bold tracking-widest uppercase mb-1 ${tone('text-soft', 'text-accent', 'text-alert animate-pulse')}`}>
            {regressionStatus}
          </p>
          {affectedLabel && (
            <p className="text-xs text-alert mt-1">{affectedLabel}</p>
          )}
          <p className={`text-[10px] uppercase mt-1 ${tone('text-dim', 'text-dim', 'text-alert-soft')}`}>
            {hasComparison ? 'Flags a rise of more than 10% in any of the five metrics, or any rise from 0, since the previous snapshot.' : 'Needs two snapshots to compare.'}
          </p>
        </div>
        <div className="relative z-10">
          {!hasComparison ? (
            <Info className="w-12 h-12 text-dim" />
          ) : regressionStatus === 'Clear' ? (
            <CheckCircle2 className="w-12 h-12 text-dim" />
          ) : (
            <AlertTriangle className="w-12 h-12 text-alert-soft" />
          )}
        </div>
      </div>

      <div className="glass-panel p-6 flex flex-col justify-center relative overflow-hidden group hover:border-accent transition-all duration-300">
        <div className="flex items-center gap-3 mb-3 text-accent">
          <Server className="w-5 h-5" />
          <h3 className="font-bold text-xs tracking-widest uppercase">Functions measured</h3>
        </div>
        <p className="text-3xl font-bold text-ink tracking-tight mb-1">{functionCount} <span className="text-sm text-accent uppercase tracking-widest">{functionCount === 1 ? 'function' : 'functions'}</span></p>
        <p className="text-[10px] text-dim uppercase mt-1">Contract functions that appear in the history.</p>
      </div>
    </div>
  );
}

export default StatusCards;
