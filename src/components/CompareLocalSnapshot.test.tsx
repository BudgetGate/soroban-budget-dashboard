import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import CompareLocalSnapshot from './CompareLocalSnapshot';
import type { Snapshot, SnapshotHistory, SnapshotFunction } from '../api';

function fn(name: string, cpu: number, extra: Record<string, unknown> = {}): SnapshotFunction {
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
    ...extra,
  } as SnapshotFunction;
}

function snapshot(commit: string, functions: SnapshotFunction[], extra: Record<string, unknown> = {}): Snapshot {
  return { schema_version: '2.0', network: 'testnet', generated_at: '2026-12-01T10:00:00Z', commit_sha: commit, functions, ...extra } as Snapshot;
}

const HISTORY: SnapshotHistory = {
  snapshots: [
    snapshot('aaaaaaa', [fn('mint', 900)]),
    snapshot('bbbbbbb', [fn('mint', 1000)]),
  ],
};

function localFile(content: unknown, name = 'local-snapshot.json'): File {
  return new File([typeof content === 'string' ? content : JSON.stringify(content)], name, { type: 'application/json' });
}

function addFile(file: File) {
  fireEvent.change(screen.getByLabelText('Local snapshot file (JSON, from --output-json)'), { target: { files: [file] } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('CompareLocalSnapshot', () => {
  it('adds a local snapshot, marks it local, shows per-function changes and removes it in one click', async () => {
    const before = JSON.stringify(HISTORY);
    render(<CompareLocalSnapshot history={HISTORY} />);

    addFile(localFile(snapshot('ccccccc', [fn('mint', 1100, { read_bytes: 220 }), fn('burn', 500)])));
    await screen.findByRole('table', { name: 'Per-function changes from the latest history snapshot to the local snapshot' });

    expect(screen.getAllByText('LOCAL').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('list', { name: 'Local snapshots' })).toHaveTextContent('local-snapshot.json');
    expect(screen.getByRole('combobox', { name: 'Local snapshot preview' })).toHaveTextContent('Local: local-snapshot.json');

    const table = screen.getByRole('table');
    expect(within(table).getByText('mint')).toBeInTheDocument();
    expect(within(table).getByText('burn')).toBeInTheDocument();
    expect(within(table).getAllByText('1,000')[0]).toBeInTheDocument();
    expect(within(table).getAllByText('1,100')[0]).toBeInTheDocument();
    const cpuRow = within(table).getAllByRole('row').find(row => row.textContent?.includes('1,100') && row.textContent?.includes('cpu instructions'));
    expect(cpuRow).toHaveTextContent('+100 instructions (+10%)');
    // The online history object was not changed by adding a preview.
    expect(JSON.stringify(HISTORY)).toBe(before);

    fireEvent.click(screen.getByRole('button', { name: 'Remove local snapshot local-snapshot.json' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Local snapshots' })).not.toBeInTheDocument();
    expect(JSON.stringify(HISTORY)).toBe(before);
  });

  it('shows unknown values as not reported, never 0', async () => {
    render(<CompareLocalSnapshot history={HISTORY} />);
    addFile(localFile(snapshot('ccccccc', [fn('mint', 1100, { read_entries: null, write_entries: undefined })])));
    const table = await screen.findByRole('table');

    const rows = within(table).getAllByRole('row');
    const entriesRow = rows.find(row => row.textContent?.includes('read entries'));
    expect(entriesRow).toBeDefined();
    expect(within(entriesRow!).getAllByText('not reported')).toHaveLength(2);
    expect(within(entriesRow!).queryByText('0')).not.toBeInTheDocument();
    // A real reported 0 is still written as 0.
    expect(within(table).getByText('3')).toBeInTheDocument();
  });

  it('reports a different network without adding the entry or touching the history', async () => {
    const before = JSON.stringify(HISTORY);
    render(<CompareLocalSnapshot history={HISTORY} />);
    addFile(localFile(snapshot('ccccccc', [fn('mint', 1100)], { network: 'mainnet' })));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Local snapshot was measured on mainnet, but the loaded history is on testnet.');
    expect(screen.queryByRole('list', { name: 'Local snapshots' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(JSON.stringify(HISTORY)).toBe(before);
  });

  it('reports an unsupported version with a clear message', async () => {
    render(<CompareLocalSnapshot history={HISTORY} />);
    addFile(localFile('{"schema_version":"3.0","network":"testnet","generated_at":"2026-12-01T00:00:00Z","commit_sha":"ccccccc","functions":[]}'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Local snapshot:');
    expect(alert).toHaveTextContent('schema_version "3.0"');
    expect(alert).toHaveTextContent('Supported versions: 1.0, 2.0');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('reads the file in the browser only: no fetch, no form submission and no upload', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { container } = render(<CompareLocalSnapshot history={HISTORY} />);
    expect(container.querySelector('form')).toBeNull();

    addFile(localFile(snapshot('ccccccc', [fn('mint', 1100)])));
    await screen.findByRole('table');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps several local previews in a list and lets the selector switch between them', async () => {
    render(<CompareLocalSnapshot history={HISTORY} />);
    addFile(localFile(snapshot('ccccccc', [fn('mint', 1100)]), 'first.json'));
    await screen.findByRole('table');
    addFile(localFile(snapshot('ddddddd', [fn('mint', 1300)]), 'second.json'));
    await screen.findAllByText(/second\.json/);

    expect(within(screen.getByRole('list', { name: 'Local snapshots' })).getAllByRole('listitem')).toHaveLength(2);
    const select = screen.getByRole('combobox', { name: 'Local snapshot preview' }) as HTMLSelectElement;
    expect(select.options).toHaveLength(2);
    expect(select.value).toBe('local-2');

    fireEvent.change(select, { target: { value: 'local-1' } });
    expect(within(screen.getByRole('table')).getAllByText('1,100')[0]).toBeInTheDocument();
    fireEvent.change(select, { target: { value: 'local-2' } });
    expect(within(screen.getByRole('table')).getAllByText('1,300')[0]).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove local snapshot first.json' }));
    expect(within(screen.getByRole('list', { name: 'Local snapshots' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('says to load a history before adding a local snapshot', () => {
    render(<CompareLocalSnapshot history={null} />);
    expect(screen.getByRole('note')).toHaveTextContent('Load a history first');
  });
});
