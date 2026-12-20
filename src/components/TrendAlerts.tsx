import { memo, useContext, useEffect, useState } from 'react';
import { TrendingUp, CheckCircle2 } from 'lucide-react';
import { CAP_HORIZON_COMMITS, CAP_WARNING_PCT, CAP_WINDOW, CREEP_RISES, CREEP_TOTAL_PCT } from '../trends';
import type { CapTrend, CreepTrend, Trend } from '../trends';
import { alertId, alertValue, canStoreMutes, loadMutes, muteStatus, saveMutes } from '../mutedAlerts';
import type { MuteMode, Mutes } from '../mutedAlerts';
import CapProjectionChart from './CapProjectionChart';
import { formatDecimal, METRIC_UNITS, numberFormatter } from '../numbers';
import { NumberSettingsContext } from '../numberContext';
import { Num } from './Num';
import { ALERT_GUIDE_URL } from '../docsLinks';
import { useI18n } from '../i18n';
import type { Translate } from '../i18n';

const oneDecimal = (n: number) => formatDecimal(n);
// The muted list names the value it was muted at in plain digits (#217).
const integer = new Intl.NumberFormat('en-US');

function CapLine({ trend }: { trend: CapTrend }) {
  const { t } = useI18n();
  const latest = trend.recent[trend.recent.length - 1];
  return (
    <>
      <p>
        {t('alerts.capShare', { pct: oneDecimal(latest) })}{' '}
        {trend.commitsToWarning === 0
          ? t('alerts.atOrAbove', { limit: CAP_WARNING_PCT })
          : t('alerts.projected', {
            limit: CAP_WARNING_PCT,
            commits: trend.commitsToWarning,
            commitWord: t(trend.commitsToWarning === 1 ? 'alerts.commitOne' : 'alerts.commitMany'),
            slope: oneDecimal(trend.slope),
          })}
      </p>
      <p className="text-[#00ff9d]/50">{t('alerts.last', { count: trend.recent.length, values: trend.recent.map(p => `${oneDecimal(p)}%`).join(', ') })}</p>
      <CapProjectionChart trend={trend} />
    </>
  );
}

function CreepLine({ trend }: { trend: CreepTrend }) {
  const { t } = useI18n();
  const settings = useContext(NumberSettingsContext);
  const format = numberFormatter(trend.values, METRIC_UNITS[trend.metric], settings);
  return (
    <>
      <p>
        {t('alerts.creep', { metric: t(`metric.${trend.metric}`), count: trend.values.length - 1, pct: oneDecimal(trend.totalPct) })}
        {trend.largestStepPct <= CREEP_TOTAL_PCT && t('alerts.noSingleStep', { pct: CREEP_TOTAL_PCT })}
      </p>
      <p className="text-[#00ff9d]/50">
        {trend.values.map((v, i) => (
          <span key={i}>
            {i > 0 && ' → '}
            <Num shown={format(v)} /> ({trend.commits[i] || t('alerts.noCommit')})
          </span>
        ))}
      </p>
    </>
  );
}

// What the alert is about, in words, for mute and restore buttons.
function alertLabel(alert: Trend, t: Translate): string {
  return alert.kind === 'cap'
    ? t('alerts.capSubject', { name: alert.name })
    : t('alerts.metricSubject', { metric: t(`metric.${alert.metric}`), name: alert.name });
}

function formatValue(t: Trend): string {
  return t.kind === 'cap' ? `${oneDecimal(alertValue(t))}%` : integer.format(alertValue(t));
}

const MUTE_MODES: { mode: MuteMode; textKey: string; labelKey: string }[] = [
  { mode: 'until-change', textKey: 'alerts.untilChanges', labelKey: 'alerts.untilChangesLabel' },
  { mode: 'always', textKey: 'alerts.forGood', labelKey: 'alerts.forGoodLabel' },
];

const LINK_BUTTON = 'underline hover:text-[#00ff9d] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#00ff9d]';

interface TrendAlertsProps {
  trends: Trend[];
  capRuleApplies: boolean;
  snapshotCount: number;
  onSelect: (name: string) => void;
  // The data source the alerts belong to; mutes are kept per source.
  sourceKey: string;
}

