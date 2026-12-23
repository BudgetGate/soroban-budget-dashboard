import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimitError } from './api';
import { AUTO_RELOAD_MAX_FAILURES } from './autoReload';
import type { RefreshState } from './useHistory';
import { useAutoReload } from './useAutoReload';

const now = Date.parse('2026-12-03T12:00:00Z');
const fetchInfo = { fetchedAt: new Date(now), freshUntil: new Date(now) };
const failing = { status: 'failed' as const, error: new Error('broken'), failedAt: new Date(now), loadedAt: new Date(now - 60_000) };
const refreshing: RefreshState = { status: 'refreshing' };

let hidden = false;
function setHidden(next: boolean) {
  hidden = next;
  act(() => document.dispatchEvent(new Event('visibilitychange')));
}

interface Options {
  canRun?: boolean;
  reloading?: boolean;
  refresh?: RefreshState | null;
  fetchInfo?: typeof fetchInfo | null;
}

function setup(reload: () => void, options: Options = {}) {
  return renderHook(({ opts }) => useAutoReload({
    canRun: opts.canRun ?? true,
    reloading: opts.reloading ?? false,
    refresh: opts.refresh ?? null,
    fetchInfo: 'fetchInfo' in opts ? opts.fetchInfo ?? null : fetchInfo,
    reload,
  }), { initialProps: { opts: options } });
}

describe('useAutoReload', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is off by default and reloads only while switched on', () => {
    const reload = vi.fn();
    const { result } = setup(reload);

    expect(result.current.enabled).toBe(false);
    act(() => vi.advanceTimersByTime(600_000));
    expect(reload).not.toHaveBeenCalled();
    vi.setSystemTime(now);

    act(() => result.current.setEnabled(true));
    expect(result.current.enabled).toBe(true);
    act(() => vi.advanceTimersByTime(119_999));
    expect(reload).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledExactlyOnceWith();

    act(() => result.current.setEnabled(false));
    act(() => vi.advanceTimersByTime(600_000));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('waits for the server freshness window and the GitHub hourly pace', () => {
    const reload = vi.fn();
    const stale = { fetchedAt: new Date(now), freshUntil: new Date(now + 300_000) };
    const { result } = setup(reload, { fetchInfo: stale });

    act(() => result.current.setEnabled(true));
    act(() => vi.advanceTimersByTime(299_999));
    expect(reload).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('pauses while the tab is hidden and runs a due reload as soon as it is visible again', () => {
    const reload = vi.fn();
    const { result } = setup(reload);

    act(() => result.current.setEnabled(true));
    setHidden(true);
    act(() => vi.advanceTimersByTime(600_000));
    expect(reload).not.toHaveBeenCalled();

    setHidden(false);
    act(() => vi.advanceTimersByTime(0));
    expect(reload).toHaveBeenCalledExactlyOnceWith();
    act(() => vi.advanceTimersByTime(119_999));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload while another reload is in flight or while no history can be reloaded', () => {
    const reload = vi.fn();
    const { result, rerender } = setup(reload);
    act(() => result.current.setEnabled(true));

    rerender({ opts: { canRun: false } });
    act(() => vi.advanceTimersByTime(600_000));
    expect(reload).not.toHaveBeenCalled();

    rerender({ opts: { canRun: true, reloading: true, refresh: refreshing } });
    act(() => vi.advanceTimersByTime(600_000));
    expect(reload).not.toHaveBeenCalled();

    rerender({ opts: { canRun: true, reloading: false, refresh: null } });
    act(() => vi.advanceTimersByTime(120_000));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('stops after repeated errors and clears the stop when re-enabled', () => {
    const reload = vi.fn();
    const { result, rerender } = setup(reload);
    act(() => result.current.setEnabled(true));

    for (let failure = 1; failure <= AUTO_RELOAD_MAX_FAILURES; failure += 1) {
      const wait = failure === 1 ? 120_000 : 120_000 * 2 ** (failure - 2);
      act(() => vi.advanceTimersByTime(wait - 1));
      expect(reload).toHaveBeenCalledTimes(failure - 1);
      act(() => vi.advanceTimersByTime(1));
      expect(reload).toHaveBeenCalledTimes(failure);

      rerender({ opts: { refresh: refreshing } });
      rerender({ opts: { refresh: { ...failing, error: new Error(`broken ${failure}`) } } });
    }

    expect(result.current.enabled).toBe(false);
    expect(result.current.stopped).toMatchObject({ failures: AUTO_RELOAD_MAX_FAILURES });
    expect(result.current.stopped?.error.message).toBe(`broken ${AUTO_RELOAD_MAX_FAILURES}`);
    act(() => vi.advanceTimersByTime(7_200_000));
    expect(reload).toHaveBeenCalledTimes(AUTO_RELOAD_MAX_FAILURES);

    act(() => result.current.setEnabled(true));
    expect(result.current.stopped).toBeNull();
    expect(result.current.enabled).toBe(true);
  });

  it('waits for a rate-limit reset and backs off after an error, and resets on success', () => {
    const reload = vi.fn();
    const retryAt = new Date(now + 720_000);
    const { result, rerender } = setup(reload);
    act(() => result.current.setEnabled(true));
    act(() => vi.advanceTimersByTime(120_000));
    expect(reload).toHaveBeenCalledTimes(1);

    rerender({ opts: { refresh: refreshing } });
    rerender({ opts: { refresh: { ...failing, error: new RateLimitError('Rate limited.', retryAt) } } });
    act(() => vi.advanceTimersByTime(599_999));
    expect(reload).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(2);

    rerender({ opts: { refresh: refreshing } });
    rerender({ opts: { refresh: failing } });
    act(() => vi.advanceTimersByTime(240_000 - 1));
    expect(reload).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(3);

    rerender({ opts: { refresh: refreshing } });
    const freshCopy = { fetchedAt: new Date(now + 960_000), freshUntil: new Date(now + 960_000) };
    rerender({ opts: { refresh: null, fetchInfo: freshCopy } });
    act(() => vi.advanceTimersByTime(120_000 - 1));
    expect(reload).toHaveBeenCalledTimes(3);
    act(() => vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(4);
  });
});
