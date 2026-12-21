// @vitest-environment node
// Property tests: rules from the comments in metrics.ts and trends.ts, checked on random
// histories. Gaps, zeros, unknown values, repeated names and removed functions combine in
// more ways than the example tables can list. On a failure fast-check shrinks the history to
// a small counterexample and prints the seed and path that replay it:
//   fc.assert(property, { seed: <seed>, path: '<path>' })
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { Snapshot, SnapshotFunction } from './api';
import {
  comparisonRows,
  functionHistory,
  functionKey,
  functionSummaries,
  detectRegressions,
  METRIC_KEYS,
  metricValue,
  stackedSeries,
  toChartPoints,
  toRelativePoints,
} from './metrics';
import type { MetricKey } from './metrics';
import { CAP_HORIZON_COMMITS, CAP_WARNING_PCT, CAP_WINDOW, capRuleApplies, CREEP_RISES, CREEP_TOTAL_PCT, findTrends, slope } from './trends';

// A small pool of names, so that repeats, gaps and removals happen often.
const NAMES = ['mint', 'burn', 'swap', 'Mint'];
// A name no generated history uses: the "unrelated function".
const UNRELATED = 'unrelated_fn';

const RUNS = { numRuns: 300 };

// Real zeros are common, so a zero is never mistaken for an unknown value or the reverse.
const count = fc.oneof(fc.constant(0), fc.nat({ max: 1_000_000 }));
// Footprint entries: a number, null (not reported) or absent (schema 1.0).
const entries = fc.oneof(count, fc.constant(null), fc.constant(undefined));
// pct_of_network_cap: 0 means "not recorded" (snapshots made before core read caps).
const capPct = fc.oneof(fc.constant(0), fc.double({ min: 0.01, max: 120, noNaN: true }));

function functionEntry(names: readonly string[]): fc.Arbitrary<SnapshotFunction> {
  return fc.record({
    name: fc.constantFrom(...names),
    fixture_id: fc.constantFrom('f1', 'f2', ''),
    cpu_instructions: count,
    memory_bytes: fc.constant(null),
    read_bytes: count,
    write_bytes: count,
    read_entries: entries,
    write_entries: entries,
    pct_of_network_cap: capPct,
  });
}

// Snapshots in order; commit SHAs are numbered so a failure is easy to read.
function historyOf(names: readonly string[] = NAMES, maxLength = 12): fc.Arbitrary<Snapshot[]> {
  return fc
    .array(fc.array(functionEntry(names), { maxLength: 6 }), { maxLength })
    .map(perSnapshot =>
      perSnapshot.map((functions, i) => ({
        schema_version: '2.0',
        network: 'testnet',
        generated_at: `2026-10-01T00:00:${String(i).padStart(2, '0')}Z`,
        commit_sha: `c${String(i).padStart(6, '0')}`,
        functions,
      })),
    );
}

const history = historyOf();
const metric = fc.constantFrom<MetricKey>(...METRIC_KEYS);
const name = fc.constantFrom(...NAMES);

function raw(fn: SnapshotFunction, key: MetricKey): number | null {
  const value = fn[key];
  return typeof value === 'number' ? value : null;
}

// The snapshot's value for one function if the rules say it is known, else null.
function knownValue(snapshot: Snapshot, fnName: string, key: MetricKey): number | null {
  const matches = snapshot.functions.filter(f => f.name === fnName);
  return matches.length === 1 ? raw(matches[0], key) : null;
}

// Adds an entry for UNRELATED to every snapshot whose flag is set.
function withUnrelated(snapshots: Snapshot[], flags: boolean[], extra: SnapshotFunction): Snapshot[] {
  return snapshots.map((s, i) => (flags[i] ? { ...s, functions: [...s.functions, { ...extra, name: UNRELATED }] } : s));
}

const unrelatedArgs = fc.tuple(history, fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }), functionEntry([UNRELATED]));

describe('metricValue on random snapshots', () => {
  it('an unknown value never becomes a number', async () => {
    await fc.assert(
      fc.property(history, name, metric, (snapshots, fnName, key) => {
        for (const snapshot of snapshots) {
          expect(metricValue(snapshot, fnName, key)).toBe(knownValue(snapshot, fnName, key));
        }
      }),
      RUNS,
    );
  });

  it('a sum is never partial: it is the sum of every entry, or null when any value is unknown', async () => {
    await fc.assert(
      fc.property(history, metric, (snapshots, key) => {
        for (const snapshot of snapshots) {
          const values = snapshot.functions.map(f => raw(f, key));
          const want = values.length === 0 || values.includes(null) ? null : (values as number[]).reduce((a, b) => a + b, 0);
          expect(metricValue(snapshot, 'all', key)).toBe(want);
        }
      }),
      RUNS,
    );
  });

  it('chart points and comparison rows carry the same values, so a gap stays a gap', async () => {
    await fc.assert(
      fc.property(history, fc.subarray(NAMES), (snapshots, names) => {
        const points = toChartPoints(snapshots, 'all');
        const rows = comparisonRows(snapshots, names, 'cpu_instructions');
        snapshots.forEach((snapshot, i) => {
          for (const key of METRIC_KEYS) expect(points[i][key]).toBe(metricValue(snapshot, 'all', key));
          for (const n of names) expect(rows[i][functionKey(n)]).toBe(knownValue(snapshot, n, 'cpu_instructions'));
        });
      }),
      RUNS,
    );
  });
});

