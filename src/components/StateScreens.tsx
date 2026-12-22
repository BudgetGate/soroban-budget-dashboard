import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle, Clock, RefreshCw, Settings } from 'lucide-react';
import type { LoadProgress, RateLimitError } from '../api';
import { copyText } from '../copyText';
import { errorReport } from '../fetchFailure';
import { Time } from './Time';
import { useI18n } from '../i18n';

// How long a load runs before the reader can cancel it (#109).
export const CANCEL_DELAY_MS = 3000;

export function LoadingScreen({ progress, onCancel }: { progress?: LoadProgress | null; onCancel?: () => void }) {
  // Progress is shown only when loading takes more than a moment, so fast reads do not blink.
  const [showProgress, setShowProgress] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  useEffect(() => {
    const progressTimer = window.setTimeout(() => setShowProgress(true), 400);
    const cancelTimer = window.setTimeout(() => setShowCancel(true), CANCEL_DELAY_MS);
    return () => {
      window.clearTimeout(progressTimer);
      window.clearTimeout(cancelTimer);
    };
  }, []);
  const percent = progress?.total ? Math.min(100, Math.round((progress.received / progress.total) * 100)) : null;
  return (
    <div className="glass-panel flex flex-col items-center justify-center h-80 text-accent">
      <RefreshCw className="w-10 h-10 animate-spin mb-6 text-accent" />
      <p className="text-sm tracking-widest uppercase animate-pulse">Loading the data...</p>
      {showProgress && (
        <div role="status" aria-label="Loading progress" className="w-64 mt-4 text-center text-[10px] uppercase text-accent/80">
          {progress ? (
            <>
              <progress
                className="w-full h-1"
                value={percent ?? undefined}
                max={percent !== null ? 100 : undefined}
                aria-label="History download progress"
              />
              <p className="mt-2">
                {percent !== null
                  ? `${percent}% of ${Math.round((progress.total ?? 0) / 1024)} KiB`
                  : `${Math.round(progress.received / 1024)} KiB read`}
              </p>
            </>
          ) : (
            <p>Still reading the history...</p>
          )}
        </div>
      )}
      {showCancel && onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="glass-button mt-4 px-4 py-2 text-xs uppercase tracking-widest"
        >
          Cancel loading
        </button>
      )}
    </div>
  );
}

export function RateLimitedScreen({ error }: { error: RateLimitError }) {
  const { t } = useI18n();
  return (
    <div className="glass-panel p-12 text-center text-accent">
      <Clock className="w-12 h-12 mx-auto mb-4 opacity-60" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">{t('app.tooManyRequests')}</h2>
      <p className="text-sm text-accent/80">{error.message}</p>
      <p className="text-sm text-accent/80 mt-2">
        {error.retryAt ? <>{t('app.tryAgainAfter')} <Time value={error.retryAt} />.</> : t('app.tryAgainLater')}
      </p>
    </div>
  );
}

// What went wrong in words a bug report can carry, without any address's query or token (#107).
function TechnicalDetails({ error }: { error: Error }) {
  const report = useMemo(() => errorReport(error), [error]);
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <details className="mt-4 text-left text-xs text-accent/80">
      <summary className="cursor-pointer uppercase tracking-widest text-alert">Technical details</summary>
      <pre aria-label="Technical details" className="mt-2 p-3 border border-alert/30 whitespace-pre-wrap break-all font-mono">{report}</pre>
      <button
        type="button"
        onClick={() => { void copyText(report).then(setCopied); }}
        className="glass-button mt-2 px-3 py-2 text-xs uppercase"
      >
        Copy details
      </button>
      <span role="status" className="ml-3">
        {copied === true && 'Copied.'}
        {copied === false && 'Could not copy: select the text above and copy it.'}
      </span>
    </details>
  );
}

export function ErrorScreen({ error, action }: { error: Error; action?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="bg-alert/10 border border-alert p-8 text-center text-alert backdrop-blur-xl shadow-[0_0_30px_color-mix(in srgb, var(--alert) 20%, transparent)]">
      <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-alert animate-pulse" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">{t('app.loadErrorTitle')}</h2>
      <p className="text-alert/80 text-sm">{error.message}</p>
      {action}
      <TechnicalDetails error={error} />
    </div>
  );
}

export function EmptyScreen() {
  const { t } = useI18n();
  return (
    <div className="glass-panel p-12 text-center text-accent/50">
      <Settings className="w-12 h-12 mx-auto mb-4 opacity-40" />
      <h2 className="text-xl font-bold text-accent mb-2 tracking-widest uppercase">{t('app.emptyTitle')}</h2>
      <p className="text-sm">{t('app.emptyBody')}</p>
    </div>
  );
}
