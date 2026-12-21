// Reads the Lighthouse JSON reports from several runs, takes the middle (median) score of each
// category, compares it with the limits in .github/lighthouse-budget.json, and writes a Markdown
// summary. Exits 1 when a median score is below its limit.
//
//   node .github/scripts/lighthouse-summary.mjs [reports dir] [budget file]
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [reportsDir = 'lighthouse', budgetFile = '.github/lighthouse-budget.json'] = process.argv.slice(2);
const budget = JSON.parse(readFileSync(budgetFile, 'utf8'));
const { runs, limits } = budget;
const LABELS = {
  performance: 'Performance',
  accessibility: 'Accessibility',
  'best-practices': 'Best practices',
};

const reportFiles = existsSync(reportsDir)
  ? readdirSync(reportsDir).filter(name => name.endsWith('.json')).sort()
  : [];
if (reportFiles.length !== runs) {
  console.error(`Expected ${runs} Lighthouse reports in ${reportsDir}, found ${reportFiles.length}.`);
  process.exit(1);
}
const reports = reportFiles.map(name => JSON.parse(readFileSync(join(reportsDir, name), 'utf8')));

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const lines = [
  `## Lighthouse (middle of ${runs} runs)`,
  '',
  `| Category | Middle score | Limit | Result |`,
  '|---|--:|--:|---|',
];
let failed = false;
const medians = {};
for (const [category, limit] of Object.entries(limits)) {
  const scores = reports.map((report, index) => {
    const score = report.categories?.[category]?.score;
    if (typeof score !== 'number') {
      console.error(`Report ${reportFiles[index]} has no score for "${category}".`);
      process.exit(1);
    }
    return score;
  });
  const score = median(scores);
  medians[category] = score;
  const pass = score >= limit;
  if (!pass) failed = true;
  const percent = value => `${Math.round(value * 100)}`;
  lines.push(`| ${LABELS[category] ?? category} | ${percent(score)} (${scores.map(percent).join(', ')}) | ${percent(limit)} | ${pass ? 'ok' : 'below the limit'} |`);
}

// The report nearest to the median performance score describes the typical run, so its
// opportunities are the useful ones to mention in the pull request.
const reference = reports.reduce((best, report) =>
  Math.abs((report.categories?.performance?.score ?? 0) - medians.performance) <
  Math.abs((best.categories?.performance?.score ?? 0) - medians.performance) ? report : best,
);
const opportunities = Object.values(reference.audits ?? {})
  .filter(audit => audit.details?.type === 'opportunity' &&
    ((audit.details.overallSavingsMs ?? 0) > 0 || (audit.details.overallSavingsBytes ?? 0) > 0))
  .sort((a, b) =>
    (b.details.overallSavingsMs ?? 0) - (a.details.overallSavingsMs ?? 0) ||
    (b.details.overallSavingsBytes ?? 0) - (a.details.overallSavingsBytes ?? 0))
  .slice(0, 3);
if (opportunities.length > 0) {
  lines.push('', '### Largest opportunities in the typical run', '');
  for (const audit of opportunities) {
    const savings = [
      audit.details.overallSavingsMs > 0 ? `${Math.round(audit.details.overallSavingsMs)} ms` : null,
      audit.details.overallSavingsBytes > 0 ? `${Math.round(audit.details.overallSavingsBytes / 1024)} KiB` : null,
    ].filter(Boolean).join(', ');
    lines.push(`- ${audit.title} (${savings})`);
  }
}

const report = `${lines.join('\n')}\n`;
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
if (failed) console.error('\nLighthouse scores are below the limits in .github/lighthouse-budget.json.');
process.exitCode = failed ? 1 : 0;