// Functions trending toward a network cap or creeping up over several commits, which the
// single-commit regression card cannot see.
function TrendAlerts({ trends, capRuleApplies, snapshotCount, onSelect, sourceKey }: TrendAlertsProps) {
  const { t } = useI18n();
  const [mutes, setMutes] = useState<Mutes>(() => loadMutes(sourceKey));
  const [showMuted, setShowMuted] = useState(false);
  const storable = canStoreMutes(sourceKey);

  const status = new Map(trends.map(t => [t, muteStatus(t, mutes[alertId(t)])]));
  const active = trends.filter(t => status.get(t) !== 'muted');
  const muted = trends.filter(t => status.get(t) === 'muted');

  // A mute whose alert came back is dropped, so the alert stays back even if the value
  // later improves. Adjusting state while rendering re-renders at once, before the effect.
  const expired = trends.filter(t => status.get(t) === 'expired').map(alertId);
  if (expired.length > 0) {
    const next = { ...mutes };
    for (const id of expired) delete next[id];
    setMutes(next);
  }

  useEffect(() => saveMutes(sourceKey, mutes), [mutes, sourceKey]);

  const mute = (t: Trend, mode: MuteMode) => setMutes({ ...mutes, [alertId(t)]: { mode, value: alertValue(t) } });
  const restore = (t: Trend) => {
    const next = { ...mutes };
    delete next[alertId(t)];
    setMutes(next);
  };

  const flagged = active.length > 0;
  const hasComparison = snapshotCount >= 2;
  return (
    <section
      aria-label={t('alerts.title')}
      className={`glass-panel p-6 mb-8 font-mono ${flagged ? 'border border-[#ff0080] bg-[#ff0080]/5' : 'border border-[#00ff9d]/30'}`}
    >
      <div className={`flex items-center gap-2 mb-4 ${flagged ? 'text-[#ff0080]' : 'text-[#00ff9d]'}`}>
        {flagged ? <TrendingUp className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
        <h2 className="text-sm font-bold tracking-widest uppercase">{t('alerts.title')}</h2>
      </div>
      {!hasComparison ? (
        <p className="text-xs text-[#00ff9d]/80">{t('alerts.needTwo')}</p>
      ) : flagged ? (
        <ul className="space-y-4">
          {active.map(alert => (
            <li key={alertId(alert)} className="text-xs text-[#00ff9d]/80 leading-relaxed border-l-2 border-[#ff0080] pl-3">
              <button
                type="button"
                onClick={() => onSelect(alert.name)}
                className="text-[#ff0080] font-bold hover:underline mb-1"
                aria-label={t('alerts.showHistory', { name: alert.name })}
              >
                ▲ {alert.name}
              </button>
              {alert.kind === 'cap' ? <CapLine trend={alert} /> : <CreepLine trend={alert} />}
              <p className="text-[#00ff9d]/50 mt-1">
                {t('alerts.mute')}{' '}
                {MUTE_MODES.map(({ mode, textKey, labelKey }, i) => (
                  <span key={mode}>
                    {i > 0 && ' · '}
                    <button type="button" onClick={() => mute(alert, mode)} className={LINK_BUTTON} aria-label={t('alerts.muteAlert', { subject: alertLabel(alert, t), when: t(labelKey) })}>
                      {t(textKey)}
                    </button>
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
      ) : muted.length > 0 ? (
        <p className="text-xs text-[#00ff9d]/80">{t('alerts.everyMuted')}</p>
      ) : (
        <p className="text-xs text-[#00ff9d]/80">{t('alerts.none')}</p>
      )}
      {hasComparison && muted.length > 0 && (
        <div className="mt-4 text-xs text-[#00ff9d]/80">
          <p>
            {muted.length === 1 ? t('alerts.mutedOne', { count: muted.length }) : t('alerts.mutedMany', { count: muted.length })}{' '}
            <button type="button" onClick={() => setShowMuted(s => !s)} className={LINK_BUTTON} aria-expanded={showMuted}>
              {showMuted ? t('alerts.hideMuted') : t('alerts.showMuted')}
            </button>
          </p>
          {showMuted && (
            <ul aria-label={t('alerts.mutedAria')} className="mt-2 space-y-1">
              {muted.map(alert => (
                <li key={alertId(alert)} className="text-[#00ff9d]/60">
                  {t('alerts.mutedItem', {
                    name: alert.name,
                    what: alert.kind === 'cap' ? t('alerts.mutedShare') : t(`metric.${alert.metric}`),
                    value: formatValue(alert),
                  })}
                  {mutes[alertId(alert)].mode === 'always' ? t('alerts.mutedForGood') : t('alerts.mutedUntil')}.{' '}
                  <button type="button" onClick={() => restore(alert)} className={LINK_BUTTON} aria-label={t('alerts.restoreAlert', { subject: alertLabel(alert, t) })}>
                    {t('alerts.restore')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="text-[10px] text-[#00ff9d]/50 uppercase mt-4 leading-relaxed">
        {t('alerts.rules', { window: CAP_WINDOW, limit: CAP_WARNING_PCT, horizon: CAP_HORIZON_COMMITS, rises: CREEP_RISES, total: CREEP_TOTAL_PCT })}
        {hasComparison && !capRuleApplies && t('alerts.capNeeds', { window: CAP_WINDOW })}
      </p>
      {hasComparison && (
        <p className="text-[10px] text-[#00ff9d]/50 uppercase mt-2 leading-relaxed">
          {storable ? t('alerts.mutedStored') : t('alerts.mutedNotStored')}
        </p>
      )}
      <a href={ALERT_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="inline-block mt-2 text-xs text-[#00ff9d] underline hover:text-white">
        {t('alerts.guide')}
      </a>
    </section>
  );
}

export default memo(TrendAlerts);
