<p align="center"><img src=".github/avatar.png" width="120" alt="Budget Gate logo: a resource-cost gauge behind a gate bar"></p>

# soroban-budget-dashboard

<p align="center">
  <a href="https://github.com/BudgetGate/soroban-budget-dashboard/actions/workflows/ci.yml"><img src="https://github.com/BudgetGate/soroban-budget-dashboard/actions/workflows/ci.yml/badge.svg" alt="Dashboard CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/BudgetGate/soroban-budget-dashboard" alt="License: MIT"></a>
</p>

<p align="center"><a href="https://budgetgate.github.io/docs/">Docs</a> · <a href="https://budgetgate.github.io/docs/#see-it-run">Demo (75 s)</a> · <a href="https://budgetgate-dashboard.vercel.app/">Dashboard</a> · <a href="https://github.com/BudgetGate/soroban-budget-core/discussions">Discussions</a></p>

<p align="center">
  <img src=".github/screenshots/overview.png" width="480" alt="Status cards for a real history: latest commit 7de6fca, regression state Clear, 6 functions tracked; below them, Trend alerts says no function is trending toward a cap or creeping up, followed by the rules.">
</p>

**See at which commit each function of your Soroban contract got more expensive: a web page that charts the history of [Budget Gate](https://github.com/BudgetGate/soroban-budget-core) snapshots, entirely in your browser, with no backend.**

> Budget Gate is early-stage: it is not audited and not production-ready.

## See your own project in three steps

1. In the [Budget Gate GitHub Action](https://github.com/BudgetGate/soroban-budget-action) (`v0.2.0` or later), set `history-branch: budgetgate-history` and give the job `contents: write`.
2. Push to your default branch. Each push appends that commit's snapshot to `history.json` on the `budgetgate-history` branch.
3. Open [budgetgate-dashboard.vercel.app](https://budgetgate-dashboard.vercel.app/) and enter `https://raw.githubusercontent.com/<owner>/<repo>/budgetgate-history/history.json` in the **Data source URL** box.

Until you enter a URL, the page shows built-in examples under a **Sample data** note. They are not measurements.

<p align="center">
  <img src=".github/screenshots/function-history.png" alt="The history table for deposit_alice, newest first: the same values at every commit from 79c99ec on, with ±0% changes, and &quot;not in this snapshot&quot; for the older commits.">
</p>
<p align="center"><sub>Pictures of a real public history: <a href="https://github.com/BudgetGate/budgetgate-action-test">budgetgate-action-test</a>'s, at commit db46827. More in <a href=".github/screenshots/README.md"><code>.github/screenshots/</code></a>; made with <code>npm run screenshots</code>.</sub></p>

## What it shows

Each feature in a paragraph; the exact rules are in the [dashboard docs](https://budgetgate.github.io/docs/dashboard/) and the [documentation page](https://budgetgate.github.io/docs/dashboard/documentation).

**Data sources.** A `https://` URL that returns JSON, or `github://owner/repo/branch/path/to/history.json` for a file in a public repository, read through the GitHub API without a token. The file can be a history (an object with a `snapshots` array), a single snapshot, or a JSON array of snapshots, which is ordered by `generated_at`. Snapshots follow core's [`SCHEMA.md`](https://github.com/BudgetGate/soroban-budget-core/blob/main/SCHEMA.md) with `schema_version` `1.0` or `2.0`. To look at a snapshot written locally by core, serve it over `http://localhost` or [run the container](#self-hosting-with-a-container).

**Recent sources.** The last 5 sources that loaded are kept in this browser's `localStorage` and offered when the URL box has focus. Addresses with a user name, password or token-like query are never stored. Sources can be removed one by one or all at once.

**Status cards.** The latest commit, the number of tracked functions, and a regression state that checks all five metrics between the last two snapshots for a rise of more than 10%, or any rise from 0 (core's default rule), and says how many functions and which metrics rose. With one snapshot it says it needs two.

**Networks.** When a history holds snapshots from more than one network, a selector picks one (the newest snapshot's network at first), says how many snapshots it hides, and every card, alert, chart and table follows it. A snapshot with no recorded network is not a network of its own: it is shown when the history has one network and hidden when it has more.

**Trend alerts.** Slow growth that the single-commit card misses, for functions in the latest snapshot: a function projected to reach 80% of a network cap within 10 commits, and a metric that rose in each of the last 3 measurements by 10% or more in total. Each alert shows its numbers and opens the function's history. The panel and the charts link to the guide to [reading the charts](https://budgetgate.github.io/docs/dashboard/reading-charts).

**Download.** Above the charts, **Whole history** saves the loaded history as a `history.json` this page can load again, and **Only what is shown** saves the chosen functions and range. A part, and sample data, say so in the file's `dashboard_note`. The file name has the project and the day of the download.

**Top movers and function changes.** The largest rises and falls of a metric over the last commit, the last 10 or the whole history; and each commit that added or removed functions, with a possible rename when the two share a fixture.

**Charts.** CPU instructions, ledger bytes (read and write) and footprint entries (all and read-write), per commit, for all functions summed, one function, or up to 5 compared. Each axis carries its unit, and lines differ by dash pattern, not only by color. A strip above the charts selects a range of commits, a switch shows percent change instead of absolute values, and **By function** stacks each function's part of the total.

**Tables.** The latest measurement of every function, with its change and share of the network cap, optionally grouped by contract name; and, for one function, a row per snapshot so a jump can be traced to its commit.

**Unknown is never 0.** A missing or `null` value is drawn as a gap and written as "not reported" or "not in this snapshot"; a sum over all functions is never taken over a partial set. Memory is not charted, because core records it as `null`.

**Errors.** An unknown `schema_version` or a malformed file is an error naming the snapshot. A GitHub rate limit is shown as **Too many requests** with the time to try again, when GitHub gives one. A single snapshot gets a guide that explains its numbers and how to start a history.

## Limitations

- **Public repositories only.** The dashboard has no token, so it cannot read private repositories, and `github://` sources share GitHub's limit of 60 unauthenticated requests per hour per IP address.
- **Needs the Action's history.** Charts over time need the Action's `history-branch` input (since `v0.2.0`), which keeps the last 200 snapshots.
- **Caching.** A `github://` history is reused for as long as GitHub says it is fresh (60 s on the Contents API); the page says when it was fetched. An `https://` source is left to the browser's cache: raw.githubusercontent.com may show the same copy for up to 5 minutes. The refresh button reloads even when the URL is unchanged. The page stays visible meanwhile; if the refresh fails, the old data stays with the reason and the time it was loaded.
- **Fixed thresholds.** The 10% regression check, and the alerts' 80% and 10%, match core's defaults; the dashboard does not read your own flags.
- **Cap alerts** need 5 measurements with a cap figure (snapshots made before core read network caps have none), and cannot say which metric is closing in on its cap.

## Development

How the app loads, checks and charts the history, and why: [ARCHITECTURE.md](ARCHITECTURE.md). Tests use real snapshots copied from core's `testdata/` with their origin stated in [`src/testdata/README.md`](src/testdata/README.md).

Requires Node.js 24 (what CI uses).

```bash
git clone https://github.com/BudgetGate/soroban-budget-dashboard.git
cd soroban-budget-dashboard
npm ci
npm run dev       # Vite dev server, http://localhost:5173 by default
npm run lint      # oxlint
npm test          # Vitest
npm run test:coverage  # Vitest with a coverage summary (CI runs this)
npm run build     # type-check, then build into dist/
npm run screenshots  # rebuild and retake .github/screenshots/ (needs: npx playwright-core install chromium)
npm run generate-history  # invented test data into generated/ (see CONTRIBUTING.md)
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the rules for changes and pull requests.

## Deployment

Vercel builds every pull request as a preview and deploys `main` to the live URL. `npm run build` writes a static site to `dist/`. `vercel.json` sets the response headers: a Content Security Policy (scripts from the site only; styles and fonts from the site and Google Fonts; data from any `https:` URL, since you choose the data source), no framing, `nosniff` and no referrer.

## Self-hosting with a container

The `Dockerfile` builds the site and serves it with nginx as an unprivileged user (uid 101) on port 8080, with the same response headers as `vercel.json`. No image is published; build it yourself:

```bash
docker build -t budgetgate-dashboard .
docker run --rm -p 8080:8080 \
  -v "$PWD/histories:/usr/share/nginx/html/histories:ro" \
  budgetgate-dashboard
```

Open http://localhost:8080 and enter `/histories/history.json` (any file in the mounted folder) as the data source; `/histories/` lists the files. The mount is optional: `https://` and `github://` sources work as on the live site. History files are revalidated on every load, so a changed file shows on refresh. CI builds the image and checks the page, a mounted history and the headers (`docker/smoke-test.mjs`).

## Community

Questions and ideas: [GitHub Discussions](https://github.com/BudgetGate/soroban-budget-core/discussions). Contributions are welcome; see [`CONTRIBUTING.md`](CONTRIBUTING.md) and the [open issues](https://github.com/BudgetGate/soroban-budget-dashboard/issues).

## Security

See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
