import { CHANGE_MODES } from '../changeFormat';
import type { ChangeMode } from '../changeFormat';
import type { ChangeBase } from '../metrics';
import { useI18n } from '../i18n';

interface ChangeControlsProps {
  mode: ChangeMode;
  onModeChange: (mode: ChangeMode) => void;
  base: ChangeBase;
  onBaseChange: (base: ChangeBase) => void;
  // Every snapshot's commit (first seven characters), newest first.
  commits: string[];
}

function baseValue(base: ChangeBase): string {
  return base.kind === 'commit' ? `commit:${base.commit}` : base.kind;
}

// How the tables write a change, and what it is measured against.
function ChangeControls({ mode, onModeChange, base, onBaseChange, commits }: ChangeControlsProps) {
  const { t } = useI18n();
  const onBase = (value: string) =>
    onBaseChange(value.startsWith('commit:') ? { kind: 'commit', commit: value.slice('commit:'.length) } : value === 'first' ? { kind: 'first' } : { kind: 'previous' });
  return (
    <div className="px-6 pt-6 flex flex-col md:flex-row md:items-end gap-4 text-xs">
      <div role="group" aria-label={t('change.aria')} className="flex items-center gap-2 flex-wrap">
        <span className="text-[#00ff9d] font-bold uppercase tracking-widest">{t('change.changes')}</span>
        {CHANGE_MODES.map(m => (
          <button
            key={m.value}
            type="button"
            aria-pressed={mode === m.value}
            onClick={() => onModeChange(m.value)}
            className={`glass-button px-3 py-2 ${mode === m.value ? 'underline font-bold' : ''}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <label className="text-[#00ff9d] font-bold uppercase tracking-widest">
        {t('change.comparedWith')}
        <select
          className="glass-input px-3 py-2 ml-2 normal-case font-normal"
          value={baseValue(base)}
          onChange={event => onBase(event.target.value)}
        >
          <option value="previous">{t('change.previous')}</option>
          <option value="first">{t('change.first')}</option>
          <optgroup label={t('change.chosen')}>
            {commits.map(c => <option key={c} value={`commit:${c}`}>{c}</option>)}
          </optgroup>
        </select>
      </label>
    </div>
  );
}

export default ChangeControls;
