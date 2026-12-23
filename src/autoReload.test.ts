import { describe, expect, it } from 'vitest';
import {
  autoReloadDelay,
  AUTO_RELOAD_DEFAULT_INTERVAL_MS,
  AUTO_RELOAD_GITHUB_MIN_GAP_MS,
  AUTO_RELOAD_HOURLY_BUDGET,
  AUTO_RELOAD_MAX_BACKOFF_MS,
  AUTO_RELOAD_MAX_FAILURES,
  GITHUB_HOURLY_LIMIT,
  nextAutoReloadAt,
} from './autoReload';
import type { FetchInfo } from './useHistory';

const now = Date.parse('2026-12-03T12:00:00Z');

function info(freshForMs: number, fetchedAgoMs = 0): FetchInfo {
  const fetchedAt = new Date(now - fetchedAgoMs);
  return { fetchedAt, freshUntil: new Date(fetchedAt.getTime() + freshForMs) };
}

describe('autoReload pacing', () => {
  it('leaves at least half the unauthenticated GitHub hourly limit for other reads', () => {
    expect(GITHUB_HOURLY_LIMIT).toBe(60);
    expect(AUTO_RELOAD_HOURLY_BUDGET).toBe(30);
    expect((60 * 60 * 1000) / AUTO_RELOAD_GITHUB_MIN_GAP_MS).toBe(30);
    expect(AUTO_RELOAD_MAX_FAILURES).toBe(3);
  });

  it('waits the default interval when the source has no GitHub freshness info', () => {
    expect(nextAutoReloadAt(now, null)).toBe(now + AUTO_RELOAD_DEFAULT_INTERVAL_MS);
    expect(autoReloadDelay(now, null)).toBe(AUTO_RELOAD_DEFAULT_INTERVAL_MS);
  });

  it.each([
    { name: 'a short freshness window', copy: info(60_000), want: AUTO_RELOAD_GITHUB_MIN_GAP_MS },
    { name: 'a long freshness window', copy: info(300_000), want: 300_000 },
    { name: 'a stale copy', copy: info(0, 600_000), want: AUTO_RELOAD_DEFAULT_INTERVAL_MS },
  ])('never polls before freshness expires or the hourly budget allows for $name', ({ copy, want }) => {
    expect(nextAutoReloadAt(now, copy)).toBe(now + want);
    expect(autoReloadDelay(now, copy)).toBe(want);
  });

  it('never returns a negative delay for a rate limit whose reset time has passed', () => {
    const retryAt = new Date(now - 1000);
    expect(autoReloadDelay(now, null, 0, retryAt)).toBe(AUTO_RELOAD_DEFAULT_INTERVAL_MS);
    expect(autoReloadDelay(now, info(60_000), 2, retryAt)).toBe(240_000);
  });

  it.each([
    { failures: 1, want: 120_000 },
    { failures: 2, want: 240_000 },
    { failures: 3, want: 480_000 },
    { failures: 10, want: AUTO_RELOAD_MAX_BACKOFF_MS },
  ])('backs off $want ms after $failures failed reload(s)', ({ failures, want }) => {
    expect(autoReloadDelay(now, null, failures)).toBe(want);
  });

  it('never retries before a rate limit says requests will be accepted again', () => {
    expect(autoReloadDelay(now, null, 0, new Date(now + 600_000))).toBe(600_000);
    expect(autoReloadDelay(now, info(60_000), 1, new Date(now + 600_000))).toBe(600_000);
    expect(autoReloadDelay(now, null, 1, new Date(now + 60_000))).toBe(120_000);
  });
});
