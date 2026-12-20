// Writes a history with invented numbers, for trying the dashboard with long or untidy data:
//
//   npm run generate-history -- --snapshots 200 --functions 8 --gaps 5 --growth 1 --seed 7
//
// The file goes to generated/, which git ignores and the build does not read, and is marked as
// generated in its data, so the dashboard shows it under a "Generated data" note.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parseHistory } from '../src/api.ts';
import type { Snapshot, SnapshotFunction, SnapshotHistory } from '../src/api.ts';
import { notMeasuredText } from '../src/historyFile.ts';
import type { DashboardNote } from '../src/historyFile.ts';

export const OUTPUT_FOLDER = 'generated';

export const DEFAULT_OPTIONS = {
  snapshots: 20,
  functions: 4,
  seed: 1,
  gaps: 0,
  jumps: 0,
  growth: 0,
  removed: 0,
  repeated: 0,
  'old-versions': 0,
  networks: 1,
};

export type GeneratorOptions = typeof DEFAULT_OPTIONS;

const HELP = `Usage: npm run generate-history -- [options]

Writes a history with invented numbers to ${OUTPUT_FOLDER}/. The same options give the same file.

  --snapshots N     snapshots in the history (default ${DEFAULT_OPTIONS.snapshots}, at most 2000)
  --functions N     functions (default ${DEFAULT_OPTIONS.functions}, at most 500)
  --seed N          another seed gives other numbers (default ${DEFAULT_OPTIONS.seed})
  --gaps N          N times a function is missing from one snapshot
  --jumps N         N times a function's cost goes up by 20% to 80% and stays there
  --growth N        N functions grow by 4% in each of the last 10 snapshots
  --removed N       N functions are gone from some snapshot on
  --repeated N      N times a snapshot has two entries for one function
  --old-versions N  the first N snapshots have schema_version 1.0, without entry counts
  --networks N      the snapshots take turns on N networks (default ${DEFAULT_OPTIONS.networks}, at most 5)
  --name NAME       file name without .json (default: from the options)
  --help            show this text
`;

const GROWTH_SNAPSHOTS = 10;
const GROWTH_STEP = 1.04;
const MAX_JUMPS_PER_FUNCTION = 5;

// Per-transaction limits of testnet at protocol 29 (core's testdata/README.md), for pct_of_network_cap.
const CAPS = { cpu: 400_000_000, readBytes: 200_000, writeBytes: 132_096, readEntries: 400, writeEntries: 200 };

// mulberry32: a small generator of numbers from 0 up to 1 that depend only on the seed.
function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function checkOptions(o: GeneratorOptions): void {
  const limit = (name: keyof GeneratorOptions, min: number, max: number, why = '') => {
    if (!Number.isInteger(o[name]) || o[name] < min || o[name] > max) {
      throw new Error(`--${name} must be a whole number from ${min} to ${max}${why}.`);
    }
  };
  limit('snapshots', 1, 2000);
  limit('functions', 1, 500);
  limit('seed', 0, 4294967295);
  limit('networks', 1, 5);
  limit('old-versions', 0, o.snapshots, ' (the number of snapshots)');
  limit('removed', 0, o.snapshots > 1 ? o.functions - 1 : 0, ' (one function has to stay, and it takes two snapshots)');
  const staying = o.functions - o.removed;
  limit('growth', 0, o.snapshots > 1 ? staying : 0, ' (functions that are not removed, and it takes two snapshots)');
  limit('gaps', 0, Math.max(0, o.snapshots - 2) * staying, ' (snapshots between the first and the last, times functions that are not removed)');
  limit('repeated', 0, o.snapshots * staying - o.gaps, ' (snapshots times functions that are not removed, less the gaps)');
  limit(
    'jumps', 0, (staying - o.growth) * Math.min(MAX_JUMPS_PER_FUNCTION, o.snapshots - 1),
    ` (at most ${MAX_JUMPS_PER_FUNCTION} for each function that neither grows nor is removed)`,
  );
}

