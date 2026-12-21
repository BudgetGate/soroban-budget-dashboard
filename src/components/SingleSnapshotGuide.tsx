import { Info } from 'lucide-react';
import type { Snapshot } from '../api';
import { Time } from './Time';
import { useI18n } from '../i18n';

// Shown when the data source has only one snapshot, so the page says what the numbers
// are, which comparisons are unavailable, and how to add more snapshots.
function SingleSnapshotGuide({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useI18n();
  return (
    <div role="note" aria-label={t('single.aria')} className="glass-panel p-6 mb-8 border border-[#00ff9d]/40 bg-[#00ff9d]/5 flex items-start gap-4">
      <Info className="w-6 h-6 text-[#00ff9d] shrink-0" />
      <div className="text-xs text-[#00ff9d]/80 leading-relaxed space-y-2">
        <h2 className="text-sm font-bold text-[#00ff9d] tracking-widest uppercase">{t('single.title')}</h2>
        <p>
          {t('single.p1', { network: snapshot.network || t('single.unknownNetwork') })}{' '}
          {t('single.generated')} <Time value={snapshot.generated_at} />{t('single.p1end')}
        </p>
        <p>
          {t('single.p2a')} <code>history-branch</code> {t('single.p2b')} <code>generated_at</code> {t('single.p2c')}
        </p>
      </div>
    </div>
  );
}

export default SingleSnapshotGuide;
