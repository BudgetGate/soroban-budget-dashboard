import { memo, useMemo } from 'react';
import { GitCommitHorizontal } from 'lucide-react';
import type { Snapshot } from '../api';
import { functionChanges } from '../metrics';

interface FunctionChangesProps {
  snapshots: Snapshot[];
  onSelect: (name: string) => void;
}

function formatCommit(commit: string): string {
  return commit === '' ? 'not recorded' : commit;
}

/**
 * Lists commits where functions were added or removed, with possible rename suggestions.
 */
function FunctionChanges({ snapshots, onSelect }: FunctionChangesProps) {
  const events = useMemo(() => functionChanges(snapshots), [snapshots]);

  return (
    <section
      aria-label="Function changes"
      className="glass-panel p-6 mb-8 font-mono border border-accent/30"
    >
      <div className="flex items-center gap-2 mb-4 text-accent">
        <GitCommitHorizontal className="w-5 h-5" />
        <h2 className="text-sm font-bold tracking-widest uppercase">Function changes</h2>
      </div>

      {events.length === 0 ? (
        <p className="text-xs text-soft">
          {snapshots.length < 2
            ? 'At least two snapshots are needed to detect added or removed functions.'
            : 'No functions were added or removed across the recorded commits.'}
        </p>
      ) : (
        <ul className="space-y-4">
          {[...events].reverse().map((ev, idx) => (
            <li
              key={`${ev.commit}-${ev.generatedAt}-${idx}`}
              className="text-xs text-soft border-l-2 border-accent/40 pl-3 space-y-1"
            >
              <p className="text-accent font-bold uppercase">
                Commit {formatCommit(ev.commit)}
              </p>

              {ev.added.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-accent uppercase">Added:</span>
                  {ev.added.map(name => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onSelect(name)}
                      className="text-accent underline hover:text-ink"
                      aria-label={`Show history of ${name}`}
                    >
                      {name}
                    </button>
                  ))}
                </p>
              )}

              {ev.removed.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-alert uppercase">Removed:</span>
                  {ev.removed.map(name => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onSelect(name)}
                      className="text-alert underline hover:text-ink"
                      aria-label={`Show history of ${name}`}
                    >
                      {name}
                    </button>
                  ))}
                </p>
              )}

              {ev.renames.length > 0 && (
                <ul className="text-soft space-y-0.5">
                  {ev.renames.map(r => (
                    <li key={`${r.from}-${r.to}-${r.fixtureId}`}>
                      Possible rename: {r.from} → {r.to} (fixture {r.fixtureId})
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
