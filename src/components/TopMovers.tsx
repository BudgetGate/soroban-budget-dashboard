import { memo, useContext, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Activity } from 'lucide-react';
import { METRIC_KEYS, topMovers } from '../metrics';
import type { FunctionMover, MetricKey, MoverPeriod } from '../metrics';
import type { Snapshot } from '../api';
import { formatChange, METRIC_UNITS, numberFormatter } from '../numbers';
import { NumberSettingsContext } from '../numberContext';
import { Num } from './Num';
import { useI18n } from '../i18n';

const PERIODS: { value: MoverPeriod; key: string }[] = [
  { value: 'last', key: 'movers.lastCommit' },
  { value: 'last10', key: 'movers.last10' },
  { value: 'all', key: 'movers.all' },
];

function MoverList({
  title,
  items,
  emptyText,
  tone,
  metric,
  onSelect,
}: {
  title: string;
  items: FunctionMover[];
  emptyText: string;
  tone: 'rise' | 'fall';
  metric: MetricKey;
  onSelect: (name: string) => void;
}) {
  const { t } = useI18n();
  const settings = useContext(NumberSettingsContext);
  const format = numberFormatter(items.map(m => Math.abs(m.delta)), METRIC_UNITS[metric], settings);
  const formatPct = (pct: number | null) => formatChange(pct) ?? t('movers.na');
  const isRise = tone === 'rise';
  const accent = isRise ? 'text-[#ff0080]' : 'text-[#00ff9d]';
  const border = isRise ? 'border-[#ff0080]' : 'border-[#00ff9d]/50';
  const Icon = isRise ? ArrowUpRight : ArrowDownRight;

  return (
    <div>
      <h3 className={`text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-1.5 ${accent}`}>
        <Icon className="w-4 h-4" />
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="text-xs text-[#00ff9d]/60">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {items.map(m => (
            <li
              key={m.name}
              className={`text-xs border-l-2 ${border} pl-3 py-1 flex items-center justify-between gap-4`}
            >
              <button
                type="button"
                onClick={() => onSelect(m.name)}
                className="text-[#00ff9d] font-bold hover:underline text-left truncate"
                aria-label={t('movers.showHistory', { name: m.name })}
              >
                {m.name}
              </button>
              <span className={`${accent} whitespace-nowrap font-bold`}>
                {m.delta > 0 ? '+' : m.delta < 0 ? '-' : ''}
                <Num shown={format(Math.abs(m.delta))} />{' '}
                <span className="text-[#00ff9d]/60 font-normal">({formatPct(m.pctChange)})</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface TopMoversProps {
  snapshots: Snapshot[];
  onSelect: (name: string) => void;
}

/**
 * Panel showing the functions with the largest rises and falls for a chosen metric and period.
 */
function TopMovers({ snapshots, onSelect }: TopMoversProps) {
  const { t } = useI18n();
  const [metric, setMetric] = useState<MetricKey>('cpu_instructions');
  const [period, setPeriod] = useState<MoverPeriod>('last');

  const { rises, falls, excludedCount } = useMemo(
    () => topMovers(snapshots, metric, period),
    [snapshots, metric, period]
  );

  return (
    <section
      aria-label={t('movers.title')}
      className="glass-panel p-6 mb-8 font-mono border border-[#00ff9d]/30"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-2 text-[#00ff9d]">
          <Activity className="w-5 h-5" />
          <h2 className="text-sm font-bold tracking-widest uppercase">{t('movers.title')}</h2>
        </div>

        <div data-print="hide" className="flex flex-wrap items-center gap-3">
          <label className="text-[10px] text-[#00ff9d]/70 uppercase tracking-widest flex items-center gap-2">
            {t('movers.metric')}
            <select
              aria-label={t('movers.moverMetric')}
              value={metric}
              onChange={(e) => setMetric(e.target.value as MetricKey)}
              className="glass-input text-[#00ff9d] text-xs px-2 py-1 outline-none cursor-pointer font-mono bg-[#030303]"
            >
              {METRIC_KEYS.map(key => (
                <option key={key} value={key} className="bg-[#030303]">
                  {t(`metric.${key}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="text-[10px] text-[#00ff9d]/70 uppercase tracking-widest flex items-center gap-2">
            {t('movers.period')}
            <select
              aria-label={t('movers.moverPeriod')}
              value={period}
              onChange={(e) => setPeriod(e.target.value as MoverPeriod)}
              className="glass-input text-[#00ff9d] text-xs px-2 py-1 outline-none cursor-pointer font-mono bg-[#030303]"
            >
              {PERIODS.map(p => (
                <option key={p.value} value={p.value} className="bg-[#030303]">
                  {t(p.key)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <MoverList
          title={t('movers.rises')}
          items={rises}
          emptyText={t('movers.noRises')}
          tone="rise"
          metric={metric}
          onSelect={onSelect}
        />
        <MoverList
          title={t('movers.falls')}
          items={falls}
          emptyText={t('movers.noFalls')}
          tone="fall"
          metric={metric}
          onSelect={onSelect}
        />
      </div>

      {excludedCount > 0 && (
        <p className="text-[10px] text-[#00ff9d]/60 uppercase mt-4">
          {excludedCount === 1 ? t('movers.excludedOne', { count: excludedCount }) : t('movers.excludedMany', { count: excludedCount })}
        </p>
      )}
    </section>
  );
}

export default memo(TopMovers);