describe('functionHistory on random histories', () => {
  it('has one row per snapshot; a snapshot without exactly one entry is unmeasured', async () => {
    await fc.assert(
      fc.property(history, name, (snapshots, fnName) => {
        const rows = functionHistory(snapshots, fnName);
        expect(rows).toHaveLength(snapshots.length);
        rows.forEach((row, i) => {
          const matches = snapshots[i].functions.filter(f => f.name === fnName);
          expect(row.present).toBe(matches.length === 1);
          expect(row.repeated).toBe(matches.length > 1);
          for (const key of METRIC_KEYS) expect(row.values[key]).toBe(knownValue(snapshots[i], fnName, key));
          if (!row.present) {
            expect(Object.values(row.changePct).every(v => v === null)).toBe(true);
            expect(row.pctOfNetworkCap).toBeNull();
          } else {
            const cap = matches[0].pct_of_network_cap;
            expect(row.pctOfNetworkCap).toBe(cap > 0 ? cap : null);
          }
        });
      }),
      RUNS,
    );
  });

  it('a change is taken against the last measurement, never from 0 or an unknown value, and is finite', async () => {
    await fc.assert(
      fc.property(history, name, (snapshots, fnName) => {
        const rows = functionHistory(snapshots, fnName);
        let previous: (typeof rows)[number] | null = null;
        for (const row of rows) {
          for (const key of METRIC_KEYS) {
            const value = row.values[key];
            const before = previous ? previous.values[key] : null;
            const change = row.changePct[key];
            if (value === null || before === null || before === 0) {
              expect(change).toBeNull();
            } else {
              expect(change).not.toBeNull();
              expect(Number.isFinite(change)).toBe(true);
              expect(change).toBeCloseTo(((value - before) / before) * 100, 9);
            }
          }
          if (row.present) previous = row;
        }
      }),
      RUNS,
    );
  });

  it('adding an unrelated function never changes another function\'s history', async () => {
    await fc.assert(
      fc.property(unrelatedArgs, ([snapshots, flags, extra]) => {
        const changed = withUnrelated(snapshots, flags, extra);
        for (const n of NAMES) expect(functionHistory(changed, n)).toEqual(functionHistory(snapshots, n));
      }),
      RUNS,
    );
  });
});

describe('functionSummaries on random histories', () => {
  it('lists every function once, latest-snapshot functions first', async () => {
    await fc.assert(
      fc.property(history, snapshots => {
        const summaries = functionSummaries(snapshots);
        const all = new Set(snapshots.flatMap(s => s.functions.map(f => f.name)));
        const latest = new Set(snapshots.at(-1)?.functions.map(f => f.name) ?? []);
        expect(summaries.map(s => s.name).sort()).toEqual([...all].sort());
        const flags = summaries.map(s => s.inLatestSnapshot);
        summaries.forEach(s => expect(s.inLatestSnapshot).toBe(latest.has(s.name)));
        // Once a function outside the latest snapshot appears, none from it follows.
        expect(flags.indexOf(false) === -1 || !flags.slice(flags.indexOf(false)).includes(true)).toBe(true);
      }),
      RUNS,
    );
  });
});

describe('detectRegressions on random histories', () => {
  // Core's default rule (#212): a rise of more than 10%, or any rise from 0.
  const rose = (before: number, now: number) => (before > 0 ? ((now - before) / before) * 100 > 10 : now > 0);

  it('depends only on the last two snapshots and on functions measured once in both', async () => {
    await fc.assert(
      fc.property(history, snapshots => {
        const affected = new Set<MetricKey>();
        let functions = 0;
        if (snapshots.length >= 2) {
          for (const n of NAMES) {
            let regressed = false;
            for (const key of METRIC_KEYS) {
              const now = knownValue(snapshots[snapshots.length - 1], n, key);
              const before = knownValue(snapshots[snapshots.length - 2], n, key);
              if (now !== null && before !== null && rose(before, now)) {
                regressed = true;
                affected.add(key);
              }
            }
            if (regressed) functions += 1;
          }
        }
        const want = {
          hasRegression: functions > 0,
          affectedFunctions: functions,
          affectedMetrics: METRIC_KEYS.filter(key => affected.has(key)),
          comparable: snapshots.length >= 2,
        };
        expect(detectRegressions(snapshots)).toEqual(want);
        expect(detectRegressions(snapshots.slice(-2))).toEqual(snapshots.length >= 2 ? want : { ...want, comparable: false });
      }),
      RUNS,
    );
  });
});

