import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as api from './api';
import type { Snapshot } from './api';
import { RECENT_SOURCES_KEY } from './recentSources';
import { explainFailedRequest } from './fetchFailure';

vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api');
  return { ...actual, fetchSnapshotHistory: vi.fn(), githubFetchInfo: vi.fn(() => null) };
});

// Recharts' ResponsiveContainer needs ResizeObserver, which jsdom does not provide.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const fetchHistory = vi.mocked(api.fetchSnapshotHistory);

function snapshot(commit: string, cpu: number, network = 'testnet', generatedAt = '2026-08-01T12:00:00Z'): Snapshot {
  return {
    schema_version: '2.0',
    network,
    generated_at: generatedAt,
    commit_sha: commit,
    functions: [{ name: 'mint', fixture_id: 'f', cpu_instructions: cpu, memory_bytes: null, read_bytes: 10, write_bytes: 5, read_entries: 2, write_entries: 1, pct_of_network_cap: 0.5 }],
  };
}

function applyUrl(url: string) {
  fireEvent.change(screen.getByPlaceholderText('Data source URL'), { target: { value: url } });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh Data' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('page links (#100)', () => {
  it('loads the file of a GitHub page link and shows the address it used', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('abc1234', 100)] });
    render(<App />);
    await screen.findByText('Resource use');

    applyUrl('https://github.com/o/r/blob/main/history.json');
    const raw = 'https://raw.githubusercontent.com/o/r/main/history.json';
    const note = await screen.findByRole('status', { name: 'Address converted' });
    expect(note).toHaveTextContent('GitHub file page');
    expect(note).toHaveTextContent(raw);
    expect(fetchHistory).toHaveBeenLastCalledWith(raw);
    expect(screen.getByPlaceholderText('Data source URL')).toHaveValue(raw);
  });

  it('removes a token from a raw link before it is loaded, shown or kept', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('abc1234', 100)] });
    render(<App />);
    await screen.findByText('Resource use');

    applyUrl('https://raw.githubusercontent.com/o/r/main/history.json?token=GHSAT0SECRETVALUE');
    const note = await screen.findByRole('status', { name: 'Address converted' });
    expect(note).toHaveTextContent('Access token removed');
    await screen.findByText('Resource use');
    expect(fetchHistory).toHaveBeenLastCalledWith('https://raw.githubusercontent.com/o/r/main/history.json');
    expect(document.body.innerHTML).not.toContain('GHSAT0SECRETVALUE');
    expect(window.localStorage.getItem(RECENT_SOURCES_KEY)).toContain('raw.githubusercontent.com/o/r/main/history.json');
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('GHSAT0SECRETVALUE');
  });

  it('shows no note for an address that is used as typed', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('abc1234', 100)] });
    render(<App />);
    await screen.findByText('Resource use');

    applyUrl('https://example.test/history.json');
    await screen.findByText(/Loaded from/);
    expect(screen.queryByRole('status', { name: 'Address converted' })).not.toBeInTheDocument();
    expect(fetchHistory).toHaveBeenLastCalledWith('https://example.test/history.json');
  });
});

describe('fetch failures on the page (#107)', () => {
  it('shows the explanation and technical details that can be copied, without the token', async () => {
    fetchHistory.mockResolvedValueOnce({ snapshots: [snapshot('abc1234', 100)] });
    render(<App />);
    await screen.findByText('Resource use');

    const error = explainFailedRequest({
      address: 'https://files.example.test/history.json?token=SECRET',
      cause: 'TypeError: Failed to fetch',
      online: true,
      policyBlocked: false,
      pageOrigin: 'https://budgetgate-dashboard.vercel.app',
    });
    fetchHistory.mockRejectedValueOnce(error);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    applyUrl('https://files.example.test/history.json?token=SECRET');
    expect(await screen.findByText(/does not allow other websites to read the file/)).toBeInTheDocument();
    const details = screen.getByLabelText('Technical details');
    expect(details).toHaveTextContent('Kind: cross-origin');
    expect(details).toHaveTextContent('https://files.example.test/history.json (query and fragment left out)');
    fireEvent.click(screen.getByRole('button', { name: 'Copy details' }));
    expect(await screen.findByText('Copied.')).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(error.technical);
    expect(error.technical).not.toContain('SECRET');
  });

  it('offers the text to copy by hand when the clipboard refuses', async () => {
    fetchHistory.mockRejectedValue(new Error('Failed to fetch history: HTTP 500'));
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    render(<App />);
    applyUrl('https://files.example.test/history.json');
    expect(await screen.findByText('Failed to fetch history: HTTP 500')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy details' }));
    expect(await screen.findByText(/select the text above/)).toBeInTheDocument();
  });
});
