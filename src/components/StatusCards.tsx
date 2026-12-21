import { Activity, AlertTriangle, CheckCircle2, Database, Info, Server } from 'lucide-react';
import type { Snapshot } from '../api';
import { Time } from './Time';
import { METRIC_LABELS, REGRESSION_LIMIT_PCT } from '../metrics';
import type { RegressionOffender, RegressionSummary } from '../metrics';
import { copiedNumber, formatChange, METRIC_UNITS } from '../numbers';
import { useI18n } from '../i18n';

// More offenders than this are summarized as a count instead of listed.
const MAX_OFFENDERS = 3;

// What one offender's metrics changed by, e.g. "CPU instructions 291,573 → 449,005 (+54%)",
// with the tables' number and percent formats.
function offenderText(offender: RegressionOffender): string {
  return offender.metrics
    .map(metric => {
      const unit = METRIC_UNITS[metric.key];
      const change = metric.pctChange === null ? ' (from 0)' : ` (${formatChange(metric.pctChange)})`;
      return `${METRIC_LABELS[metric.key]} ${copiedNumber(metric.before, unit, 'en-US')} → ${copiedNumber(metric.after, unit, 'en-US')}${change}`;
    })
    .join('; ');
}

interface StatusCardsProps {
  latestSnapshot: Snapshot;
  regression: RegressionSummary;
  // The functions behind a regression, in the order the card lists them.
  offenders: RegressionOffender[];
  // Opens a function's history, as the trend alerts do.
  onSelect: (name: string) => void;
  functionCount: number;
  // The largest rise, in the tables' wording; shown with a regression.
  regressionDetail?: string;
  // The regression limit in use; defaults to REGRESSION_LIMIT_PCT.
  regressionLimitPct?: number;
}

function StatusCards({ latestSnapshot, regression, offenders, onSelect, functionCount, regressionDetail, regressionLimitPct = REGRESSION_LIMIT_PCT }: StatusCardsProps) {
  const { t } = useI18n();
  // With a single snapshot there is nothing to compare, so no regression state either.
  const hasComparison = regression.comparable;
  const regressionStatus = !hasComparison ? t('status.notEnough') : regression.hasRegression ? t('status.regressionDetected') : t('status.clear');
  // Tailwind classes for each state: no comparison, clear, regression.
  const tone = (none: string, clear: string, regressed: string) =>
    !hasComparison ? none : !regression.hasRegression ? clear : regressed;
  const affectedLabel = regression.hasRegression
    ? t(regression.affectedFunctions === 1 ? 'status.affectedOne' : 'status.affectedMany', {
      count: regression.affectedFunctions,
      metrics: regression.affectedMetrics.map(m => t(`metric.${m}`)).join(', '),
    })
    : null;
  const listed = regression.hasRegression ? offenders.slice(0, MAX_OFFENDERS) : [];
  const more = offenders.length - listed.length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      <div className="glass-panel p-6 flex flex-col justify-center relative overflow-hidden group hover:border-[#00ff9d] transition-all duration-300">
        <div className="flex items-center gap-3 mb-3 text-[#00ff9d]">
          <Database className="w-5 h-5" />
          <h3 className="font-bold text-xs tracking-widest uppercase">{t('status.latestCommit')}</h3>
        </div>
        <p className="text-3xl font-bold text-white tracking-tight mb-1">{latestSnapshot.commit_sha ? latestSnapshot.commit_sha.substring(0, 7) : t('common.notRecorded')}</p>
        <p className="text-[10px] text-[#00ff9d]/50 uppercase mt-1">{t('status.latestCommitNote')}</p>
        <p className="text-xs text-[#00ff9d]/60 mt-2 uppercase">{t('status.measuredAt')} <Time value={latestSnapshot.generated_at} /></p>
      </div>

      <div className={`glass-panel p-6 flex flex-col relative overflow-hidden group transition-all duration-300 ${tone('border-[#00ff9d]/30', 'border-[#00ff9d]/40 shadow-[0_0_15px_rgba(0,255,157,0.1)]', 'border-[#ff0080] shadow-[0_0_30px_rgba(255,0,128,0.3)] bg-[#ff0080]/5')}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="relative z-10 flex flex-col justify-center">
            <div className={`flex items-center gap-3 mb-3 ${tone('text-[#00ff9d]/70', 'text-[#00ff9d]', 'text-[#ff0080]')}`}>
              <Activity className="w-5 h-5" />
              <h3 className="font-bold text-xs tracking-widest uppercase">Regression status</h3>
            </div>
            <p className={`text-xl font-bold tracking-widest uppercase mb-1 ${tone('text-[#00ff9d]/70', 'text-[#00ff9d]', 'text-[#ff0080] animate-pulse')}`}>
              {regressionStatus}
            </p>
            {affectedLabel && (
              <p className="text-xs text-[#ff0080] mt-1">{affectedLabel}</p>
            )}
            <p className={`text-[10px] uppercase mt-1 ${tone('text-[#00ff9d]/50', 'text-[#00ff9d]/50', 'text-[#ff0080]/60')}`}>
              {hasComparison ? `Flags a rise of more than ${regressionLimitPct}% in any of the five metrics, or any rise from 0, since the previous snapshot.` : 'Needs two snapshots to compare.'}
            </p>
            {hasComparison && regression.hasRegression && regressionDetail && <p className="text-[10px] text-[#ff0080] uppercase mt-1 normal-case">{regressionDetail}</p>}
          </div>
          <div className="relative z-10">
            {!hasComparison ? (
              <Info className="w-12 h-12 text-[#00ff9d]/30" />
            ) : regressionStatus === 'Clear' ? (
              <CheckCircle2 className="w-12 h-12 text-[#00ff9d]/40" />
            ) : (
              <AlertTriangle className="w-12 h-12 text-[#ff0080]/70" />
            )}
          </div>
        </div>
        {hasComparison && listed.length > 0 && (
          <div className="relative z-10 mt-3 border-t border-[#ff0080]/30 pt-3">
            <ul className="space-y-2" aria-label="Functions with a regression">
              {listed.map(offender => (
                <li key={offender.name} className="text-xs text-white leading-relaxed">
                  <button
                    type="button"
                    onClick={() => onSelect(offender.name)}
                    aria-label={`Show history of ${offender.name}`}
                    className="text-[#ff0080] font-bold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00ff9d]"
                  >
                    {offender.name}
                  </button>{' '}
                  {offenderText(offender)}
                </li>
              ))}
            </ul>
            {more > 0 && (
              <p className="text-[10px] text-[#ff0080]/80 uppercase mt-2">and {more} more {more === 1 ? 'function' : 'functions'}</p>
            )}
          </div>
        )}
      </div>

      <div className="glass-panel p-6 flex flex-col justify-center relative overflow-hidden group hover:border-[#00ff9d] transition-all duration-300">
        <div className="flex items-center gap-3 mb-3 text-[#00ff9d]">
          <Server className="w-5 h-5" />
          <h3 className="font-bold text-xs tracking-widest uppercase">{t('status.functionsMeasured')}</h3>
        </div>
        <p className="text-3xl font-bold text-white tracking-tight mb-1">{functionCount} <span className="text-sm text-[#00ff9d] uppercase tracking-widest">{functionCount === 1 ? t('status.functionOne') : t('status.functionMany')}</span></p>
        <p className="text-[10px] text-[#00ff9d]/50 uppercase mt-1">{t('status.functionsNote')}</p>
      </div>
    </div>
  );
}

export default StatusCards;
