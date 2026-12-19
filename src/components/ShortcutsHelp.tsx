import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { SHORTCUTS } from '../shortcuts';

interface ShortcutsHelpProps {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onClose: () => void;
}

// A modal list of the keyboard shortcuts. Focus moves into it when it opens, stays inside while
// it is open, and goes back to where it was when it closes (Escape or Close).
function ShortcutsHelp({ enabled, onEnabledChange, onClose }: ShortcutsHelpProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => returnTo?.focus();
  }, []);

  const keepFocusInside = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button, input')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        className="glass-panel w-full max-w-md p-6 font-mono"
        style={{ backgroundColor: '#030303' }}
        onClick={event => event.stopPropagation()}
        onKeyDown={keepFocusInside}
      >
        <h2 id="shortcuts-title" className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-4">Keyboard shortcuts</h2>
        <dl className="space-y-2 text-xs mb-4">
          {SHORTCUTS.map(s => (
            <div key={s.key} className="flex items-center gap-4">
              <dt className="w-8 shrink-0"><kbd className="border border-[#00ff9d]/60 px-2 py-0.5 text-[#00ff9d]">{s.key}</kbd></dt>
              <dd className="text-[#00ff9d]/80">{s.label}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[10px] text-[#00ff9d]/60 uppercase mb-4">
          They do nothing while you type in a field, or with Ctrl, Alt or Cmd held.
        </p>
        <label className="flex items-center gap-2 text-xs text-[#00ff9d] mb-4 cursor-pointer">
          <input type="checkbox" className="accent-[#00ff9d]" checked={enabled} onChange={event => onEnabledChange(event.target.checked)} />
          Use keyboard shortcuts
        </label>
        <button ref={closeRef} type="button" onClick={onClose} className="glass-button px-4 py-2 text-xs">Close</button>
      </div>
    </div>
  );
}

export default ShortcutsHelp;
