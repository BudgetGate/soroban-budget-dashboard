import { useEffect, useId, useRef, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { DOCS_URL } from '../metricHelp';
import type { MetricHelp } from '../metricHelp';

const WIDTH = 288;

// A small "about this" button next to a title or a column header. It opens a short explanation
// on a click, a tap, or Enter and Space, and closes with Escape, another click or a scroll.
function HelpTip({ help }: { help: MetricHelp }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const toggle = () => {
    if (!open && button.current) {
      // Fixed, so that a table's own scrolling box does not cut the panel off.
      const rect = button.current.getBoundingClientRect();
      const width = Math.min(WIDTH, window.innerWidth - 16);
      setPlace({ top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) });
    }
    setOpen(!open);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`About ${help.label}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
        className="inline-flex align-middle ml-1 p-1 text-soft hover:text-accent normal-case"
      >
        <CircleHelp className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role="region"
          aria-label={`Explanation of ${help.label}`}
          style={{ position: 'fixed', top: place.top, left: place.left, width: Math.min(WIDTH, window.innerWidth - 16) }}
          className="z-50 p-3 bg-surface border border-accent/60 text-xs text-soft font-mono font-normal normal-case tracking-normal leading-relaxed text-left whitespace-normal shadow-[0_0_20px_color-mix(in_srgb,var(--accent)_20%,transparent)]"
        >
          <p>{help.text}</p>
          <a className="block mt-2 underline text-accent" href={DOCS_URL} target="_blank" rel="noreferrer">
            More in the docs
          </a>
        </div>
      )}
    </>
  );
}

export default HelpTip;
