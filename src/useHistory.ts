import { useCallback, useEffect, useState } from 'react';
import { fetchSnapshotHistory, githubFetchInfo, RateLimitError } from './api';
import type { SnapshotHistory } from './api';

export interface FetchInfo {
  fetchedAt: Date;
  freshUntil: Date;
}

export type HistoryState =
  | { status: 'loading' }
  // At least one snapshot. fetchInfo is null unless the source is a github:// URL.
  | { status: 'ready'; history: SnapshotHistory; fetchInfo: FetchInfo | null }
  | { status: 'empty' }
  | { status: 'rate-limited'; error: RateLimitError }
  | { status: 'failed'; error: Error };

// What happened to a reload of the history on the page, which stays in `state` meanwhile.
export type RefreshState =
  | { status: 'refreshing' }
  // loadedAt is when the history still on the page was loaded.
  | { status: 'failed'; error: Error; failedAt: Date; loadedAt: Date };

type ReadyState = Extract<HistoryState, { status: 'ready' }>;

const LOADING: HistoryState = { status: 'loading' };
const REFRESHING: RefreshState = { status: 'refreshing' };

function loadedState(source: string, history: SnapshotHistory): HistoryState {
  if (history.snapshots.length === 0) return { status: 'empty' };
  return { status: 'ready', history, fetchInfo: source.startsWith('github://') ? githubFetchInfo(source) : null };
}

function failedState(error: unknown): HistoryState {
  if (error instanceof RateLimitError) return { status: 'rate-limited', error };
  return { status: 'failed', error: error instanceof Error ? error : new Error(String(error)) };
}

interface Loaded {
  source: string;
  state: ReadyState;
  loadedAt: Date;
}

// Loads the history of a source: '' is the sample data, shown first. load() with the same source
// reloads it: the loaded history stays in `state` and `refresh` says how the reload is going.
// Loading another source drops the old history at once.
export function useHistory(): {
  source: string;
  state: HistoryState;
  refresh: RefreshState | null;
  load: (source: string) => void;
} {
  // Every load is a new object, and a result counts only for the load it belongs to, so an old
  // answer can never be shown for a newer request.
  const [request, setRequest] = useState({ source: '' });
  const [result, setResult] = useState<{ request: object; state: HistoryState; at: Date } | null>(null);
  // The last history that loaded, for as long as its source is the current one.
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let current = true;
    const finish = (state: HistoryState) => {
      if (!current) return;
      const at = new Date();
      setResult({ request, state, at });
      if (state.status === 'ready') setLoaded({ source: request.source, state, loadedAt: at });
      else if (state.status === 'empty') setLoaded(null);
    };
    fetchSnapshotHistory(request.source).then(
      history => finish(loadedState(request.source, history)),
      (error: unknown) => finish(failedState(error)),
    );
    return () => { current = false };
  }, [request]);

  const load = useCallback((source: string) => {
    setLoaded(previous => (previous?.source === source ? previous : null));
    setRequest({ source });
  }, []);

  const answer = result?.request === request ? result : null;
  let state = answer?.state ?? LOADING;
  let refresh: RefreshState | null = null;
  if (loaded && state.status === 'loading') {
    state = loaded.state;
    refresh = REFRESHING;
  } else if (loaded && answer && (state.status === 'failed' || state.status === 'rate-limited')) {
    refresh = { status: 'failed', error: state.error, failedAt: answer.at, loadedAt: loaded.loadedAt };
    state = loaded.state;
  }

  return { source: request.source, state, refresh, load };
}
