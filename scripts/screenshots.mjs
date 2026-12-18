// Makes the screenshots in .github/screenshots/ again, in one step: npm run screenshots
//
// Builds the site, serves dist/ with `vite preview`, opens it in headless Chromium and loads a
// real public history: the one the Budget Gate Action writes for BudgetGate/budgetgate-action-test,
// pinned to a commit so the pictures only change when the app does or the pin is moved on purpose.
// Nothing here is sample data.
//
// Needs Chromium for Playwright once: npx playwright-core install chromium
// Options: --out <dir> (default .github/screenshots), --source <url> (another public history),
//          --no-build (use the dist/ that is there).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

// BudgetGate/budgetgate-action-test, branch budgetgate-history, commit db46827 (2026-12-16).
const PINNED_SOURCE =
  'https://raw.githubusercontent.com/BudgetGate/budgetgate-action-test/db46827613cc1938521984babc6ccc4e1131fd2f/history.json';
// The function whose history the pictures show.
const FUNCTION = 'deposit_alice';
const PORT = 4179;

const { values: args } = parseArgs({
  options: {
    out: { type: 'string', default: '.github/screenshots' },
    source: { type: 'string', default: PINNED_SOURCE },
    'no-build': { type: 'boolean', default: false },
  },
});

if (!args['no-build']) {
  const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

// Vite itself, not through npx, so that stopping it at the end stops the server.
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
});
const base = `http://localhost:${PORT}/`;

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error(`vite preview did not start on ${base}`);
}

// Charts and panels at a phone's width: the page's one-column layout, so the text stays readable
// when a phone shrinks the picture to its screen. Tables are wider than a phone (the page scrolls
// them sideways), so they are taken at a desktop width. Fixed time zone and locale: the same text.
const PHONE = { viewport: { width: 480, height: 900 }, deviceScaleFactor: 1.5 };
const DESKTOP = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 };

mkdirSync(args.out, { recursive: true });
const made = [];
const problems = [];
let browser;
let stopping = false;
server.on('exit', code => {
  if (!stopping) problems.push(`vite preview exited with ${code}; is port ${PORT} in use?`);
});

// A page with the history loaded.
async function openDashboard(layout) {
  const context = await browser.newContext({ ...layout, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', error => problems.push(String(error)));
  page.on('console', message => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await page.goto(base);
  await page.getByPlaceholder('DATASOURCE_URL').fill(args.source);
  await page.getByRole('button', { name: 'Refresh Data', exact: true }).click();
  await page.getByRole('region', { name: 'Trend alerts', exact: true }).waitFor();
  if ((await page.getByRole('note', { name: 'Sample data' }).count()) > 0) throw new Error('The page still shows sample data.');
  return page;
}

// A picture of a part of the page, cut to the given elements' combined box. maxHeight (CSS
// pixels) cuts a long table after its newest rows.
async function shot(page, name, locators, maxHeight = Infinity) {
  // Recharts lays its charts out after a frame.
  await page.waitForTimeout(400);
  const boxes = [];
  for (const locator of locators) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${name}: element not visible`);
    boxes.push({ ...box, y: box.y + (await page.evaluate(() => window.scrollY)) });
  }
  const top = Math.min(...boxes.map(b => b.y));
  const bottom = Math.min(top + maxHeight, Math.max(...boxes.map(b => b.y + b.height)));
  const path = join(args.out, `${name}.png`);
  await page.screenshot({
    path,
    fullPage: true,
    animations: 'disabled',
    clip: { x: 0, y: top, width: page.viewportSize().width, height: bottom - top },
  });
  made.push(path);
}

try {
  await waitForServer();
  browser = await chromium.launch();

  const phone = await openDashboard(PHONE);
  const section = name => phone.getByRole('region', { name, exact: true });
  // The three status cards' grid: the innermost element that holds the first and the last card.
  const cards = phone.locator('div.grid').filter({ hasText: 'SYS.LATEST_COMMIT' }).filter({ hasText: 'SYS.TRACKED_FNS' }).last();
  await shot(phone, 'overview', [cards, section('Trend alerts')]);
  await shot(phone, 'trend-alerts', [section('Trend alerts')]);
  await shot(phone, 'top-movers', [section('Top movers')]);
  await shot(phone, 'function-changes', [section('Function changes')]);
  await shot(phone, 'history-range', [section('History range')]);
  await shot(phone, 'charts', [section('CPU instructions'), section('Ledger bytes')]);

  await phone.getByRole('button', { name: '% change', exact: true }).click();
  await shot(phone, 'percent-change', [phone.getByRole('group', { name: 'Chart values' }), section('CPU instructions')]);
  await phone.getByRole('button', { name: 'Absolute', exact: true }).click();

  await phone.getByRole('button', { name: 'By function', exact: true }).click();
  await shot(phone, 'by-function', [section('CPU instructions by function')]);
  await phone.getByRole('button', { name: 'Total', exact: true }).click();

  await section('Functions').getByRole('button', { name: `Show history of ${FUNCTION}`, exact: true }).click();
  await shot(phone, 'function-chart', [section('CPU instructions')]);
  await phone.getByRole('checkbox', { name: 'bump', exact: true }).check();
  await shot(phone, 'compare', [section('CPU instructions')]);

  const desktop = await openDashboard(DESKTOP);
  const desktopSection = name => desktop.getByRole('region', { name, exact: true });
  await shot(desktop, 'functions-table', [desktopSection('Functions')]);
  await desktopSection('Functions').getByRole('button', { name: `Show history of ${FUNCTION}`, exact: true }).click();
  await shot(desktop, 'function-history', [desktopSection(`History of ${FUNCTION}`)], 620);

  if (problems.length > 0) throw new Error(`The page reported errors:\n${problems.join('\n')}`);
} finally {
  await browser?.close();
  stopping = true;
  server.kill();
}

for (const path of made) console.log(`${path} (${Math.round(statSync(path).size / 1024)} KB)`);
