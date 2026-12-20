import { memo, useMemo } from 'react';
import { Gauge } from 'lucide-react';
import { networkCapRanking } from '../metrics';
import type { FunctionSummary } from '../metrics';
import { CAP_WARNING_PCT, capWarningLevel } from '../trends';
import { formatDecimal } from '../numbers';
import { useI18n } from '../i18n';

interface LimitRankingProps {
  summaries: FunctionSummary[];
  onSelect: (name: string) => void;
}

// Functions with the highest recorded share of a network limit, with unrecorded shares kept apart.
function LimitRanking({ summaries, onSelect }: LimitRankingProps) {
  const { t } = useI18n();
  const { ranked, unrecorded } = useMemo(() => networkCapRanking(summaries), [summaries]);

  return (
    <section aria-label={t('limits.title')} className="glass-panel p-6 mb-8 font-mono border border-[#00ff9d]/30">
      <div className="flex items-center gap-2 mb-2 text-[#00ff9d]">
        <Gauge className="w-5 h-5" />
        <h2 className="text-sm font-bold tracking-widest uppercase">{t('limits.title')}</h2>
      </div>
      <p className="text-xs text-[#00ff9d]/70 leading-relaxed mb-4">{t('limits.description')}</p>

      {ranked.length === 0 ? (
        <p className="text-xs text-[#00ff9d]/60">{t('limits.empty')}</p>
      ) : (
        <ul className="space-y-2">
          {ranked.map(({ name, pct, room }) => {
            const warning = capWarningLevel(pct) === 'warning';
            return (
              <li
                key={name}
                className={`text-xs border-l-2 pl-3 py-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 ${
                  warning ? 'border-[#ff0080]' : 'border-[#00ff9d]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(name)}
                  className="text-[#00ff9d] font-bold hover:underline text-left truncate"
                  aria-label={t('limits.showHistory', { name })}
                >
                  {name}
                </button>
                <span className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className={warning ? 'text-[#ff0080] font-bold' : 'text-[#00ff9d]'}>
                    {t('limits.share', { pct: formatDecimal(pct, 2) })}
                  </span>
                  <span className="text-[#00ff9d]/60">{t('limits.room', { room: formatDecimal(room, 2) })}</span>
                  {warning && (
                    <span className="text-[10px] uppercase text-[#ff0080]">
                      {t('limits.warning', { pct: CAP_WARNING_PCT })}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {unrecorded.length > 0 && (
        <div className="mt-4 border-t border-[#00ff9d]/20 pt-3">
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#00ff9d]/70 mb-1">
            {t('limits.unrecorded')}
          </h3>
          <p className="text-[10px] text-[#00ff9d]/50 mb-2">{t('limits.unrecordedNote')}</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#00ff9d]/60">
            {unrecorded.map(name => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => onSelect(name)}
                  className="hover:underline"
                  aria-label={t('limits.showHistory', { name })}
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default memo(LimitRanking);