describe('stackedSeries on random histories', () => {
  it('the parts add up to the total, or every part is a gap', async () => {
    await fc.assert(
      fc.property(history, metric, fc.boolean(), (snapshots, key, openOther) => {
        const { parts, rows } = stackedSeries(snapshots, key, openOther);
        snapshots.forEach((snapshot, i) => {
          const total = metricValue(snapshot, 'all', key);
          const values = parts.map(p => rows[i][p.key]);
          if (total === null) {
            expect(values.every(v => v === null)).toBe(true);
          } else {
            expect(values.reduce<number>((sum, v) => sum + (typeof v === 'number' ? v : 0), 0)).toBe(total);
          }
        });
      }),
      RUNS,
    );
  });
});

describe('toRelativePoints on random series', () => {
  it('an unknown value never becomes 0%, and the base point is 0%', async () => {
    await fc.assert(
      fc.property(history, name, (snapshots, fnName) => {
        const points = comparisonRows(snapshots, [fnName], 'cpu_instructions');
        const key = functionKey(fnName);
        const { points: relative, bases } = toRelativePoints(points, [key]);
        points.forEach((point, i) => {
          if (point[key] === null) expect(relative[i][key]).toBeNull();
        });
        const base = bases[key];
        if (base.status === 'ok') {
          const index = points.findIndex(p => p.commit === base.commit);
          expect(relative[index][key]).toBe(0);
          expect(relative.slice(0, index).every(p => p[key] === null)).toBe(true);
        } else {
          expect(relative.every(p => p[key] === null)).toBe(true);
        }
      }),
      RUNS,
    );
  });
});

describe('slope', () => {
  it('recovers the slope of a straight line and ignores a constant offset', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -1000, max: 1000 }),
        fc.integer({ min: -100, max: 100 }),
        fc.integer({ min: 2, max: 20 }),
        (offset, step, length) => {
          const line = Array.from({ length }, (_, x) => offset + step * x);
          expect(slope(line)).toBeCloseTo(step, 9);
        },
      ),
      RUNS,
    );
  });
});

// Uniform random values almost never trend, so the trend rules get histories built from random
// walks: values mostly rise, and a function is sometimes missing, repeated, or without a cap figure.
const TREND_NAMES = ['mint', 'burn'];

const trendStep = fc.record({
  presence: fc.oneof(
    { arbitrary: fc.constant('once' as const), weight: 8 },
    { arbitrary: fc.constant('missing' as const), weight: 1 },
    { arbitrary: fc.constant('repeated' as const), weight: 1 },
  ),
  cpu: fc.integer({ min: -100, max: 400 }),
  bytes: fc.integer({ min: -5, max: 40 }),
  capNoise: fc.double({ min: -1, max: 1, noNaN: true }),
  noCap: fc.oneof({ arbitrary: fc.constant(false), weight: 9 }, { arbitrary: fc.constant(true), weight: 1 }),
  noEntries: fc.oneof({ arbitrary: fc.constant(false), weight: 9 }, { arbitrary: fc.constant(true), weight: 1 }),
});

const trendingHistory: fc.Arbitrary<Snapshot[]> = fc
  .tuple(
    fc.array(fc.tuple(trendStep, trendStep), { minLength: 1, maxLength: 14 }),
    // Start value of CPU, start and drift per commit of the cap share.
    fc.tuple(fc.nat({ max: 5000 }), fc.double({ min: 0, max: 85, noNaN: true }), fc.double({ min: -1, max: 8, noNaN: true })),
  )
  .map(([steps, [startCpu, startCap, capDrift]]) => {
    const state = TREND_NAMES.map(() => ({ cpu: startCpu, bytes: 100, cap: startCap }));
    return steps.map((perName, i) => {
      const functions: SnapshotFunction[] = [];
      perName.forEach((step, j) => {
        const s = state[j];
        s.cpu = Math.max(0, s.cpu + step.cpu);
        s.bytes = Math.max(0, s.bytes + step.bytes);
        s.cap = Math.min(120, Math.max(0.01, s.cap + capDrift + step.capNoise));
        if (step.presence === 'missing') return;
        const entry: SnapshotFunction = {
          name: TREND_NAMES[j],
          fixture_id: `${TREND_NAMES[j]}_fixture`,
          cpu_instructions: s.cpu,
          memory_bytes: null,
          read_bytes: s.bytes,
          write_bytes: s.bytes,
          read_entries: step.noEntries ? null : 3,
          write_entries: step.noEntries ? undefined : 1,
          pct_of_network_cap: step.noCap ? 0 : s.cap,
        };
        functions.push(entry);
        if (step.presence === 'repeated') functions.push({ ...entry, cpu_instructions: s.cpu + 1 });
      });
      return {
        schema_version: '2.0',
        network: 'testnet',
        generated_at: `2026-10-01T00:00:${String(i).padStart(2, '0')}Z`,
        commit_sha: `c${String(i).padStart(6, '0')}`,
        functions,
      };
    });
  });

