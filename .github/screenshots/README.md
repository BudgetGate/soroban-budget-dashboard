# Screenshots

Made by `npm run screenshots` (`scripts/screenshots.mjs`) from a production build in headless Chromium. Do not edit them by hand; run the script again after a design change.

They show a real public history: the one the Budget Gate Action writes for [BudgetGate/budgetgate-action-test](https://github.com/BudgetGate/budgetgate-action-test/tree/budgetgate-history), pinned to commit `db46827` (21 snapshots, 2026-10-29 to 2026-12-16). None is sample data. To use a newer history, change `PINNED_SOURCE` in the script.

Panels and charts are taken at a phone's width (480 CSS px, at 1.5× pixel density) so their text stays readable when a phone shrinks them; the two tables at a desktop width (1280 px), since the page scrolls them sideways on a phone. For the docs site: `npm run screenshots -- --out <docs repo>/docs/public/screenshots`.

The text alternative for each picture, to use wherever it is shown:

| File | Text alternative |
|------|------------------|
| `overview.png` | Status cards for a real history: latest commit 7de6fca, regression state Clear, 6 functions tracked; below them, Trend alerts says no function is trending toward a cap or creeping up, followed by the rules. |
| `trend-alerts.png` | The Trend alerts panel: no function is trending toward a cap or creeping up, followed by the cap-projection and creep rules. |
| `top-movers.png` | The Top movers panel for CPU instructions over the last commit: no rises and no falls in this period. |
| `function-changes.png` | The Function changes panel: commit fa5a9b5 added greet and total, 79c99ec added deposit_alice, 33f3bdd added deposit and relay. |
| `history-range.png` | The history range selector showing all 21 snapshots: a small total-CPU chart with drag handles at both ends and a Show whole history button. |
| `charts.png` | Step charts of the total over 21 commits: CPU instructions rising from about 0.3 million to about 3 million as functions were added, and ledger bytes, read (solid line, 0 rising to 144) and write (dashed line, 80 rising to about 530), each chart with its unit on the vertical axis. |
| `percent-change.png` | The CPU instructions chart in percent-change mode: change since the first snapshot, cedf1c2, rising in steps to about +950%, with a dashed 0% no change line. |
| `by-function.png` | Stacked bars of CPU instructions by function for each commit, each function with its own color and fill pattern: deposit_alice, relay, bump, deposit, total and greet. |
| `function-chart.png` | The CPU instructions chart for deposit_alice alone: a flat line at about 1.26 million instructions from the commit that added it, with no line before it. |
| `compare.png` | CPU instructions of bump (dashed line, about 0.29 million, all 21 commits) and deposit_alice (solid line, about 1.26 million, from the commit that added it) compared on one chart. |
| `functions-table.png` | The Functions table: the latest measurement of each of the 6 functions at commit 7de6fca, with CPU instructions, read and write bytes, footprint entries, the change since the previous measurement, and the share of the network cap. |
| `function-history.png` | The history table for deposit_alice, newest first: the same values at every commit from 79c99ec on, with ±0% changes, and "not in this snapshot" for the older commits. |
