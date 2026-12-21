import { describe, expect, it } from 'vitest';
import type { FunctionRow, FunctionSummary } from './metrics';
import { nextSort, parseStoredSort, sortHistoryRows, sortSummaries } from './tableSort';
import type { SortSpec, SummarySortKey } from './tableSort';

function row(overrides: Partial<FunctionRow> = {}): FunctionRow {
  return {
    commit: 'bbbbbbb',
    commitSha: 'bbbbbbb000000000000000000000000000000000',
    generatedAt: '2026-08-02T12:00:00Z',
    present: true,
    repeated: false,
    values: { cpu_instructions: null, read_bytes: null, write_bytes: null, read_entries: null, write_entries: null },
    changePct: { cpu_instructions: null, read_bytes: null, write_bytes: null, read_entries: null, write_entries: null },
    change: { cpu_instructions: null, read_bytes: null, write_bytes: null, read_entries: null, write_entries: null },
    base: { cpu_instructions: null, read_bytes: null, write_bytes: null, read_entries: null, write_entries: null },
    memory: null,
    memoryChangePct: null,
    pctOfNetworkCap: null,
    ...overrides,
  };
}

function measured(cpu: number | null, change: number | null = null, overrides: Partial<FunctionRow> = {}): FunctionRow {
  const base = row(overrides);
  return {
    ...base,
    values: { ...base.values, cpu_instructions: cpu },
    changePct: { ...base.changePct, cpu_instructions: change },
  };
}

function summary(name: string, latest: FunctionRow, inLatestSnapshot = true): FunctionSummary {
  return { name, latest, inLatestSnapshot, recent: [latest], stability: { metric: 'cpu_instructions', measurements: 1, changes: 0, changedCount: 0, usualAbsPct: null, largestAbsPct: null, latest: null, enough: false } };
}

const names = (summaries: FunctionSummary[]) => summaries.map(s => s.name);
const by = (key: SummarySortKey, direction: 'asc' | 'desc'): SortSpec<SummarySortKey>[] => [{ key, direction }];

describe('nextSort', () => {
  it('cycles a column ascending, descending, then back to the original order', () => {
    const asc = nextSort<SummarySortKey>([], 'cpu_instructions', false);
    expect(asc).toEqual([{ key: 'cpu_instructions', direction: 'asc' }]);
    const desc = nextSort(asc, 'cpu_instructions', false);
    expect(desc).toEqual([{ key: 'cpu_instructions', direction: 'desc' }]);
    expect(nextSort(desc, 'cpu_instructions', false)).toEqual([]);
  });

  it('replaces the sort on a plain selection and builds it up on an additive one', () => {
    const multi = nextSort<SummarySortKey>(by('measured', 'asc'), 'cpu_instructions', true);
    expect(multi).toEqual([
      { key: 'measured', direction: 'asc' },
      { key: 'cpu_instructions', direction: 'asc' },
    ]);
    // Cycling the second column in place, then removing it, leaves the first alone.
    const reversed = nextSort(multi, 'cpu_instructions', true);
    expect(reversed[1]).toEqual({ key: 'cpu_instructions', direction: 'desc' });
    expect(nextSort(reversed, 'cpu_instructions', true)).toEqual(by('measured', 'asc'));
    expect(nextSort(multi, 'cap', false)).toEqual(by('cap', 'asc'));
  });
});

describe('sortSummaries', () => {
  it('keeps unknown values last in both directions and sorts a known 0 as a measurement', () => {
    const summaries = [
      summary('unknown', measured(null)),
      summary('zero', measured(0)),
      summary('big', measured(300)),
      summary('repeated', row({ present: false, repeated: true })),
      summary('small', measured(100)),
    ];
    expect(names(sortSummaries(summaries, by('cpu_instructions', 'asc'), 'value')))
      .toEqual(['zero', 'small', 'big', 'unknown', 'repeated']);
    expect(names(sortSummaries(summaries, by('cpu_instructions', 'desc'), 'value')))
      .toEqual(['big', 'small', 'zero', 'unknown', 'repeated']);
  });

  it('sorts a metric by its change when asked, with an unknown change last', () => {
    const summaries = [
      summary('no_previous', measured(10, null)),
      summary('rose_most', measured(20, 50)),
      summary('unchanged', measured(30, 0)),
      summary('fell', measured(40, -25)),
    ];
    expect(names(sortSummaries(summaries, by('cpu_instructions', 'desc'), 'change')))
      .toEqual(['rose_most', 'unchanged', 'fell', 'no_previous']);
    // The same column by value is a different order, so the toggle is what decided it.
    expect(names(sortSummaries(summaries, by('cpu_instructions', 'desc'), 'value')))
      .toEqual(['fell', 'unchanged', 'rose_most', 'no_previous']);
  });

  it('keeps the given order for equal rows and for no sort at all', () => {
    const summaries = [summary('second', measured(100)), summary('first', measured(100)), summary('third', measured(100))];
    expect(names(sortSummaries(summaries, by('cpu_instructions', 'asc'), 'value'))).toEqual(['second', 'first', 'third']);
    expect(sortSummaries(summaries, [], 'value')).toBe(summaries);
  });

  it('sorts names the way people read them', () => {
    const summaries = [summary('fn10', measured(1)), summary('fn2', measured(1)), summary('Fn1', measured(1))];
    expect(names(sortSummaries(summaries, by('name', 'asc'), 'value'))).toEqual(['Fn1', 'fn2', 'fn10']);
    expect(names(sortSummaries(summaries, by('name', 'desc'), 'value'))).toEqual(['fn10', 'fn2', 'Fn1']);
  });

  it('sorts Measured at by status, then by when the measurement was taken', () => {
    const summaries = [
      summary('gone', measured(1, null, { generatedAt: '2026-08-01T12:00:00Z' }), false),
      summary('here', measured(1)),
      summary('gone_later', measured(1, null, { generatedAt: '2026-08-01T18:00:00Z' }), false),
      summary('unrecorded_time', measured(1, null, { generatedAt: '' }), false),
    ];
    expect(names(sortSummaries(summaries, by('measured', 'asc'), 'value')))
      .toEqual(['here', 'gone', 'gone_later', 'unrecorded_time']);
    expect(names(sortSummaries(summaries, by('measured', 'desc'), 'value')))
      .toEqual(['gone_later', 'gone', 'unrecorded_time', 'here']);
  });

  it('sorts by status and then by the size of the change', () => {
    const summaries = [
      summary('gone_big_rise', measured(1, 90), false),
      summary('here_small_rise', measured(1, 10)),
      summary('here_big_rise', measured(1, 50)),
      summary('here_unknown', measured(1, null)),
    ];
    const sort: SortSpec<SummarySortKey>[] = [
      { key: 'measured', direction: 'asc' },
      { key: 'cpu_instructions', direction: 'desc' },
    ];
    // Measured-at times are equal within a status here, so the change breaks the tie.
    expect(names(sortSummaries(summaries, sort, 'change')))
      .toEqual(['here_big_rise', 'here_small_rise', 'here_unknown', 'gone_big_rise']);
  });

  it('keeps an unrecorded network cap last, whichever way metrics sort', () => {
    const summaries = [
      summary('unrecorded', measured(1, 5)),
      summary('low', measured(1, 5, { pctOfNetworkCap: 2 })),
      summary('high', measured(1, 5, { pctOfNetworkCap: 40 })),
    ];
    expect(names(sortSummaries(summaries, by('cap', 'asc'), 'change'))).toEqual(['low', 'high', 'unrecorded']);
    expect(names(sortSummaries(summaries, by('cap', 'desc'), 'change'))).toEqual(['high', 'low', 'unrecorded']);
  });
});

