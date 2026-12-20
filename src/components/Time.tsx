import { useContext, useSyncExternalStore } from 'react';
import { Globe } from 'lucide-react';
import { formatTime, isRecent, localZoneName } from '../time';
import { TimeSettingsContext } from '../timeContext';
import { useI18n } from '../i18n';
import type { TimeSettings, TimeStyle, TimeZoneChoice } from '../time';

// One clock for every "how long ago" on the page. Only the <Time> elements that show one listen
// to it, so the charts and tables around them are not drawn again when it ticks.
export const TICK_MS = 30_000;
const listeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribeToClock(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach(l => l());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const noSubscription = () => () => {};

function readClock() {
  // Without a running clock, catch up at most once per tick, so the value is stable while rendering.
  if (!timer && Math.abs(Date.now() - now) >= TICK_MS) now = Date.now();
  return now;
}

interface TimeProps {
  value: unknown;
  // Leave out the "how long ago", e.g. in long tables where it would repeat.
  relative?: boolean;
}

// A time as the reader chose to see it, with its zone, and how long ago it was when recent. The
// exact time is the visible text, so screen readers and keyboards get it without hovering.
export function Time({ value, relative = true }: TimeProps) {
  const { t } = useI18n();
  const settings = useContext(TimeSettingsContext);
  const live = relative && isRecent(value);
  const clock = useSyncExternalStore(live ? subscribeToClock : noSubscription, readClock, readClock);
  const time = formatTime(value, settings, clock);
  if (!time.iso) return <>{t('common.notRecorded')}</>;
  return (
    <time dateTime={time.iso}>
      {time.text}
      {relative && time.relative && ` (${time.relative})`}
    </time>
  );
}

const groupButton = (active: boolean) =>
  `glass-button px-2 py-1 text-[10px] uppercase tracking-widest ${active ? '' : 'opacity-60'}`;

// The switch between the reader's zone and UTC, and between a readable and a sortable form.
export function TimeControls({ settings, onChange }: { settings: TimeSettings; onChange: (change: Partial<TimeSettings>) => void }) {
  const { t } = useI18n();
  const zones: { value: TimeZoneChoice; label: string }[] = [
    { value: 'local', label: t('times.local', { zone: localZoneName() }) },
    { value: 'utc', label: t('times.utc') },
  ];
  const styles: { value: TimeStyle; label: string; title: string }[] = [
    { value: 'readable', label: t('times.readable'), title: t('times.readableTitle') },
    { value: 'sortable', label: t('times.sortable'), title: t('times.sortableTitle') },
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-[#00ff9d]/70 uppercase tracking-widest font-mono">
      <span className="flex items-center gap-1">
        <Globe className="w-3 h-3" aria-hidden /> {t('times.label')}
      </span>
      <div role="group" aria-label={t('times.zone')} className="flex flex-wrap gap-1">
        {zones.map(z => (
          <button key={z.value} type="button" aria-pressed={settings.zone === z.value} onClick={() => onChange({ zone: z.value })} className={groupButton(settings.zone === z.value)}>
            {z.label}
          </button>
        ))}
      </div>
      <div role="group" aria-label={t('times.format')} className="flex flex-wrap gap-1">
        {styles.map(s => (
          <button key={s.value} type="button" aria-pressed={settings.style === s.value} aria-description={s.title} onClick={() => onChange({ style: s.value })} className={groupButton(settings.style === s.value)}>
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
