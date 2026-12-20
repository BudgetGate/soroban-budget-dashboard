import { AlertTriangle } from 'lucide-react';
import { RateLimitError } from '../api';
import type { RefreshState } from '../useHistory';
import { useI18n } from '../i18n';

// Shown above a history that could not be reloaded. It sticks to the top of the window, so it is
// seen wherever the page is scrolled to.
function RefreshFailed({ refresh }: { refresh: Extract<RefreshState, { status: 'failed' }> }) {
  const { t, language } = useI18n();
  const { error, failedAt, loadedAt } = refresh;
  return (
    <div role="alert" aria-label={t('refresh.failedAria')} className="sticky top-2 z-20 border border-[#ff0080] bg-[#1a0510] p-4 flex items-start gap-4 text-xs text-[#ff0080] leading-relaxed">
      <AlertTriangle className="w-5 h-5 shrink-0" />
      <div className="min-w-0 break-words">
        <h2 className="font-bold tracking-widest uppercase mb-1">{t('refresh.failed', { time: failedAt.toLocaleTimeString(language) })}</h2>
        <p>
          {error.message}
          {error instanceof RateLimitError && error.retryAt && ` ${t('refresh.tryAgainAfter', { time: error.retryAt.toLocaleString(language) })}`}
        </p>
        <p className="text-[#00ff9d]">{t('refresh.stillData', { time: loadedAt.toLocaleString(language) })}</p>
      </div>
    </div>
  );
}

export default RefreshFailed;
