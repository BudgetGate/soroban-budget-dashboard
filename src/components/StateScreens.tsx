import { AlertTriangle, Clock, RefreshCw, Settings } from 'lucide-react';
import type { RateLimitError } from '../api';
import { Time } from './Time';
import { useI18n } from '../i18n';

export function LoadingScreen() {
  const { t } = useI18n();
  return (
    <div className="glass-panel flex flex-col items-center justify-center h-80 text-[#00ff9d]">
      <RefreshCw className="w-10 h-10 animate-spin mb-6 text-[#00ff9d]" />
      <p className="text-sm tracking-widest uppercase animate-pulse">{t('app.loading')}</p>
    </div>
  );
}

export function RateLimitedScreen({ error }: { error: RateLimitError }) {
  const { t } = useI18n();
  return (
    <div className="glass-panel p-12 text-center text-[#00ff9d]">
      <Clock className="w-12 h-12 mx-auto mb-4 opacity-60" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">{t('app.tooManyRequests')}</h2>
      <p className="text-sm text-[#00ff9d]/80">{error.message}</p>
      <p className="text-sm text-[#00ff9d]/80 mt-2">
        {error.retryAt ? <>{t('app.tryAgainAfter')} <Time value={error.retryAt} />.</> : t('app.tryAgainLater')}
      </p>
    </div>
  );
}

export function ErrorScreen({ error }: { error: Error }) {
  const { t } = useI18n();
  return (
    <div className="bg-[#ff0080]/10 border border-[#ff0080] p-8 text-center text-[#ff0080] backdrop-blur-xl shadow-[0_0_30px_rgba(255,0,128,0.2)]">
      <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-[#ff0080] animate-pulse" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">{t('app.loadErrorTitle')}</h2>
      <p className="text-[#ff0080]/80 text-sm">{error.message}</p>
    </div>
  );
}

export function EmptyScreen() {
  const { t } = useI18n();
  return (
    <div className="glass-panel p-12 text-center text-[#00ff9d]/50">
      <Settings className="w-12 h-12 mx-auto mb-4 opacity-40" />
      <h2 className="text-xl font-bold text-[#00ff9d] mb-2 tracking-widest uppercase">{t('app.emptyTitle')}</h2>
      <p className="text-sm">{t('app.emptyBody')}</p>
    </div>
  );
}
