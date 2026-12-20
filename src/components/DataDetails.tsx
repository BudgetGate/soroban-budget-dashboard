import { useMemo, useState } from 'react';
import { AlertTriangle, ClipboardCopy, Database } from 'lucide-react';
import type { SnapshotHistory } from '../api';
import { countsText, dataDetails, detailsText } from '../dataDetails';
import { useI18n } from '../i18n';

type CopyState = 'idle' | 'copied' | 'failed';

// A folded panel with what was loaded: source, snapshots, period, networks, versions, functions,
// and oddities in the history. Its text can be copied into a bug report.
function DataDetails({ source, history }: { source: string; history: SnapshotHistory }) {
  const { t } = useI18n();
  const details = useMemo(() => dataDetails(source, history), [source, history]);
  const text = useMemo(() => detailsText(details), [details]);
  const [copy, setCopy] = useState<{ text: string; state: CopyState }>({ text: '', state: 'idle' });
  // A new history resets the copy message.
  const copyState = copy.text === text ? copy.state : 'idle';

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopy({ text, state: 'copied' });
    } catch {
      setCopy({ text, state: 'failed' });
    }
  };

  const count = details.oddities.length;
  const rows: [string, string][] = [
    [t('details.source'), details.source],
    [t('details.snapshots'), String(details.snapshots)],
    [t('details.period'), details.period ? t('details.periodRange', { from: details.period.from, to: details.period.to }) : t('details.noTimes')],
    [t('details.networks'), countsText(details.networks, details.snapshots)],
    [t('details.schemaVersions'), countsText(details.schemaVersions, details.snapshots)],
    [t('details.functions'), t('details.functionsValue', { count: details.functions, latest: details.latestFunctions })],
  ];

  return (
    <details className="glass-panel mb-8 border border-[#00ff9d]/20 text-xs font-mono">
      <summary className="cursor-pointer px-4 py-3 text-[#00ff9d] hover:bg-[#00ff9d]/10 flex items-center gap-2">
        <Database className="w-4 h-4 shrink-0" aria-hidden />
        <span className="font-bold uppercase tracking-widest">{t('details.title')}</span>
        <span className="text-[#00ff9d]/60">
          · {t(details.snapshots === 1 ? 'details.snapshotOne' : 'details.snapshotMany', { count: details.snapshots })} ·{' '}
          {count === 0 ? t('details.noOddities') : <span className="text-[#ff0080]">{t(count === 1 ? 'details.oddityOne' : 'details.oddityMany', { count })}</span>}
        </span>
      </summary>
      <div className="px-4 pb-4">
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 mb-3">
          {rows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-[#00ff9d]/60 uppercase tracking-widest text-[10px] pt-0.5">{term}</dt>
              <dd className="text-[#00ff9d] break-all">{value}</dd>
            </div>
          ))}
        </dl>
        {count === 0 ? (
          <p className="text-[#00ff9d]/70 mb-3">{t('details.noneFound')}</p>
        ) : (
          <ul aria-label={t('details.oddities')} className="space-y-1 mb-3">
            {details.oddities.map(o => (
              <li key={o} className="text-[#ff0080] flex items-start gap-2">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" aria-hidden /> <span>{o}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={copyText} className="glass-button px-3 py-1.5 text-[10px] uppercase tracking-widest flex items-center gap-2">
            <ClipboardCopy className="w-3 h-3" aria-hidden /> {t('details.copy')}
          </button>
          <span role="status" className="text-[10px] text-[#00ff9d]/70">
            {copyState === 'copied' && t('details.copied')}
            {copyState === 'failed' && t('details.copyBlocked')}
          </span>
        </div>
        {copyState === 'failed' && (
          <textarea
            readOnly
            aria-label={t('details.textAria')}
            value={text}
            rows={text.split('\n').length}
            className="glass-input w-full mt-3 p-2 text-[10px] text-[#00ff9d] font-mono"
            onFocus={event => event.currentTarget.select()}
          />
        )}
      </div>
    </details>
  );
}

export default DataDetails;
