import { Hash } from 'lucide-react';
import type { ShownNumber, NumberSettings } from '../numbers';
import { useI18n } from '../i18n';

// A number as the reader chose to see it. Screen readers get the whole value and its unit, the
// tooltip shows it too, and copying takes the exact number (see copyExactNumbers).
export function Num({ shown }: { shown: ShownNumber }) {
  return (
    <span data-copy={shown.copied} title={shown.exact} className="tabular-nums">
      <span aria-hidden="true">{shown.text}</span>
      <span className="sr-only">{shown.exact}</span>
    </span>
  );
}

const groupButton = (active: boolean) =>
  `glass-button px-2 py-1 text-[10px] uppercase tracking-widest ${active ? '' : 'opacity-60'}`;

// The switch between compact and exact numbers, and between bytes and KiB.
export function NumberControls({ settings, onChange }: { settings: NumberSettings; onChange: (change: Partial<NumberSettings>) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-[#00ff9d]/70 uppercase tracking-widest font-mono mb-4">
      <span className="flex items-center gap-1">
        <Hash className="w-3 h-3" aria-hidden /> {t('numbers.label')}
      </span>
      <div role="group" aria-label={t('numbers.form')} className="flex flex-wrap gap-1">
        <button type="button" aria-pressed={settings.compact} onClick={() => onChange({ compact: true })} className={groupButton(settings.compact)}>
          {t('numbers.compact')}
        </button>
        <button type="button" aria-pressed={!settings.compact} onClick={() => onChange({ compact: false })} className={groupButton(!settings.compact)}>
          {t('numbers.exact')}
        </button>
      </div>
      <div role="group" aria-label={t('numbers.byteUnit')} className="flex flex-wrap gap-1">
        <button type="button" aria-pressed={!settings.kib} onClick={() => onChange({ kib: false })} className={groupButton(!settings.kib)}>
          {t('numbers.bytes')}
        </button>
        <button type="button" aria-pressed={settings.kib} onClick={() => onChange({ kib: true })} className={groupButton(settings.kib)}>
          {t('numbers.kib')}
        </button>
      </div>
      <span className="normal-case tracking-normal text-[#00ff9d]/50">{t('numbers.exactNote')}</span>
    </div>
  );
}
