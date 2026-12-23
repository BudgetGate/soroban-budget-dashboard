import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from './App';
import * as api from './api';
import type { SnapshotFunction, SnapshotHistory } from './api';

vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api');
  return { ...actual, fetchSnapshotHistory: vi.fn(), githubFetchInfo: vi.fn(() => null) };
});

const fetchHistory = vi.mocked(api.fetchSnapshotHistory);

function fn(name: string, cpu: number): SnapshotFunction {
  return {
    name,
    fixture_id: name,
    cpu_instructions: cpu,
    memory_bytes: null,
    read_bytes: 200,
    write_bytes: 80,
    read_entries: 3,
    write_entries: 1,
    pct_of_network_cap: 0.05,
  };
}

const HISTORY: SnapshotHistory = {
  snapshots: [
    { schema_version: '2.0', network: 'testnet', generated_at: '2026-12-01T10:00:00Z', commit_sha: 'aaaaaaa', functions: [fn('mint', 1000)] },
    { schema_version: '2.0', network: 'testnet', generated_at: '2026-12-02T10:00:00Z', commit_sha: 'bbbbbbb', functions: [fn('mint', 1100)] },
  ],
};

function upload(content: unknown, name = 'local.json') {
  const file = new File([JSON.stringify(content)], name, { type: 'application/json' });
  fireEvent.change(screen.getByLabelText('Local snapshot file (JSON, from --output-json)'), { target: { files: [file] } });
}

describe('local snapshot comparison in the dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchHistory.mockResolvedValue(HISTORY);
  });
  afterEach(cleanup);

  it('loads the online history and compares a local snapshot beside it', async () => {
    render(<App />);
    fireEvent.change(screen.getByPlaceholderText('Data source URL'), { target: { value: 'https://example.test/history.json' } });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Data' }));
    await screen.findByText('Resource use');

    const panel = screen.getByRole('region', { name: 'Compare local snapshot' });
    expect(within(panel).queryByRole('note')).not.toBeInTheDocument();
    upload({ schema_version: '2.0', network: 'testnet', generated_at: '2026-12-03T10:00:00Z', commit_sha: 'ccccccc', functions: [fn('mint', 1200)] });
    const table = await within(panel).findByRole('table');
    expect(within(table).getAllByText('1,200')[0]).toBeInTheDocument();
    expect(within(panel).getAllByText('LOCAL').length).toBeGreaterThanOrEqual(2);
    // The online charts and tables are still there and unchanged.
    expect(screen.getByText('Resource use')).toBeInTheDocument();
    expect(screen.getAllByText('Latest commit').length).toBeGreaterThan(0);

    fireEvent.click(within(panel).getByRole('button', { name: 'Remove local snapshot local.json' }));
    expect(within(panel).queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Resource use')).toBeInTheDocument();
  });

  it('shows a network mismatch inside its own panel without breaking the loaded history', async () => {
    render(<App />);
    fireEvent.change(screen.getByPlaceholderText('Data source URL'), { target: { value: 'https://example.test/history.json' } });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Data' }));
    await screen.findByText('Resource use');

    const panel = screen.getByRole('region', { name: 'Compare local snapshot' });
    upload({ schema_version: '2.0', network: 'mainnet', generated_at: '2026-12-03T10:00:00Z', commit_sha: 'ccccccc', functions: [fn('mint', 1200)] });
    const alert = await within(panel).findByRole('alert');
    expect(alert).toHaveTextContent('measured on mainnet, but the loaded history is on testnet');
    expect(within(panel).queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Resource use')).toBeInTheDocument();
  });
});
