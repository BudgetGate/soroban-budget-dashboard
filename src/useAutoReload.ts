import { useCallback, useEffect, useRef, useState } from 'react';
import { RateLimitError } from './api';
import { AUTO_RELOAD_MAX_FAILURES, nextAutoReloadAt } from './autoReload';
import type { FetchInfo, RefreshState } from './useHistory';

export interface AutoReloadStopped {
  error: Error;
  failures: number;
  failedAt: Date;
  loadedAt: Date;
}

interface AutoReloadOptions {
  // A history is on the page and can be reloaded: a source is applied, not the sample data.
  canRun: boolean;
  // A reload of the current source is in flight.
  reloading: boolean;
  // How the last reload of the current source went.
  refresh: RefreshState | null;
  // What is known about the loaded copy's freshness, when it came from GitHub.
  fetchInfo: FetchInfo | null;
  // Reloads the current source.
  reload: () => void;
}

export interface AutoReload {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
  // Set when the automatic reload turned itself off after repeated errors; cleared by turning
  // the switch on again.
  stopped: AutoReloadStopped | null;
}

interface Outcome {
  failures: number;
  retryAt: Date | null;
}

const NO_OUTCOME: Outcome = { failures: 0, retryAt: null };

// The switch and the timer behind it (#144). Off until the reader turns it on; the next reload
// is planned from freshness and the GitHub pace, pauses while the tab is hidden, and stops for
// good after AUTO_RELOAD_MAX_FAILURES errors in a row.
export function useAutoReload({ canRun, reloading, refresh, fetchInfo, reload }: AutoReloadOptions): AutoReload {
  const [enabled, setEnabledState] = useState(false);
  const [stopped, setStopped] = useState<AutoReloadStopped | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(NO_OUTCOME);
  const outcomeRef = useRef<Outcome>(NO_OUTCOME);
  const previousRefresh = useRef<RefreshState | null>(null);

  // Turning the switch on or off starts a fresh run: no failures carried over, no old stop.
  const setEnabled = useCallback((next: boolean) => {
    previousRefresh.current = null;
    outcomeRef.current = NO_OUTCOME;
    setOutcome(NO_OUTCOME);
    setStopped(null);
    setEnabledState(next);
  }, []);

  // Watches how each reload ends, to count the failures above.
  useEffect(() => {
    const previous = previousRefresh.current;
    previousRefresh.current = refresh;
    if (!enabled || previous?.status !== 'refreshing') return;
    if (refresh === null) {
      outcomeRef.current = NO_OUTCOME;
      return;
    }
    if (refresh.status !== 'failed') return;
    const failures = outcomeRef.current.failures + 1;
    const retryAt = refresh.error instanceof RateLimitError ? refresh.error.retryAt : null;
    outcomeRef.current = { failures, retryAt };
    setOutcome(outcomeRef.current);
    if (failures < AUTO_RELOAD_MAX_FAILURES) return;
    setEnabledState(false);
    setStopped({
      error: refresh.error,
      failures,
      failedAt: refresh.failedAt,
      loadedAt: refresh.loadedAt,
    });
  }, [refresh, enabled]);

  // A hidden tab reloads nothing: becoming visible again replans from the same times, so a
  // moment that came due in the background runs soon after the reader returns.
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  // The one timer. A change of visibility keeps the due time, so a plan that came due in the
  // background runs when the tab is shown again instead of starting a fresh interval. Any other
  // change (a reload starting or ending, new freshness, a new failure) makes a new plan.
  const dueAt = useRef<number | null>(null);
  const lastPlan = useRef<unknown[] | null>(null);
  const succeeded = refresh === null;
  useEffect(() => {
    const plan = [enabled, canRun, reloading, fetchInfo, outcome, succeeded];
    if (!lastPlan.current || plan.some((value, index) => value !== lastPlan.current?.[index])) {
      lastPlan.current = plan;
      const current = succeeded ? NO_OUTCOME : outcome;
      dueAt.current = enabled && canRun && !reloading
        ? nextAutoReloadAt(Date.now(), fetchInfo, current.failures, current.retryAt)
        : null;
    }
    if (!enabled || !canRun || reloading || !visible || dueAt.current === null) return;
    const timer = window.setTimeout(reload, Math.max(0, dueAt.current - Date.now()));
    return () => window.clearTimeout(timer);
  }, [enabled, canRun, reloading, visible, fetchInfo, outcome, succeeded, reload]);

  return { enabled, setEnabled, stopped };
}
