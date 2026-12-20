import { Activity, AlertTriangle, CheckCircle2, Database, Info, Server } from 'lucide-react';
import type { Snapshot } from '../api';
import { Time } from './Time';
import type { RegressionSummary } from '../metrics';
import { useI18n } from '../i18n';

interface StatusCardsProps {
  latestSnapshot: Snapshot;
  regression: RegressionSummary;
  functionCount: number;
  // The largest rise, in the tables' wording; shown with a regression.
  regressionDetail?: string;
}

function StatusCards({ latestSnapshot, regression, functionCount, regressionDetail }: StatusCardsProps) {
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

      <div className={`glass-panel p-6 flex items-center justify-between relative overflow-hidden group transition-all duration-300 ${tone('border-[#00ff9d]/30', 'border-[#00ff9d]/40 shadow-[0_0_15px_rgba(0,255,157,0.1)]', 'border-[#ff0080] shadow-[0_0_30px_rgba(255,0,128,0.3)] bg-[#ff0080]/5')}`}>
        <div className="relative z-10 flex flex-col justify-center">
          <div className={`flex items-center gap-3 mb-3 ${tone('text-[#00ff9d]/70', 'text-[#00ff9d]', 'text-[#ff0080]')}`}>
            <Activity className="w-5 h-5" />
            <h3 className="font-bold text-xs tracking-widest uppercase">{t('status.regressionStatus')}</h3>
          </div>
          <p className={`text-xl font-bold tracking-widest uppercase mb-1 ${tone('text-[#00ff9d]/70', 'text-[#00ff9d]', 'text-[#ff0080] animate-pulse')}`}>
            {regressionStatus}
          </p>
          {affectedLabel && (
            <p className="text-xs text-[#ff0080] mt-1">{affectedLabel}</p>
          )}
          <p className={`text-[10px] uppercase mt-1 ${tone('text-[#00ff9d]/50', 'text-[#00ff9d]/50', 'text-[#ff0080]/60')}`}>
            {hasComparison ? t('status.flags') : t('status.needsTwo')}
          </p>
          {hasComparison && regression.hasRegression && regressionDetail && <p className="text-[10px] text-[#ff0080] uppercase mt-1 normal-case">{regressionDetail}</p>}
        </div>
        <div className="relative z-10">
          {!hasComparison ? (
            <Info className="w-12 h-12 text-[#00ff9d]/30" />
          ) : !regression.hasRegression ? (
            <CheckCircle2 className="w-12 h-12 text-[#00ff9d]/40" />
          ) : (
            <AlertTriangle className="w-12 h-12 text-[#ff0080]/70" />
          )}
        </div>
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
