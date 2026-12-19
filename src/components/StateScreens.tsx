import { AlertTriangle, Clock, Settings } from 'lucide-react';
import type { RateLimitError } from '../api';

// Loading lives in LoadingSkeleton: an outline of the page, not a spinner in a box.

export function RateLimitedScreen({ error }: { error: RateLimitError }) {
  return (
    <div className="glass-panel p-12 text-center text-[#00ff9d]">
      <Clock className="w-12 h-12 mx-auto mb-4 opacity-60" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">RATE_LIMITED</h2>
      <p className="text-sm text-[#00ff9d]/80">{error.message}</p>
      <p className="text-sm text-[#00ff9d]/80 mt-2">
        {error.retryAt ? `Try again after ${error.retryAt.toLocaleString()}.` : 'Try again later.'}
      </p>
    </div>
  );
}

export function ErrorScreen({ error }: { error: Error }) {
  return (
    <div className="bg-[#ff0080]/10 border border-[#ff0080] p-8 text-center text-[#ff0080] backdrop-blur-xl shadow-[0_0_30px_rgba(255,0,128,0.2)]">
      <AlertTriangle className="w-12 h-12 mx-auto mb-4 text-[#ff0080] animate-pulse" />
      <h2 className="text-xl font-bold mb-2 tracking-widest uppercase">CRITICAL SYSTEM ERROR</h2>
      <p className="text-[#ff0080]/80 text-sm">{error.message}</p>
    </div>
  );
}

export function EmptyScreen() {
  return (
    <div className="glass-panel p-12 text-center text-[#00ff9d]/50">
      <Settings className="w-12 h-12 mx-auto mb-4 opacity-40" />
      <h2 className="text-xl font-bold text-[#00ff9d] mb-2 tracking-widest uppercase">NO_DATA_STREAM</h2>
      <p className="text-sm">Connect a valid source to initialize visualizer.</p>
    </div>
  );
}
