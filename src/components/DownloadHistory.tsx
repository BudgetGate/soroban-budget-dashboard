import { Download } from 'lucide-react';
import type { SnapshotHistory } from '../api';
import { historyFileName, historyFileText } from '../historyFile';
import type { Selection } from '../historyFile';

function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser reads the file after the click, so the address has to last a moment longer.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface DownloadHistoryProps {
  history: SnapshotHistory;
  source: string;
  // What the charts show now.
  selection: Selection;
}

// Saves the loaded history, or the part of it in the charts, as a file the dashboard can load.
function DownloadHistory({ history, source, selection }: DownloadHistoryProps) {
  const total = history.snapshots.length;
  const count = selection.endIndex - selection.startIndex + 1;
  const whole = selection.functions.length === 0 && count === total;
  const save = (part?: Selection) =>
    saveFile(historyFileName(source, part !== undefined, new Date()), historyFileText(history, !source, part));

  return (
    <div role="group" aria-label="Download" className="px-6 py-4 border-b border-[#00ff9d]/20 flex flex-wrap items-center gap-3 text-xs">
      <span className="text-[#00ff9d] font-bold uppercase tracking-widest flex items-center gap-2">
        <Download className="w-4 h-4" />
        DOWNLOAD:
      </span>
      <button type="button" onClick={() => save()} className="glass-button px-3 py-1">Whole history</button>
      <button
        type="button"
        onClick={() => save(selection)}
        disabled={whole}
        className="glass-button px-3 py-1 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Only what is shown
      </button>
      <p className="w-full text-[10px] text-[#00ff9d]/60 uppercase">
        {whole ? (
          'The whole history is shown. Choose functions or a range to save only a part.'
        ) : (
          <>
            Shown: {count} of {total} snapshots,{' '}
            {selection.functions.length > 0 ? <span className="normal-case">{selection.functions.join(', ')}</span> : 'all functions'}. The file says it is a part.
          </>
        )}
      </p>
    </div>
  );
}

export default DownloadHistory;
