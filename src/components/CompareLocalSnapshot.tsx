import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { Snapshot, SnapshotHistory } from '../api';
import { parseLocalSnapshot } from '../api';
import { compareFunctionNames, functionHistory, METRIC_KEYS } from '../metrics';
import { formatChange } from '../changeFormat';
import { shortCommit } from '../notes';

interface LocalEntry {
  id: string;
  name: string;
  snapshot: Snapshot;
}

const integer = new Intl.NumberFormat('en-US');

// Unknown stays unknown; a real 0 is written as 0, never as a stand-in for a missing value.
function formatValue(value: number | null): string {
  return value === null ? 'not reported' : integer.format(value);
}

interface CompareLocalSnapshotProps {
  // The history on the page. The local file is only ever added beside it, never uploaded or made
  // part of the online history's own state.
  history: SnapshotHistory | null;
}

function CompareLocalSnapshot({ history }: CompareLocalSnapshotProps) {
  const [entries, setEntries] = useState<LocalEntry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const counter = useRef(0);
  const active = entries.find(entry => entry.id === activeId) ?? entries.at(-1) ?? null;

  const add = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Picking the same file again is a new comparison, so the input is cleared first.
    event.target.value = '';
    if (!file || !history) return;
    setError(null);
    try {
      // Reading the chosen file in the browser is the only thing done with it. There is no fetch,
      // no form submission and no upload; no token is read or sent anywhere.
      const snapshot = parseLocalSnapshot(await file.text(), history.snapshots.at(-1)?.network);
      const id = `local-${++counter.current}`;
      setEntries(current => [...current, { id, name: file.name, snapshot }]);
      setActiveId(id);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const remove = (id: string) => {
    const next = entries.filter(entry => entry.id !== id);
    setEntries(next);
    if (activeId === id) setActiveId(next.at(-1)?.id ?? null);
    setError(null);
  };

  // The snapshot the history ends on is the base of every comparison. functionHistory with that
  // commit as a fixed base gives null changes when a function is not in that latest snapshot.
  const comparisons = useMemo(() => {
    if (!history || !active) return [];
    const baseCommit = history.snapshots[history.snapshots.length - 1].commit_sha.substring(0, 7);
    const snapshots = [...history.snapshots, active.snapshot];
    const names = [...new Set(snapshots.flatMap(snapshot => snapshot.functions.map(fn => fn.name)))].sort(compareFunctionNames);
    return names.map(name => {
      const rows = functionHistory(snapshots, name, { kind: 'commit', commit: baseCommit });
      return { name, row: rows[rows.length - 1], historyRow: rows[rows.length - 2] };
    });
  }, [history, active]);

  return (
    <section className="p-6 bg-black/40 border border-[#00ff9d]/20" aria-label="Compare local snapshot">
      <h3 className="text-sm font-bold text-[#00ff9d] uppercase tracking-widest mb-1">Compare local snapshot</h3>
      <p className="text-[10px] text-[#00ff9d]/50 uppercase mb-4">
        Add a snapshot from core's --output-json to compare it with the latest history snapshot. The file stays in this browser: nothing is uploaded.
      </p>

      {!history && (
        <p role="note" className="text-xs text-[#ffd400] mb-3">Load a history first.</p>
      )}
      <label htmlFor="local-snapshot-file" className="block text-[10px] text-[#00ff9d] uppercase tracking-widest mb-1">Local snapshot file (JSON, from --output-json)</label>
      <input
        id="local-snapshot-file"
        type="file"
        accept=".json,application/json"
        onChange={add}
        className="glass-input text-[#00ff9d] text-xs p-2 w-full outline-none font-mono"
      />

      {error && (
        <p role="alert" className="mt-4 text-xs text-[#ff0080] border-l-2 border-[#ff0080] pl-3 py-1">{error}</p>
      )}

      {entries.length > 0 && (
        <>
          <ul aria-label="Local snapshots" className="mt-4 space-y-2">
            {entries.map(entry => (
              <li key={entry.id} className="flex flex-wrap items-center gap-2 border border-[#ff0080]/40 bg-[#ff0080]/5 p-2 text-xs">
                <span className="text-[10px] font-bold tracking-widest text-[#ff0080] border border-[#ff0080] px-1">LOCAL</span>
                <span className="text-[#00ff9d] break-all">{entry.name} · commit {shortCommit(entry.snapshot.commit_sha) || 'not recorded'}</span>
                <button
                  type="button"
                  onClick={() => remove(entry.id)}
                  aria-label={`Remove local snapshot ${entry.name}`}
                  className="glass-button ml-auto px-2 py-1 text-xs"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>

          <label className="flex flex-wrap items-center gap-2 mt-4 text-[10px] text-[#00ff9d] uppercase tracking-widest">
            Local preview
            <select
              value={active?.id ?? ''}
              onChange={event => setActiveId(event.target.value)}
              aria-label="Local snapshot preview"
              className="glass-input text-[#00ff9d] text-xs p-2 font-mono normal-case tracking-normal"
            >
              {entries.map(entry => (
                <option key={entry.id} value={entry.id}>
                  Local: {entry.name} ({shortCommit(entry.snapshot.commit_sha) || 'no commit'})
                </option>
              ))}
            </select>
          </label>

          {comparisons.length === 0 ? (
            <p className="text-xs text-[#00ff9d]/70 mt-4">The local snapshot has no functions to compare.</p>
          ) : (
            <div className="overflow-x-auto mt-4">
              <table className="w-full border-collapse font-mono">
                <caption className="sr-only">Per-function changes from the latest history snapshot to the local snapshot</caption>
                <thead>
                  <tr className="border-b border-[#00ff9d]/20">
                    <th scope="col" className="px-3 py-2 text-[10px] text-[#00ff9d]/60 uppercase tracking-widest font-normal text-left">Function</th>
                    <th scope="col" className="px-3 py-2 text-[10px] text-[#00ff9d]/60 uppercase tracking-widest font-normal text-left">Metric</th>
                    <th scope="col" className="px-3 py-2 text-[10px] text-[#00ff9d]/60 uppercase tracking-widest font-normal text-right">History latest</th>
                    <th scope="col" className="px-3 py-2 text-[10px] text-[#ff0080] uppercase tracking-widest font-normal text-right">Local snapshot <span className="border border-[#ff0080] px-1 ml-1">LOCAL</span></th>
                    <th scope="col" className="px-3 py-2 text-[10px] text-[#00ff9d]/60 uppercase tracking-widest font-normal text-right">Local vs history</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.map(({ name, row, historyRow }) => METRIC_KEYS.map(key => {
                    const after = row.values[key];
                    const before = historyRow?.values[key] ?? null;
                    const change = row.change[key];
                    const text = change === null ? 'not reported' : formatChange(key, { delta: change, pct: row.changePct[key], base: row.base[key] }, 'both');
                    return (
                      <tr key={`${name}\u0000${key}`} className="border-b border-[#00ff9d]/10">
                        {key === METRIC_KEYS[0] && (
                          <th scope="rowgroup" rowSpan={METRIC_KEYS.length} className="px-3 py-2 text-xs align-top text-[#00ff9d] font-bold text-left">{name}</th>
                        )}
                        <th scope="row" className="px-3 py-2 text-xs font-normal text-[#00ff9d]/70 text-left">{key.replace(/_/g, ' ')}</th>
                        <td className="px-3 py-2 text-xs text-right tabular-nums">{formatValue(before)}</td>
                        <td className="px-3 py-2 text-xs text-right tabular-nums text-[#ff0080]">{formatValue(after)}</td>
                        <td className="px-3 py-2 text-xs text-right tabular-nums">{text ?? 'not reported'}</td>
                      </tr>
                    );
                  }))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default CompareLocalSnapshot;
