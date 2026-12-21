import { memo, useMemo } from 'react';
import { GitCommitHorizontal } from 'lucide-react';
import type { Snapshot } from '../api';
import { functionChanges } from '../metrics';
import { useI18n } from '../i18n';

interface FunctionChangesProps {
  snapshots: Snapshot[];
  onSelect: (name: string) => void;
}

function FunctionChanges({ snapshots, onSelect }: FunctionChangesProps) {
  const { t } = useI18n();
  const formatCommit = (commit: string) => (commit === '' ? t('common.notRecorded') : commit);
  const events = useMemo(() => functionChanges(snapshots), [snapshots]);

  return (
    <section
      aria-label={t('changes.title')}
      className="glass-panel p-6 mb-8 font-mono border border-accent/30"
    >
      <div className="flex items-center gap-2 mb-4 text-accent">
        <GitCommitHorizontal className="w-5 h-5" />
        <h2 className="text-sm font-bold tracking-widest uppercase">{t('changes.title')}</h2>
      </div>

      {events.length === 0 ? (
        <p className="text-xs text-accent/80">
          {snapshots.length < 2 ? t('changes.needTwo') : t('changes.none')}
        </p>
      ) : (
        <ul className="space-y-4">
          {[...events].reverse().map((ev, idx) => (
            <li
              key={`${ev.commit}-${ev.generatedAt}-${idx}`}
              className="text-xs text-accent/80 border-l-2 border-accent/40 pl-3 space-y-1"
            >
              <p className="text-accent font-bold uppercase">
                {t('changes.commit', { commit: formatCommit(ev.commit) })}
              </p>

              {ev.added.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-accent uppercase">{t('changes.added')}</span>
                  {ev.added.map(name => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onSelect(name)}
                      className="text-accent underline hover:text-ink"
                      aria-label={t('changes.showHistory', { name })}
                    >
                      {name}
                    </button>
                  ))}
                </p>
              )}

              {ev.removed.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-alert uppercase">{t('changes.removed')}</span>
                  {ev.removed.map(name => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onSelect(name)}
                      className="text-alert underline hover:text-ink"
                      aria-label={t('changes.showHistory', { name })}
                    >
                      {name}
                    </button>
                  ))}
                </p>
              )}

              {ev.renames.length > 0 && (
                <ul className="text-accent/70 space-y-0.5">
                  {ev.renames.map(r => (
                    <li key={`${r.from}-${r.to}-${r.fixtureId}`}>
                      {t('changes.rename', { from: r.from, to: r.to, fixture: r.fixtureId })}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default memo(FunctionChanges);
