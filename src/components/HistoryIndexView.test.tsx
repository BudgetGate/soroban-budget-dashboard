import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi } from 'vitest';
import HistoryIndexView from './HistoryIndexView';
import type { ContractLoad, Snapshot, SnapshotFunction } from '../api';

function fn(name: string, cpu: number, extra: Record<string, unknown> = {}): SnapshotFunction {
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
    ...extra,
  } as SnapshotFunction;
}

function snapshot(commit: string, functions: SnapshotFunction[]): Snapshot {
  return { schema_version: '2.0', network: 'testnet', generated_at: '2026-12-01T00:00:00Z', commit_sha: commit, functions };
}

function ready(name: string, commit: string, functions: SnapshotFunction[]): ContractLoad {
  return {
    name,
    path: `${name.toLowerCase()}/history.json`,
    source: `https://example.test/${name.toLowerCase()}/history.json`,
    status: 'ready',
    history: { snapshots: [snapshot(commit, functions)] },
    error: null,
    fetchInfo: null,
  };
}

function broken(name: string, message: string, status: 'failed' | 'rate-limited' = 'failed'): ContractLoad {
  return {
    name,
    path: `${name.toLowerCase()}/history.json`,
    source: '',
    status,
    history: null,
    error: new Error(message),
    fetchInfo: null,
  };
}

const entries = [
  { name: 'Token', path: 'token/history.json' },
  { name: 'AMM', path: 'amm/history.json' },
  { name: 'Vault', path: 'vault/history.json' },
];

function itemNamed(name: string): HTMLElement {
  const item = screen.getAllByRole('listitem').find(li => li.textContent?.includes(name));
  if (!item) throw new Error(`No list item for ${name}`);
  return item;
}

describe('HistoryIndexView', () => {
  it('lists the contracts, their latest state and opens the one chosen', () => {
    const onOpen = vi.fn();
    render(
      <HistoryIndexView
        index={{ entries }}
        contracts={[
          ready('Token', 'aaaaaaa', [fn('mint', 1000)]),
          ready('AMM', 'bbbbbbb', [fn('swap', 2000)]),
          ready('Vault', 'ccccccc', [fn('deposit', 3000)]),
        ]}
        onOpen={onOpen}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Project histories' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Project histories' })).getByRole('status')).toHaveTextContent('3 of 3 histories listed');
    const list = screen.getByRole('list', { name: 'Histories in this index' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('aaaaaaa');
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent('bbbbbbb');

    fireEvent.click(screen.getByRole('button', { name: 'Show history of AMM' }));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('https://example.test/amm/history.json');
  });

  it('shows a damaged and a rate-limited history beside the healthy ones', () => {
    render(
      <HistoryIndexView
        index={{ entries }}
        contracts={[
          ready('Token', 'aaaaaaa', [fn('mint', 1000)]),
          broken('AMM', 'The data source did not return JSON.'),
          broken('Vault', 'Too many requests', 'rate-limited'),
        ]}
        onOpen={vi.fn()}
      />,
    );

    expect(within(screen.getByRole('region', { name: 'Project histories' })).getByRole('status')).toHaveTextContent('1 available');
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('Unavailable: The data source did not return JSON.');
    expect(screen.getAllByRole('alert')[1]).toHaveTextContent('Rate limited: Too many requests');
    expect(screen.getByRole('button', { name: 'Show history of Token' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Show history of AMM' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Show history of Vault' })).toBeDisabled();
    // The healthy contract is still there with its real measurement.
    expect(itemNamed('Token')).toHaveTextContent('1,000');
  });

  it('writes unknown values as a dash and keeps a real zero as zero', () => {
    render(
      <HistoryIndexView
        index={{ entries: [
          { name: 'NoEntries', path: 'no-entries/history.json' },
          { name: 'Zero', path: 'zero/history.json' },
        ] }}
        contracts={[
          ready('NoEntries', 'aaaaaaa', [fn('mint', 1000, { read_entries: undefined })]),
          ready('Zero', 'bbbbbbb', [fn('mint', 1000, { read_entries: 0 })]),
        ]}
        onOpen={vi.fn()}
      />,
    );

    const unknownItem = itemNamed('NoEntries');
    expect(within(unknownItem).getAllByText('—')).toHaveLength(1);
    expect(within(unknownItem).queryByText('0')).not.toBeInTheDocument();

    const zeroItem = itemNamed('Zero');
    expect(within(zeroItem).getByText('0')).toBeInTheDocument();
    expect(within(zeroItem).queryByText('—')).not.toBeInTheDocument();
  });

  it('says so when an index has no entries', () => {
    render(<HistoryIndexView index={{ entries: [] }} contracts={[]} onOpen={vi.fn()} />);
    expect(screen.getByRole('note')).toHaveTextContent('This index lists no histories.');
  });
});
