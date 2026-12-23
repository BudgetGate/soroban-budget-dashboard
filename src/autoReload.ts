import type { FetchInfo } from './useHistory';

// When the switch is first turned on, the next reload is this far away unless freshness or the
// GitHub pace below says otherwise.
export const AUTO_RELOAD_DEFAULT_INTERVAL_MS = 60_000;
// Unauthenticated GitHub requests are limited to 60 per hour per IP.
export const GITHUB_HOURLY_LIMIT = 60;
// Auto-reload claims at most half of them, leaving room for a manual refresh, release tags and
// other tabs reading the same history.
export const AUTO_RELOAD_HOURLY_BUDGET = GITHUB_HOURLY_LIMIT / 2;
// The smallest gap between two automatic GitHub reads: 30 an hour at most, even when GitHub marks
// a copy fresh for less than this (the Contents API uses max-age=60).
export const AUTO_RELOAD_GITHUB_MIN_GAP_MS = (60 * 60 * 1000) / AUTO_RELOAD_HOURLY_BUDGET;
// Backoff after an error doubles from the minimum gap, up to an hour.
export const AUTO_RELOAD_MAX_BACKOFF_MS = 60 * 60 * 1000;
// After this many reloads in a row fail, the automatic reload turns itself off and says so.
export const AUTO_RELOAD_MAX_FAILURES = 3;

// When a reload of a source whose copy was fetched at `fetchInfo.fetchedAt` (and which GitHub
// marks fresh until `fetchInfo.freshUntil`) may next run: not before the copy stops being fresh,
// and for GitHub sources not before the rate-limit pace above allows another read. A failed
// reload backs off, and a rate limit is never retried before its reset time.
export function nextAutoReloadAt(
  now: number,
  fetchInfo: FetchInfo | null,
  failures = 0,
  retryAt: Date | null = null,
): number {
  let at = now + AUTO_RELOAD_DEFAULT_INTERVAL_MS;
  if (fetchInfo) {
    at = Math.max(
      fetchInfo.freshUntil.getTime(),
      fetchInfo.fetchedAt.getTime() + AUTO_RELOAD_GITHUB_MIN_GAP_MS,
      at,
    );
  }
  if (failures > 0) {
    at = Math.max(at, now + Math.min(
      AUTO_RELOAD_GITHUB_MIN_GAP_MS * 2 ** (failures - 1),
      AUTO_RELOAD_MAX_BACKOFF_MS,
    ));
  }
  if (retryAt) at = Math.max(at, retryAt.getTime());
  return at;
}

// How long to wait before reloading. Never negative: a plan whose time passed while the tab was
// hidden runs as soon as it is shown again.
export function autoReloadDelay(
  now: number,
  fetchInfo: FetchInfo | null,
  failures = 0,
  retryAt: Date | null = null,
): number {
  return Math.max(0, nextAutoReloadAt(now, fetchInfo, failures, retryAt) - now);
}
