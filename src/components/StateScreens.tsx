import { AlertTriangle, Clock, RefreshCw, Settings } from 'lucide-react';
import type { RateLimitError } from '../api';
import { Time } from './Time';

export function LoadingScreen() {
  return (
    <div className="glass-panel flex flex-col items-center justify-center h-80 text-accent">
      <RefreshCw className="w-10 h-10 animate-spin mb-6 text-accent" />
      <p className="text-sm tracking-widest uppercase animate-pulse">Loading the data...</p>
    </div>
  );
}

export function RateLimitedScreen({ error }: { error: RateLimitError }) {
  return (
    <div className="glass-panel p-12 text-center text-accent">
      <Clock className="w-12 h-12 mx-auto mb-4 opacity-60" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">Too many requests</h2>
      <p className="text-sm text-soft">{error.message}</p>
      <p className="text-sm text-soft mt-2">
        {error.retryAt ? <>Try again after <Time value={error.retryAt} />.</> : 'Try again later.'}
      </p>
    </div>
  );
}

export function ErrorScreen({ error }: { error: Error }) {
  return (
    <div className="bg-alert/10 border border-alert p-8 text-center text-alert backdrop-blur-xl shadow-[0_0_30px_color-mix(in_srgb,var(--alert)_20%,transparent)]">
      <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-alert animate-pulse" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">The data could not be loaded</h2>
      <p className="text-alert-soft text-sm">{error.message}</p>
    </div>
  );
}

export function EmptyScreen() {
  return (
    <div className="glass-panel p-12 text-center text-dim">
      <Settings className="w-12 h-12 mx-auto mb-4 opacity-40" />
      <h2 className="text-xl font-bold text-accent mb-2 tracking-widest uppercase">No snapshots</h2>
      <p className="text-sm">This data source has no snapshots to show. Check the address above.</p>
    </div>
  );
}
