import { AlertTriangle } from 'lucide-react';
import { RateLimitError } from '../api';
import type { RefreshState } from '../useHistory';

// Shown above a history that could not be reloaded. It sticks to the top of the window, so it is
// seen wherever the page is scrolled to.
function RefreshFailed({ refresh }: { refresh: Extract<RefreshState, { status: 'failed' }> }) {
  const { error, failedAt, loadedAt } = refresh;
  return (
    <div role="alert" aria-label="Refresh failed" className="sticky top-2 z-20 border border-alert bg-[color-mix(in_srgb,var(--alert)_12%,var(--surface))] p-4 flex items-start gap-4 text-xs text-alert leading-relaxed">
      <AlertTriangle className="w-5 h-5 shrink-0" />
      <div className="min-w-0 break-words">
        <h2 className="font-bold tracking-widest uppercase mb-1">Refresh failed at {failedAt.toLocaleTimeString()}</h2>
        <p>
          {error.message}
          {error instanceof RateLimitError && error.retryAt && ` Try again after ${error.retryAt.toLocaleString()}.`}
        </p>
        <p className="text-accent">This is still the data loaded at {loadedAt.toLocaleString()}.</p>
      </div>
    </div>
  );
}

export default RefreshFailed;