describe('sortHistoryRows', () => {
  // Newest first, as the table gives them: a gap, then two measurements and an old
  // snapshot with no commit or time recorded.
  const rows = [
    row({ commit: 'ddddddd', generatedAt: '2026-08-04T12:00:00Z', present: false }),
    measured(300, 50, { commit: 'ccccccc', generatedAt: '2026-08-03T12:00:00Z' }),
    measured(0, null, { commit: 'bbbbbbb', generatedAt: '2026-08-02T12:00:00Z' }),
    measured(100, null, { commit: '', generatedAt: '' }),
  ];
  const commits = (sorted: FunctionRow[]) => sorted.map(r => r.commit);

  it('keeps newest first until a column is chosen', () => {
    expect(commits(sortHistoryRows(rows, [], 'value'))).toEqual(['ddddddd', 'ccccccc', 'bbbbbbb', '']);
    expect(commits(sortHistoryRows(rows, [{ key: 'generated', direction: 'asc' }], 'value')))
      .toEqual(['bbbbbbb', 'ccccccc', 'ddddddd', '']);
    expect(commits(sortHistoryRows(rows, [{ key: 'generated', direction: 'desc' }], 'value')))
      .toEqual(['ddddddd', 'ccccccc', 'bbbbbbb', '']);
  });

  it('keeps gaps and unrecorded commits last in both directions', () => {
    expect(commits(sortHistoryRows(rows, [{ key: 'cpu_instructions', direction: 'asc' }], 'value')))
      .toEqual(['bbbbbbb', '', 'ccccccc', 'ddddddd']);
    expect(commits(sortHistoryRows(rows, [{ key: 'cpu_instructions', direction: 'desc' }], 'value')))
      .toEqual(['ccccccc', '', 'bbbbbbb', 'ddddddd']);
    expect(commits(sortHistoryRows(rows, [{ key: 'commit', direction: 'desc' }], 'value')))
      .toEqual(['ddddddd', 'ccccccc', 'bbbbbbb', '']);
  });
});

describe('parseStoredSort', () => {
  const keys: SummarySortKey[] = ['name', 'measured', 'cpu_instructions', 'cap'];

  it('reads back a sort it wrote', () => {
    const stored = JSON.stringify({ sort: [{ key: 'measured', direction: 'asc' }, { key: 'cap', direction: 'desc' }], metricBy: 'change' });
    expect(parseStoredSort(stored, keys)).toEqual({
      sort: [{ key: 'measured', direction: 'asc' }, { key: 'cap', direction: 'desc' }],
      metricBy: 'change',
    });
  });

  it('trusts stored text only as far as this table has the columns', () => {
    expect(parseStoredSort(null, keys)).toEqual({ sort: [], metricBy: 'value' });
    expect(parseStoredSort('not json', keys)).toEqual({ sort: [], metricBy: 'value' });
    expect(parseStoredSort('"cpu"', keys)).toEqual({ sort: [], metricBy: 'value' });
    const stale = JSON.stringify({
      sort: [
        { key: 'memory_bytes', direction: 'asc' },
        { key: 'name', direction: 'sideways' },
        { key: 'cap', direction: 'asc' },
        { key: 'cap', direction: 'desc' },
        'name',
      ],
      metricBy: 'size',
    });
    expect(parseStoredSort(stale, keys)).toEqual({ sort: [{ key: 'cap', direction: 'asc' }], metricBy: 'value' });
  });
});
