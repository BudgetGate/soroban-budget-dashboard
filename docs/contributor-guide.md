# Add a chart or metric: a contributor guide

This guide follows one value from the snapshot file to a tested chart in the browser. It also
explains the rules that are easy to miss, and why they exist. For the overall design read
[ARCHITECTURE.md](../ARCHITECTURE.md); for the change rules read
[CONTRIBUTING.md](../CONTRIBUTING.md).

## The example

We follow `cpu_instructions`, the value behind the CPU instructions chart. The same path applies
to any snapshot field or metric.

### 1. Snapshot field

A snapshot is written by
[soroban-budget-core](https://github.com/BudgetGate/soroban-budget-core) and described in its
`SCHEMA.md`. The dashboard does not define fields. `src/api.ts` types what it reads:

```ts
export interface SnapshotFunction {
  name: string;
  fixture_id: string;
  cpu_instructions: number;
  memory_bytes: number | null;
  read_bytes: number;
  write_bytes: number;
  read_entries?: number | null;
  write_entries?: number | null;
  pct_of_network_cap: number;
}
```

`memory_bytes` is `null` when the RPC did not report it, and old core wrote `0` when the RPC sent
nothing. `read_entries` and `write_entries` can be `null` or absent in older snapshots. An
unknown `schema_version` is rejected by `src/api.ts`, never guessed at.

### 2. Turn snapshots into series (`src/metrics.ts`)

`src/metrics.ts` turns snapshots into chart rows and per-function tables. `metricValue` reads one
metric for one function, or sums it over all functions:

```ts
export function metricValue(snapshot: Snapshot, selectedFunction: string, key: MetricKey, exclude?: ReadonlySet<string>): number | null
```

- For one function it uses `uniqueFunction`: if a name appears twice in one snapshot, the result is
  `null` (unknown), not the first value.
- For `'all'` it sums every function, but only when every value is known. If one function's value
  is `null`, the sum is `null`; it is never a partial sum.
- `toChartPoints(snapshots, selectedFunction, exclude)` builds one row per snapshot with all five
  metrics. `functionHistory(snapshots, name, base)` builds one row per snapshot for one function,
  including its change since its previous measurement.

To add a new metric, add its key to `MetricKey` and its label to `METRIC_LABELS`, a helper that
returns `number | null` using the same `uniqueFunction` and complete-sum rules, then add tests in
`src/metrics.test.ts`.

### 3. Make the chart (`src/components/MetricChart.tsx`, `src/pages/Dashboard.tsx`)

`MetricChart` is a generic line chart. It is memoised (`memo(MetricChart)`) and its props must stay
stable between renders: handlers are wrapped in `useCallback`, and series arrays are defined once
at module level in `Dashboard.tsx`:

```ts
const CPU_SERIES: MetricSeries[] = [{ key: 'cpu_instructions', name: 'CPU instructions', color: '#00ff9d' }];
```

In `HistoryView` (`Dashboard.tsx`), data is built with `useMemo`, then passed to the chart:

```tsx
<MetricChart
  title="CPU instructions"
  unit="instructions"
  data={shownData}
  series={CPU_SERIES}
  chartId="cpu_instructions"
  mode={axisModes.cpu_instructions}
  onModeChange={changeAxisMode}
  regressionLimitPct={thresholds.regressionLimitPct}
  ...
/>
```

To add a chart:

1. Add a series definition at module level with a `key`, `name`, `color` and, when a chart has
   more than one line, a `dash` pattern.
2. Add the chart id to `TOTAL_CHART_IDS` or `COMPARE_CHART_IDS` so the axis choices and range
   controls include it.
3. Build its rows with `useMemo` from the snapshots (feed it the visible range, as the other
   charts do).
4. Render `<MetricChart>` inside an `<ErrorBoundary>`, with a title, unit, and an accessible text
   summary (MetricChart writes one from the data).
5. Add it to the comparison, stacked, and total views if it should appear there.

### 4. Test it (`src/*.test.ts`, `src/App.test.tsx`)

Tests use typed snapshot data, not real network calls:

```ts
function snap(commit: string, fns: SnapshotFunction[]): Snapshot {
  return { schema_version: '2.0', network: 'testnet', generated_at: '2026-10-01T12:00:00Z', commit_sha: commit, functions: fns };
}
```

Test what the page shows, not how it is computed internally. Cover:

- a normal value;
- a missing function, a `null` value and a repeated name (all must stay unknown, never `0`);
- a partial sum (must be unknown, not a partial total);
- a rise from `0`, including the custom threshold paths (`detectRegressions(snaps, limitPct)`).

Then check the page in a real browser with `npm run dev`: unknown values must show a gap or
"not reported", never `0`, and no token may reach the browser. Run:

```bash
npm run lint
npx vitest run src/metrics.test.ts src/App.test.tsx
npm run build
```

## The rules and why they exist

### Unknown values are never `0`

A missing function, a repeated name, a `null` field or an old-core memory `0` means "not measured",
not "zero cost". Invented zeros look like real measurements and can hide a regression. That is why
`metricValue` returns `null`, why sums are taken only over a complete set, and why charts draw a gap
(`null`) instead of joining across it. Memory is treated separately (`usableMemory`): only a
positive number is a measurement, and memory is left out of regression alerts because core does not
compare it.

### Rendering

- Every state has a screen: loading, empty, error and rate-limited. A blank chart is not an error
  screen.
- Charts are memoised so pointer movement does not redraw every chart (decision D15 in the code
  history). Keep props stable: `useCallback` for handlers, module-level constants for series, and
  `useMemo` for derived rows.
- Every axis shows its unit. A marker for a rise above the limit is a diamond as well as a colour,
  so it is visible without colour. A text summary in an `<ul class="sr-only">` describes the data
  for screen readers.
- The relative view starts each series at its first known non-zero value; a series that is `null`
  or `0` there stays a gap. `functionHistory` measures a change against the function's previous
  measurement across gaps.

### Colours

The palette is `#00ff9d` (green), `#ff0080` (pink), `#00b3ff` (blue), `#ffd400` (yellow) and
`#b266ff` (purple). Never use colour alone to carry meaning:

- compared lines have different dash patterns (`COMPARE_DASHES`);
- heat map cells have a glyph (`▲ ▼ ? ○ ·`) and a ring for large changes;
- rises and falls also have a sign (`+`/`-`) and words in the legend and screen-reader text.

Contrast is checked in a real browser with a contrast tool; axe cannot decide it in jsdom because
the scan-line overlay and translucent panels sit behind the text (see
`src/accessibilityKnown.ts`).

### Security policy

- **No backend and no tokens in the browser.** The site is static and only reads public files. A
  `VITE_*` variable ships to every visitor, so never put a token or secret there.
- **Recent sources and mutes stay local.** `localStorage` entries are filtered with
  `isSafeToStore`: addresses with a user name, password or token-like query are never stored.
- **Strict headers.** `vercel.json` and `docker/security-headers.conf` set the same Content
  Security Policy, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer` and
  `Permissions-Policy`. `src/containerHeaders.test.ts` fails if they drift apart.
  `script-src 'self'` blocks injected scripts; `connect-src 'self' https:` allows only the chosen
  public data sources.
- **Snapshot format belongs to core.** Read core's `SCHEMA.md` before parsing a new field; reject an
  unknown `schema_version` rather than guessing.

## Make a test history with special cases

`npm run generate-history` writes invented histories with controlled problems. Files go to
`generated/` (git-ignored) and are labelled as generated data in the page. They are never examples
of real costs.

```bash
npm run generate-history -- --help
npm run generate-history -- --snapshots 200 --functions 8 --name long
npm run generate-history -- --gaps 5 --repeated 2 --removed 1 --old-versions 5 --name untidy
npm run generate-history -- --jumps 3 --growth 1 --networks 2 --seed 7
```

Run `npm run dev`, then enter `http://localhost:5173/generated/<name>.json` in **Data source URL**
(the port is the one Vite prints). The options give:

- `--snapshots` and `--functions`: a long history to check "show first 20" limits and table flow;
- `--gaps`, `--repeated`, `--removed`, `--old-versions`: unknown values, repeated names, removed
  functions and snapshots without newer fields;
- `--jumps`, `--growth`, `--networks`, `--seed`: cost jumps, chain growth, multiple networks and a
  repeatable file.

The same options and seed always produce the same file. Use it to check a new chart or list by eye
before you ask for review, and add a typed test for the specific edge case you fixed.

## Where user docs live

Guides for users live in [BudgetGate/docs](https://github.com/BudgetGate/docs), not in this
repository. If your change alters what users see or how data loads, open a matching PR there and
link it. This guide is for people changing the code; add new rules here when a review teaches one.
