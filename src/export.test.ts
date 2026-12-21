import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildChartCsv, chartCsvFilename, csvSourceSlug, CSV_METRIC_COLUMNS, safeSlug, triggerDownload } from './export';
import type { SeriesRow } from './metrics';

describe('buildChartCsv', () => {
  const columns = CSV_METRIC_COLUMNS;

  it('writes the header with units, empty cells for unknowns and real zeros as 0', () => {
    const points: SeriesRow[] = [
      { commit: 'aaaaaaa', cpu_instructions: 291573, read_bytes: 0, write_bytes: 80, read_entries: null, write_entries: 1 },
      { commit: 'bbbbbbb', cpu_instructions: null, read_bytes: 150, write_bytes: null, read_entries: 3, write_entries: null },
    ];

    expect(buildChartCsv(points, columns)).toBe(
      [
        'commit,cpu_instructions (instructions),read_bytes (bytes),write_bytes (bytes),read_entries (entries),write_entries (entries)',
        'aaaaaaa,291573,0,80,,1',
        'bbbbbbb,,150,,3,',
      ].join('\r\n') + '\r\n',
    );
  });

  it('quotes fields with commas, quotes or line breaks per RFC 4180', () => {
    const points: SeriesRow[] = [
      { commit: 'a,b', 'fn:mint::cpu_instructions': 10 },
      { commit: 'say "hi"', 'fn:mint::cpu_instructions': null },
    ];
    const csvColumns = [{ key: 'fn:mint::cpu_instructions', header: 'mint cpu_instructions (instructions)' }];

    expect(buildChartCsv(points, csvColumns)).toBe(
      'commit,mint cpu_instructions (instructions)\r\n"a,b",10\r\n"say ""hi""",\r\n',
    );
  });

  it('writes only the header when there are no points', () => {
    expect(buildChartCsv([], columns)).toBe(
      'commit,cpu_instructions (instructions),read_bytes (bytes),write_bytes (bytes),read_entries (entries),write_entries (entries)\r\n',
    );
  });
});

describe('csvSourceSlug', () => {
  it.each([
    { name: 'a github:// source', url: 'github://BudgetGate/budgetgate-action-test/budgetgate-history/history.json', want: 'BudgetGate-budgetgate-action-test' },
    { name: 'a raw.githubusercontent.com source', url: 'https://raw.githubusercontent.com/BudgetGate/budgetgate-action-test/budgetgate-history/history.json', want: 'BudgetGate-budgetgate-action-test' },
    { name: 'no URL (sample data)', url: '', want: 'sample' },
    { name: 'another https source', url: 'https://example.test/history.json', want: 'example.test' },
    { name: 'a malformed URL', url: 'not a url', want: 'source' },
  ])('$name → $want', ({ url, want }) => {
    expect(csvSourceSlug(url)).toBe(want);
  });
});

describe('chartCsvFilename', () => {
  it.each([
    { name: 'all functions from a GitHub source', url: 'github://BudgetGate/budgetgate-action-test/budgetgate-history/history.json', selection: [], want: 'budgetgate-BudgetGate-budgetgate-action-test-all.csv' },
    { name: 'one function from a GitHub source', url: 'https://raw.githubusercontent.com/BudgetGate/budgetgate-action-test/budgetgate-history/history.json', selection: ['mint'], want: 'budgetgate-BudgetGate-budgetgate-action-test-mint.csv' },
    { name: 'sample data', url: '', selection: [], want: 'budgetgate-sample-all.csv' },
    { name: 'sample data for one function', url: '', selection: ['transfer'], want: 'budgetgate-sample-transfer.csv' },
    { name: 'a function name with unsafe characters', url: '', selection: ['mint/burn'], want: 'budgetgate-sample-mint-burn.csv' },
    { name: 'compared functions', url: '', selection: ['mint', 'burn'], want: 'budgetgate-sample-mint_burn.csv' },
  ])('$name', ({ url, selection, want }) => {
    expect(chartCsvFilename(url, selection)).toBe(want);
  });
});

describe('safeSlug', () => {
  it('keeps letters and digits and replaces unsafe characters', () => {
    expect(safeSlug(' mint ')).toBe('mint');
    expect(safeSlug('a b/c')).toBe('a-b-c');
    expect(safeSlug('///')).toBe('source');
  });
});

describe('triggerDownload', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // jsdom has no URL.createObjectURL, so it is stubbed here; the file save itself is browser-only.
  it('creates an anchor with the file name and clicks it', () => {
    const create = vi.fn(() => 'blob:test-url');
    const revoke = vi.fn();
    const original = {
      create: URL.createObjectURL,
      revoke: URL.revokeObjectURL,
    };
    URL.createObjectURL = create as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = revoke as unknown as typeof URL.revokeObjectURL;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    try {
      const blob = new Blob(['a,b\r\n'], { type: 'text/csv' });
      triggerDownload('budgetgate-sample-all.csv', blob);

      const clicked = click.mock.contexts[0] as HTMLAnchorElement;
      expect(create).toHaveBeenCalledWith(blob);
      expect(clicked).toBeInstanceOf(HTMLAnchorElement);
      expect(clicked.download).toBe('budgetgate-sample-all.csv');
      expect(clicked.getAttribute('href')).toBe('blob:test-url');
      expect(revoke).toHaveBeenCalledWith('blob:test-url');
      expect(click).toHaveBeenCalledTimes(1);
    } finally {
      if (original.create) URL.createObjectURL = original.create;
      else delete (URL as unknown as Record<string, unknown>).createObjectURL;
      if (original.revoke) URL.revokeObjectURL = original.revoke;
      else delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
    }
  });
});