describe('findTrends on random histories', () => {
  it('flags only functions in the latest snapshot, each alert backed by its own numbers', async () => {
    await fc.assert(
      fc.property(trendingHistory, snapshots => {
        const latest = new Set(snapshots.at(-1)?.functions.map(f => f.name) ?? []);
        const trends = findTrends(snapshots);
        for (const trend of trends) {
          expect(latest.has(trend.name)).toBe(true);
          const measured = functionHistory(snapshots, trend.name).filter(r => r.present);
          if (trend.kind === 'creep') {
            const window = measured.slice(-(CREEP_RISES + 1));
            expect(trend.values).toEqual(window.map(r => r.values[trend.metric]));
            expect(trend.commits).toEqual(window.map(r => r.commit));
            expect(trend.values.every((v, i) => i === 0 || v > trend.values[i - 1])).toBe(true);
            expect(trend.totalPct).toBeGreaterThanOrEqual(CREEP_TOTAL_PCT);
          } else {
            const window = measured.slice(-CAP_WINDOW);
            expect(trend.recent).toEqual(window.map(r => r.pctOfNetworkCap));
            expect(trend.commitsToWarning).toBeGreaterThanOrEqual(0);
            expect(trend.commitsToWarning).toBeLessThanOrEqual(CAP_HORIZON_COMMITS);
            if (trend.commitsToWarning === 0) expect(trend.recent.at(-1)).toBeGreaterThanOrEqual(CAP_WARNING_PCT);
          }
        }
        if (trends.some(t => t.kind === 'cap')) expect(capRuleApplies(snapshots)).toBe(true);
      }),
      RUNS,
    );
  });

  it('misses no creep: every metric that rose in each of the last measurements by 10% or more is flagged', async () => {
    await fc.assert(
      fc.property(trendingHistory, snapshots => {
        const trends = findTrends(snapshots);
        for (const fnName of new Set(snapshots.at(-1)?.functions.map(f => f.name) ?? [])) {
          const window = functionHistory(snapshots, fnName).filter(r => r.present).slice(-(CREEP_RISES + 1));
          for (const key of METRIC_KEYS) {
            const v = window.map(r => r.values[key]);
            const creeps =
              v.length === CREEP_RISES + 1 &&
              v.every((x, i) => x !== null && (i === 0 || x > (v[i - 1] as number))) &&
              (v[0] as number) > 0 &&
              (((v[v.length - 1] as number) - (v[0] as number)) / (v[0] as number)) * 100 >= CREEP_TOTAL_PCT;
            expect(trends.some(t => t.kind === 'creep' && t.name === fnName && t.metric === key)).toBe(creeps);
          }
        }
      }),
      RUNS,
    );
  });

  it('flags a function already at the cap warning when its last measurements all have a cap figure', async () => {
    await fc.assert(
      fc.property(trendingHistory, snapshots => {
        const trends = findTrends(snapshots);
        for (const fnName of new Set(snapshots.at(-1)?.functions.map(f => f.name) ?? [])) {
          const window = functionHistory(snapshots, fnName).filter(r => r.present).slice(-CAP_WINDOW);
          const complete = window.length === CAP_WINDOW && window.every(r => r.pctOfNetworkCap !== null);
          const atWarning = complete && (window.at(-1)?.pctOfNetworkCap as number) >= CAP_WARNING_PCT;
          if (atWarning) expect(trends).toContainEqual(expect.objectContaining({ kind: 'cap', name: fnName, commitsToWarning: 0 }));
          if (!complete) expect(trends.some(t => t.kind === 'cap' && t.name === fnName)).toBe(false);
        }
      }),
      RUNS,
    );
  });

  it('adding an unrelated function never changes another function\'s alerts', async () => {
    await fc.assert(
      fc.property(trendingHistory, fc.array(fc.boolean(), { minLength: 14, maxLength: 14 }), functionEntry([UNRELATED]), (snapshots, flags, extra) => {
        const changed = withUnrelated(snapshots, flags, extra);
        expect(findTrends(changed).filter(t => t.name !== UNRELATED)).toEqual(findTrends(snapshots));
      }),
      RUNS,
    );
  });
});
