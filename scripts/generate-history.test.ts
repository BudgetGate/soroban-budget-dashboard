import { describe, expect, it } from 'vitest';
import { parseHistory } from '../src/api.ts';
import type { SnapshotHistory } from '../src/api.ts';
import { notMeasured } from '../src/historyFile.ts';
import { functionHistory } from '../src/metrics.ts';
import { findTrends } from '../src/trends.ts';
import { generateHistory, outputPath, parseOptions } from './generate-history.ts';

const names = (history: SnapshotHistory) => [...new Set(history.snapshots.flatMap(s => s.functions.map(f => f.name)))];
const rows = (history: SnapshotHistory) => names(history).map(name => functionHistory(history.snapshots, name));

describe('generateHistory', () => {
  it('makes the chosen number of snapshots and functions, with no other effects', () => {
    const history = generateHistory({ snapshots: 200, functions: 7 });
    expect(history.snapshots).toHaveLength(200);
    expect(history.snapshots.every(s => s.functions.length === 7)).toBe(true);
    expect(names(history)).toHaveLength(7);
    expect(findTrends(history.snapshots)).toEqual([]);
    expect(rows(history).flat().every(r => !r.changePct.cpu_instructions)).toBe(true);
  });

  const everything = {
    snapshots: 30, functions: 6, gaps: 4, jumps: 3, growth: 1, removed: 1, repeated: 2, 'old-versions': 5, networks: 2,
  };

  it('gives the same file for the same seed and another for another seed', () => {
    const text = (seed: number) => JSON.stringify(generateHistory({ ...everything, seed }));
    expect(text(3)).toBe(text(3));
    expect(text(3)).not.toBe(text(4));
  });

  it('is marked as generated and still is after it is written and read', () => {
    const read = parseHistory(JSON.parse(JSON.stringify(generateHistory(everything))));
    expect(notMeasured(read)).toBe('generated');
    expect(read.snapshots.every(s => s.network.startsWith('generated') && s.commit_sha.startsWith('gen'))).toBe(true);
    expect(names(read).every(name => name.startsWith('generated_fn_'))).toBe(true);
  });

  // Several seeds, since an option that only sometimes works would pass with one.
  it.each([1, 2, 3, 4, 5])('has exactly the gaps, repeats, jumps and removals asked for (seed %i)', seed => {
    const base = { snapshots: 12, functions: 5, seed };

    const gaps = rows(generateHistory({ ...base, gaps: 6 }));
    expect(gaps.flat().filter(r => !r.present)).toHaveLength(6);
    // A gap ends: the function is in the first and the last snapshot.
    expect(gaps.every(r => r[0].present && r[11].present)).toBe(true);

    expect(rows(generateHistory({ ...base, repeated: 6 })).flat().filter(r => r.repeated)).toHaveLength(6);
    const jumps = rows(generateHistory({ ...base, jumps: 6 })).flat().filter(r => (r.changePct.cpu_instructions ?? 0) > 10);
    expect(jumps).toHaveLength(6);

    const removed = rows(generateHistory({ ...base, removed: 2 }));
    expect(removed).toHaveLength(5);
    expect(removed.filter(r => !r[11].present)).toHaveLength(2);
  });

  it('grows slowly: the creep alert sees it, and no single step is above 10%', () => {
    const history = generateHistory({ snapshots: 50, growth: 1 });
    const creep = findTrends(history.snapshots).filter(t => t.kind === 'creep' && t.metric === 'cpu_instructions');
    expect(creep).toHaveLength(1);
    expect(Math.max(...rows(history).flat().map(r => r.changePct.cpu_instructions ?? 0))).toBeLessThan(10);
  });

  it('writes old versions first, without entry counts, and takes turns between networks', () => {
    const { snapshots } = generateHistory({ snapshots: 5, 'old-versions': 2, networks: 2 });
    expect(snapshots.map(s => s.schema_version)).toEqual(['1.0', '1.0', '2.0', '2.0', '2.0']);
    expect(snapshots[0].functions[0]).not.toHaveProperty('read_entries');
    expect(snapshots[2].functions[0].read_entries).toBeGreaterThan(0);
    expect(snapshots.map(s => s.network)).toEqual(['generated-1', 'generated-2', 'generated-1', 'generated-2', 'generated-1']);
  });

  it.each([
    { options: { snapshots: 0 }, message: '--snapshots must be a whole number from 1 to 2000' },
    { options: { functions: 2, removed: 2 }, message: '--removed must be a whole number from 0 to 1' },
    { options: { snapshots: 2, gaps: 1 }, message: '--gaps must be a whole number from 0 to 0' },
    { options: { snapshots: 1, jumps: 1 }, message: '--jumps must be a whole number from 0 to 0' },
    { options: { snapshots: 3, 'old-versions': 4 }, message: '--old-versions must be a whole number from 0 to 3' },
    { options: { networks: 6 }, message: '--networks must be a whole number from 1 to 5' },
  ])('refuses $options', ({ options, message }) => {
    expect(() => generateHistory(options)).toThrow(message);
  });
});

describe('command line', () => {
  it('reads the options and names the file after them', () => {
    expect(parseOptions(['--snapshots', '200', '--seed=7', '--old-versions', '3'])).toMatchObject({
      help: false,
      name: 'history_snapshots-200_seed-7_old-versions-3',
      options: { snapshots: 200, functions: 4, seed: 7, 'old-versions': 3 },
    });
  });

  it.each([['--gaps', 'many'], ['--gaps', '1.5'], ['--unknown', '1']])('refuses %s %s', (...args) => {
    expect(() => parseOptions(args)).toThrow();
  });

  it('writes to the ignored folder only', () => {
    expect(outputPath('long.json').replaceAll('\\', '/')).toBe('generated/long.json');
    for (const name of ['../public/x', 'a/b', 'a\\b', '/tmp/x', '..', '']) expect(() => outputPath(name)).toThrow('--name');
  });
});
