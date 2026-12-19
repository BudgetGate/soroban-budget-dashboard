import { CHANGE_MODES } from '../changeFormat';
import type { ChangeMode } from '../changeFormat';
import type { ChangeBase } from '../metrics';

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
  const onBase = (value: string) =>
    onBaseChange(value.startsWith('commit:') ? { kind: 'commit', commit: value.slice('commit:'.length) } : value === 'first' ? { kind: 'first' } : { kind: 'previous' });
  return (
    <div className="px-6 pt-6 flex flex-col md:flex-row md:items-end gap-4 text-xs">
      <div role="group" aria-label="Show changes as" className="flex items-center gap-2 flex-wrap">
        <span className="text-[#00ff9d] font-bold uppercase tracking-widest">Changes:</span>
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
        Compared with
        <select
          className="glass-input px-3 py-2 ml-2 normal-case font-normal"
          value={baseValue(base)}
          onChange={event => onBase(event.target.value)}
        >
          <option value="previous">The previous snapshot</option>
          <option value="first">The first snapshot</option>
          <optgroup label="A chosen commit">
            {commits.map(c => <option key={c} value={`commit:${c}`}>{c}</option>)}
          </optgroup>
        </select>
      </label>
    </div>
  );
}

export default ChangeControls;