export function generateHistory(given: Partial<GeneratorOptions> = {}): SnapshotHistory {
  const o = { ...DEFAULT_OPTIONS, ...given };
  checkOptions(o);
  const random = randomFrom(o.seed);
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  // Takes `count` different items in a random order.
  const pick = <T>(items: T[], count: number): T[] => {
    const left = [...items];
    return Array.from({ length: count }, () => left.splice(between(0, left.length - 1), 1)[0]);
  };
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
  // One function in one snapshot, as a number.
  const cell = (snapshot: number, fn: number) => snapshot * o.functions + fn;

  const all = range(0, o.functions);
  const removedFrom = new Map(pick(all, o.removed).map(f => [f, between(Math.ceil(o.snapshots / 2), o.snapshots - 1)]));
  const staying = all.filter(f => !removedFrom.has(f));
  const growing = new Set(pick(staying, o.growth));

  const cells = (from: number, to: number) => range(from, to).flatMap(s => staying.map(f => cell(s, f)));
  const gaps = new Set(pick(cells(1, o.snapshots - 1), o.gaps));
  const repeated = new Set(pick(cells(0, o.snapshots).filter(c => !gaps.has(c)), o.repeated));

  const steady = staying.filter(f => !growing.has(f));
  const jumping = pick(steady, steady.length);
  const jumps = new Map<number, number>();
  for (let i = 0; i < o.jumps; i++) {
    const f = jumping[i % jumping.length];
    const [s] = pick(range(1, o.snapshots).filter(n => !jumps.has(cell(n, f))), 1);
    jumps.set(cell(s, f), 1.2 + random() * 0.6);
  }

  const costs = all.map(() => {
    const writeEntries = between(0, 4);
    return {
      cpu: between(200_000, 2_000_000),
      readBytes: between(0, 3) * 144,
      writeBytes: writeEntries * between(60, 150),
      writeEntries,
      readEntries: writeEntries + between(2, 5),
    };
  });
  const scale = all.map(() => 1);

  const snapshots = range(0, o.snapshots).map((s): Snapshot => {
    const old = s < o['old-versions'];
    const functions: SnapshotFunction[] = [];
    for (const f of all) {
      if (growing.has(f) && s > 0 && s >= o.snapshots - GROWTH_SNAPSHOTS) scale[f] *= GROWTH_STEP;
      scale[f] *= jumps.get(cell(s, f)) ?? 1;
      if (gaps.has(cell(s, f)) || s >= (removedFrom.get(f) ?? Infinity)) continue;
      const cost = costs[f];
      const cpu = Math.round(cost.cpu * scale[f]);
      const writeBytes = Math.round(cost.writeBytes * scale[f]);
      const share = Math.max(
        cpu / CAPS.cpu, cost.readBytes / CAPS.readBytes, writeBytes / CAPS.writeBytes,
        cost.readEntries / CAPS.readEntries, cost.writeEntries / CAPS.writeEntries,
      );
      const name = `generated_fn_${f + 1}`;
      const entry: SnapshotFunction = {
        name,
        fixture_id: name,
        cpu_instructions: cpu,
        memory_bytes: old ? 1000 : null,
        read_bytes: cost.readBytes,
        write_bytes: writeBytes,
        ...(!old && { read_entries: cost.readEntries, write_entries: cost.writeEntries }),
        pct_of_network_cap: Math.round(share * 10_000) / 100,
      };
      functions.push(entry);
      if (repeated.has(cell(s, f))) functions.push({ ...entry, fixture_id: `${name}_again`, cpu_instructions: cpu * 2 });
    }
    return {
      schema_version: old ? '1.0' : '2.0',
      network: o.networks === 1 ? 'generated' : `generated-${(s % o.networks) + 1}`,
      // One a day from a fixed date, so the same options always give the same file.
      generated_at: new Date(Date.UTC(2020, 0, 1 + s)).toISOString(),
      // Not a possible SHA, and short enough for the charts to show it whole.
      commit_sha: `gen${String(s + 1).padStart(4, '0')}`,
      functions,
    };
  });

  const note: DashboardNote & { options: GeneratorOptions } = {
    not_measured: 'generated',
    text: notMeasuredText('generated'),
    options: o,
  };
  return parseHistory({ dashboard_note: note, snapshots });
}

// Only a plain name, so a generated file cannot land in src/, public/ or anywhere else.
export function outputPath(name: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    throw new Error('--name can have letters, digits, ".", "_" and "-" only, and no folder.');
  }
  return join(OUTPUT_FOLDER, `${name.replace(/\.json$/i, '')}.json`);
}

const OPTION_NAMES = Object.keys(DEFAULT_OPTIONS) as (keyof GeneratorOptions)[];

function defaultName(o: GeneratorOptions): string {
  const changed = OPTION_NAMES.filter(key => o[key] !== DEFAULT_OPTIONS[key]).map(key => `${key}-${o[key]}`);
  return ['history', ...changed].join('_');
}

export function parseOptions(args: string[]): { help: boolean; name: string; options: GeneratorOptions } {
  const { values } = parseArgs({
    args,
    options: {
      ...Object.fromEntries(OPTION_NAMES.map(key => [key, { type: 'string' as const }])),
      name: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  const given = values as Record<string, string | boolean | undefined>;
  const options = { ...DEFAULT_OPTIONS };
  for (const key of OPTION_NAMES) {
    const value = given[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new Error(`--${key} must be a whole number.`);
    options[key] = Number(value);
  }
  return {
    help: given.help === true,
    name: typeof given.name === 'string' ? given.name : defaultName(options),
    options,
  };
}

function main(): void {
  const { help, name, options } = parseOptions(process.argv.slice(2));
  if (help) {
    console.log(HELP);
    return;
  }
  const path = outputPath(name);
  const text = `${JSON.stringify(generateHistory(options), null, 2)}\n`;
  mkdirSync(OUTPUT_FOLDER, { recursive: true });
  writeFileSync(path, text);
  console.log(`Wrote ${path} (${options.snapshots} snapshots, ${options.functions} functions, invented numbers).`);
  console.log(`With "npm run dev" running, load http://localhost:5173/${path.replaceAll('\\', '/')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
