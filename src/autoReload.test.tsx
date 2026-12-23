import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as api from './api';
import type { Snapshot, SnapshotFunction, SnapshotHistory } from './api';
import { AUTO_RELOAD_MAX_FAILURES } from './autoReload';

vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api');
  return { ...actual, fetchSnapshotHistory: vi.fn(), githubFetchInfo: vi.fn(() => null) };
});

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const fetchHistory = vi.mocked(api.fetchSnapshotHistory);
const t0 = Date.parse('2026-12-03T12:00:00Z');
const SOURCE = 'github://o/r/budgetgate-history/history.json';

function fn(name: string, cpu: number): SnapshotFunction {
  return {
    name,
    fixture_id: `${name}_fixture`,
    cpu_instructions: cpu,
    memory_bytes: null,
    read_bytes: 0,
    write_bytes: 0,
    pct_of_network_cap: 0,
  };
}

function snap(commit: string, functions: SnapshotFunction[]): Snapshot {
  return { schema_version: '2.0', network: 'testnet', generated_at: '', commit_sha: commit, functions };
}

function history(commit: string, cpu: number, functions: SnapshotFunction[] = [fn('mint', cpu), fn('burn', cpu)]): SnapshotHistory {
  return { snapshots: [snap('c000000', functions), snap(commit, functions)] };
}

function applyUrl(url: string) {
  fireEvent.change(screen.getByPlaceholderText('Data source URL'), { target: { value: url } });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh Data' }));
}

function toggle() {
  fireEvent.click(screen.getByRole('button', { name: 'AUTO RELOAD' }));
}

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

function setHidden(next: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => next });
  act(() => document.dispatchEvent(new Event('visibilitychange')));
}

let hidden = false;
let loadedHistory: SnapshotHistory;
let failReloads = false;

describe('automatic history reload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(t0);
    vi.mocked(api.githubFetchInfo).mockReturnValue({
      fetchedAt: new Date(t0),
      freshUntil: new Date(t0 + 60_000),
    });
    loadedHistory = history('c000001', 1000);
    failReloads = false;
    fetchHistory.mockImplementation(async (url?: string) => {
      if (failReloads && url) throw new Error('GitHub read failed');
      return url ? loadedHistory : history('c000000', 500);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function loadSource(url = SOURCE) {
    render(<App />);
    applyUrl(url);
    await screen.findByRole('region', { name: 'CPU instructions' });
    fetchHistory.mockClear();
    vi.setSystemTime(t0);
  }

  it('is off by default and reloads on the GitHub freshness and hourly pace once switched on', async () => {
    await loadSource();

    const button = screen.getByRole('button', { name: 'AUTO RELOAD' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await advance(600_000);
    expect(fetchHistory).not.toHaveBeenCalled();
    vi.setSystemTime(t0);

    toggle();
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await advance(119_000);
    expect(fetchHistory).not.toHaveBeenCalled();
    await advance(2_000);
    expect(fetchHistory).toHaveBeenCalledExactlyOnceWith(SOURCE, undefined, undefined, expect.any(AbortSignal));

    toggle();
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await advance(600_000);
    expect(fetchHistory).toHaveBeenCalledTimes(1);
  });

  it('waits for a longer server freshness window before reloading', async () => {
    vi.mocked(api.githubFetchInfo).mockReturnValue({
      fetchedAt: new Date(t0),
      freshUntil: new Date(t0 + 300_000),
    });
    await loadSource();
    toggle();

    await advance(299_999);
    expect(fetchHistory).not.toHaveBeenCalled();
    await advance(1);
    expect(fetchHistory).toHaveBeenCalledExactlyOnceWith(SOURCE, undefined, undefined, expect.any(AbortSignal));
  });

  it('pauses while the tab is hidden and reloads a due copy as soon as it is visible again', async () => {
    await loadSource();
    toggle();

    setHidden(true);
    await advance(600_000);
    expect(fetchHistory).not.toHaveBeenCalled();

    setHidden(false);
    await advance(0);
    expect(fetchHistory).toHaveBeenCalledExactlyOnceWith(SOURCE, undefined, undefined, expect.any(AbortSignal));
  });

  it('keeps the selected function and scroll position when new data arrives', async () => {
    vi.mocked(api.githubFetchInfo).mockReturnValue(null);
    await loadSource('https://example.test/history.json');

    const picker = screen.getByRole('combobox', { name: /Function/i });
    fireEvent.focus(picker);
    fireEvent.change(picker, { target: { value: 'mint' } });
    fireEvent.keyDown(picker, { key: 'Enter' });
    expect(picker).toHaveValue('mint');

    Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 250 });
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    loadedHistory = history('c000002', 1200);
    toggle();

    await advance(60_000);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Latest commit' }).closest('.glass-panel')).toHaveTextContent('c000002'));
    expect(picker).toHaveValue('mint');
    expect(window.scrollY).toBe(250);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('stops after repeated errors with a visible message and can be re-enabled', async () => {
    await loadSource();
    failReloads = true;
    toggle();

    const delays = [120_000, 120_000, 240_000];
    for (let i = 0; i < AUTO_RELOAD_MAX_FAILURES; i += 1) {
      await advance(delays[i]);
      expect(fetchHistory).toHaveBeenCalledTimes(i + 1);
    }

    const alert = await screen.findByRole('alert', { name: 'Automatic reload stopped' });
    expect(alert).toHaveTextContent(`Automatic reload stopped after ${AUTO_RELOAD_MAX_FAILURES} failed reloads`);
    expect(alert).toHaveTextContent('GitHub read failed');
    expect(screen.getByRole('button', { name: 'AUTO RELOAD' })).toHaveAttribute('aria-pressed', 'false');

    await advance(3_600_000);
    expect(fetchHistory).toHaveBeenCalledTimes(AUTO_RELOAD_MAX_FAILURES);

    fireEvent.click(within(alert).getByRole('button', { name: 'Retry automatic reload' }));
    expect(screen.queryByRole('alert', { name: 'Automatic reload stopped' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'AUTO RELOAD' })).toHaveAttribute('aria-pressed', 'true');
    await advance(120_000);
    expect(fetchHistory).toHaveBeenCalledTimes(AUTO_RELOAD_MAX_FAILURES + 1);
  });
});
