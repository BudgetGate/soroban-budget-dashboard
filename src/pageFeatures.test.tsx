import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import * as api from './api';
import type { Snapshot } from './api';
import { RECENT_SOURCES_KEY } from './recentSources';
import { explainFailedRequest } from './fetchFailure';
import { NETWORK_GUIDE_URL } from './docsLinks';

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

describe('network label (#113)', () => {
  const latestCard = () => screen.getByRole('heading', { name: 'Latest commit', level: 3 }).closest('.glass-panel') as HTMLElement;

  it('shows the network of the latest snapshot next to the commit, with the testnet hint', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('aaaaaaa', 100), snapshot('bbbbbbb', 100)] });
    render(<App />);
    await screen.findByText('Resource use');
    const card = latestCard();
    expect(card).toHaveTextContent('bbbbbbb');
    expect(card).toHaveTextContent(/Network\s*◐\s*testnet/);
    const link = within(card).getByRole('link', { name: 'About networks' });
    expect(link).toHaveAttribute('href', NETWORK_GUIDE_URL);
    expect(card).toHaveTextContent('Testnet costs can differ on mainnet');
    // The charts' text and the alerts name it too.
    expect(within(screen.getByRole('region', { name: 'Trend alerts' })).getByText('testnet')).toBeInTheDocument();
    expect(screen.getByText('Resource use').closest('div')?.parentElement).toHaveTextContent(/Network\s*◐\s*testnet/);
  });

  it('shortens an unknown passphrase and keeps the full text for the tooltip and screen readers', async () => {
    const passphrase = 'Example Private Consortium Network ; March 2026';
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('aaaaaaa', 100, passphrase)] });
    render(<App />);
    await screen.findByText('Resource use');
    const card = latestCard();
    const shown = within(card).getByText('Example Private Consort…');
    expect(shown.parentElement).toHaveAttribute('title', passphrase);
    expect(card).toHaveTextContent(`(${passphrase})`);
    expect(card).not.toHaveTextContent('Testnet costs can differ');
  });

  it('shows an old placeholder "testnet" as not recorded', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('dynamic', 100, 'testnet', '')] });
    render(<App />);
    await screen.findByText('Resource use');
    const card = latestCard();
    expect(card).toHaveTextContent(/Network\s*–\s*not recorded/);
    expect(within(card).queryByText('testnet')).not.toBeInTheDocument();
    expect(card).not.toHaveTextContent('Testnet costs can differ');
  });

  it('marks a change of network in the function history and names it in a note', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('dynamic', 90, 'testnet', ''), snapshot('aaaaaaa', 100), snapshot('bbbbbbb', 110)] });
    render(<App />);
    await screen.findByText('Resource use');
    expect(screen.getByRole('note', { name: 'Network changes' })).toHaveTextContent('not recorded → testnet at commit aaaaaaa');

    fireEvent.click(within(screen.getByRole('region', { name: 'Functions' })).getByRole('button', { name: 'Show history of mint' }));
    const history = await screen.findByRole('region', { name: 'History of mint' });
    expect(within(history).getByRole('columnheader', { name: 'Network' })).toBeInTheDocument();
    const rows = within(history).getAllByRole('row').slice(1);
    const cells = rows.map(row => within(row).getAllByRole('cell')[1].textContent);
    expect(cells.slice(0, 2)).toEqual(['◐testnet', '◐testnet⇄ changed']);
    // Screen readers also hear why it is not recorded.
    expect(cells[2]).toMatch(/^–not recorded \(not recorded: the snapshot was written before core recorded the network/);
  });

  it('shows no network column when every row is on the same network', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('aaaaaaa', 100), snapshot('bbbbbbb', 110)] });
    render(<App />);
    await screen.findByText('Resource use');
    expect(screen.queryByRole('note', { name: 'Network changes' })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('region', { name: 'Functions' })).getByRole('button', { name: 'Show history of mint' }));
    const history = await screen.findByRole('region', { name: 'History of mint' });
    expect(within(history).queryByRole('columnheader', { name: 'Network' })).not.toBeInTheDocument();
  });

  it('names a move from testnet to mainnet in the note', async () => {
    fetchHistory.mockResolvedValue({ snapshots: [snapshot('aaaaaaa', 100), snapshot('bbbbbbb', 300, 'mainnet')] });
    render(<App />);
    await screen.findByText('Resource use');
    expect(screen.getByRole('note', { name: 'Network changes' })).toHaveTextContent('testnet → mainnet at commit bbbbbbb');
    expect(latestCard()).toHaveTextContent(/Network\s*●\s*mainnet/);
  });
});
