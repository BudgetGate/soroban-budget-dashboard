import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from './App';
import * as api from './api';
import type { ContractLoad, SnapshotFunction, SnapshotHistory } from './api';

vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api');
  return { ...actual, fetchSnapshotHistory: vi.fn(), fetchHistorySet: vi.fn(), githubFetchInfo: vi.fn(() => null) };
});

const fetchHistory = vi.mocked(api.fetchSnapshotHistory);
const fetchSet = vi.mocked(api.fetchHistorySet);

function fn(name: string, cpu: number): SnapshotFunction {
  return {
    name,
    fixture_id: name,
    cpu_instructions: cpu,
    memory_bytes: null,
    read_bytes: 100,
    write_bytes: 50,
    read_entries: 3,
    write_entries: 1,
    pct_of_network_cap: 0.01,
  };
}

function history(commit: string, functionName: string): SnapshotHistory {
  return {
    snapshots: [
      { schema_version: '2.0', network: 'testnet', generated_at: '2026-12-01T00:00:00Z', commit_sha: commit, functions: [fn(functionName, 1000)] },
      { schema_version: '2.0', network: 'testnet', generated_at: '2026-12-02T00:00:00Z', commit_sha: 'ddddddd', functions: [fn(functionName, 1100)] },
    ],
  };
}

function contract(name: string, functionName: string): ContractLoad {
  return {
    name,
    path: `${functionName}/history.json`,
    source: `https://example.test/${functionName}/history.json`,
    status: 'ready',
    history: history('aaaaaaa', functionName),
    error: null,
    fetchInfo: null,
  };
}

const indexSource = 'https://example.test/histories/index.json';
const indexSet = {
  kind: 'index' as const,
  index: { entries: [
    { name: 'Token', path: 'token_mint/history.json' },
    { name: 'AMM', path: 'amm_swap/history.json' },
    { name: 'Vault', path: 'vault_deposit/history.json' },
  ] },
  contracts: [contract('Token', 'token_mint'), contract('AMM', 'amm_swap'), contract('Vault', 'vault_deposit')],
};

function applySource(url: string) {
  fireEvent.change(screen.getByPlaceholderText('Data source URL'), { target: { value: url } });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh Data' }));
}

describe('several histories in the dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchHistory.mockImplementation(url => {
      const source = url ?? '';
      const name = source.includes('amm') ? 'amm_swap' : source.includes('vault') ? 'vault_deposit' : source.includes('token') ? 'token_mint' : 'sample_fn';
      return Promise.resolve(history('aaaaaaa', name));
    });
    fetchSet.mockResolvedValue(indexSet);
  });
  afterEach(cleanup);

  it('lists the contracts, opens a full history and returns to the overview', async () => {
    render(<App />);
    await screen.findByRole('note', { name: 'Sample data' });

    applySource(indexSource);
    await screen.findByRole('heading', { name: 'Project histories' });
    expect(within(screen.getByRole('region', { name: 'Project histories' })).getByRole('status')).toHaveTextContent('3 of 3 histories listed');
    expect(screen.getByRole('button', { name: 'Show history of Token' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show history of AMM' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show history of Vault' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show history of AMM' }));
    await screen.findByText('Resource use');
    fireEvent.click((await screen.findAllByRole('button', { name: 'Show history of amm_swap' }))[0]);
    await screen.findByRole('region', { name: 'History of amm_swap' });
    expect(screen.queryByRole('heading', { name: 'Project histories' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All histories/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /All histories/ }));
    await screen.findByRole('heading', { name: 'Project histories' });
    expect(screen.getByRole('button', { name: 'Show history of Token' })).toBeInTheDocument();
  });

  it('leaves a single-history source working as before', async () => {
    render(<App />);
    await screen.findByRole('note', { name: 'Sample data' });

    applySource('https://example.test/history.json');
    await screen.findByText('Resource use');
    expect(fetchSet).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Project histories' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /All histories/ })).not.toBeInTheDocument();
  });

  it('shows a broken contract without hiding the healthy ones', async () => {
    fetchSet.mockResolvedValue({
      ...indexSet,
      contracts: [
        contract('Token', 'token_mint'),
        { ...contract('AMM', 'amm_swap'), status: 'failed', history: null, error: new Error('The data source did not return JSON.'), source: '' },
        contract('Vault', 'vault_deposit'),
      ],
    });
    render(<App />);
    await screen.findByRole('note', { name: 'Sample data' });

    applySource(indexSource);
    await screen.findByRole('heading', { name: 'Project histories' });
    expect(screen.getByRole('alert')).toHaveTextContent('Unavailable: The data source did not return JSON.');
    expect(screen.getByRole('button', { name: 'Show history of Token' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Show history of Vault' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Show history of AMM' })).toBeDisabled();
  });
});
