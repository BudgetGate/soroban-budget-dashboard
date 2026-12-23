import { AlertTriangle, RotateCcw } from 'lucide-react';
import { RateLimitError } from '../api';
import type { AutoReloadStopped } from '../useAutoReload';

// Shown instead of the plain refresh banner when the automatic reload turned itself off after
// repeated errors. It sticks to the top of the window, so it is seen wherever the page is
// scrolled to.
function AutoReloadStopped({ stopped, onRetry }: { stopped: AutoReloadStopped; onRetry: () => void }) {
  const { error, failures, failedAt, loadedAt } = stopped;
  return (
    <div role="alert" aria-label="Automatic reload stopped" className="sticky top-2 z-20 border border-[#ff0080] bg-[#1a0510] p-4 flex items-start gap-4 text-xs text-[#ff0080] leading-relaxed">
      <AlertTriangle className="w-5 h-5 shrink-0" />
      <div className="min-w-0 break-words">
        <h2 className="font-bold tracking-widest uppercase mb-1">Automatic reload stopped after {failures} failed reloads</h2>
        <p>
          The last one at {failedAt.toLocaleTimeString()} failed: {error.message}
          {error instanceof RateLimitError && error.retryAt && ` Try again after ${error.retryAt.toLocaleString()}.`}
        </p>
        <p className="text-[#00ff9d]">This is still the data loaded at {loadedAt.toLocaleString()}.</p>
        <button type="button" onClick={onRetry} className="glass-button px-4 py-2 mt-3 flex items-center gap-2 whitespace-nowrap">
          <RotateCcw className="w-4 h-4" />
          Retry automatic reload
        </button>
      </div>
    </div>
  );
}

export default AutoReloadStopped;
