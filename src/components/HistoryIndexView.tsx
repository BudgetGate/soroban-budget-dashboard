import { Layers } from 'lucide-react';
import type { ContractLoad, HistoryIndex } from '../api';
import { metricValue } from '../metrics';
import { shortCommit } from '../notes';

const UNKNOWN = '—';
const integer = new Intl.NumberFormat('en-US');

// An unknown value is written as a dash. A real 0 stays 0: it is never a stand-in for "unknown".
function shown(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? integer.format(value) : UNKNOWN;
}

function availability(contract: ContractLoad): { text: string; bad: boolean } {
  switch (contract.status) {
    case 'ready': return { text: `${contract.history?.snapshots.length ?? 0} snapshots`, bad: false };
    case 'empty': return { text: 'No snapshots', bad: false };
    case 'rate-limited': return { text: `Rate limited: ${contract.error?.message ?? 'try again later'}`, bad: true };
    case 'failed': return { text: `Unavailable: ${contract.error?.message ?? 'could not be read'}`, bad: true };
  }
}

interface HistoryIndexViewProps {
  index: HistoryIndex;
  contracts: ContractLoad[];
  onOpen: (source: string) => void;
}

// The overview of an index: every contract with its latest measurement and its own state. A
// damaged history is named beside the healthy ones, not hidden.
function HistoryIndexView({ index, contracts, onOpen }: HistoryIndexViewProps) {
  const available = contracts.filter(contract => contract.status === 'ready').length;

  return (
    <section className="glass-panel p-6" aria-labelledby="histories-heading">
      <h2 id="histories-heading" className="text-lg font-bold text-[#00ff9d] flex items-center gap-2 uppercase tracking-widest">
        <Layers className="w-5 h-5" aria-hidden="true" />
        Project histories
      </h2>
      <p role="status" className="text-xs text-[#00ff9d]/60 mt-2 uppercase">
        {contracts.length} of {index.entries.length} histories listed · {available} available
        {contracts.length > available && ` · ${contracts.length - available} unavailable`}. Choose one to see its charts and tables.
      </p>
      {index.entries.length === 0 && (
        <p role="note" className="text-xs text-[#ffd400] mt-4">This index lists no histories.</p>
      )}
      <ul className="mt-6 space-y-2" aria-label="Histories in this index">
        {contracts.map(contract => {
          const latest = contract.history?.snapshots[contract.history.snapshots.length - 1];
          const state = availability(contract);
          const metric = (label: string, key: 'cpu_instructions' | 'read_bytes' | 'read_entries') => {
            const value = shown(latest && metricValue(latest, 'all', key));
            return <span aria-label={`${label}: ${value}`}>{value}</span>;
          };
          return (
            <li key={`${contract.name}\u0000${contract.path}`} className="border border-[#00ff9d]/20 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#00ff9d]">{contract.name}</p>
                <p role={state.bad ? 'alert' : undefined} className={`text-xs ${state.bad ? 'text-[#ff0080]' : 'text-[#00ff9d]/70'}`}>{state.text}</p>
                <p className="text-[10px] text-[#00ff9d]/60 uppercase mt-1">
                  Latest {latest && latest.commit_sha ? shortCommit(latest.commit_sha) : UNKNOWN} · CPU {metric('CPU instructions', 'cpu_instructions')} instructions · read {metric('Read bytes', 'read_bytes')} bytes · entries {metric('All entries', 'read_entries')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpen(contract.source)}
                disabled={contract.status !== 'ready'}
                aria-label={`Show history of ${contract.name}`}
                className="glass-button px-3 py-1 text-xs uppercase whitespace-nowrap disabled:opacity-40"
              >
                Open history
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default HistoryIndexView;
