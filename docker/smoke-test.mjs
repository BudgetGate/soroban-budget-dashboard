// Checks a running dashboard container: the page and its script load, a mounted history is
// served as JSON, and every response carries the headers vercel.json sets.
// Usage: node docker/smoke-test.mjs [base URL] [history file name under /histories/]
import { readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:8080';
const historyFile = process.argv[3];
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const failures = [];

// embed.html has its own header rule (it may be framed); every other path gets the main rule.
function wantFor(path) {
  const embed = path === '/embed.html';
  const rule = vercel.headers.find(entry => (embed ? entry.source === '/embed.html' : entry.source !== '/embed.html'));
  return rule ? rule.headers : [];
}

async function check(path, { type, contains } = {}) {
  const response = await fetch(new URL(path, base));
  const body = await response.text();
  if (!response.ok) failures.push(`${path}: HTTP ${response.status}`);
  if (type && !type.test(response.headers.get('content-type') ?? '')) {
    failures.push(`${path}: content-type ${response.headers.get('content-type')}, expected ${type}`);
  }
  if (contains && !body.includes(contains)) failures.push(`${path}: body does not contain ${JSON.stringify(contains)}`);
  for (const { key, value } of wantFor(path)) {
    if (response.headers.get(key) !== value) failures.push(`${path}: ${key} is ${JSON.stringify(response.headers.get(key))}`);
  }
  for (const { key } of vercel.headers.flatMap(rule => rule.headers)) {
    if (!wantFor(path).some(header => header.key === key) && response.headers.get(key) !== null) {
      failures.push(`${path}: unexpected ${key} header`);
    }
  }
  console.log(`${response.status} ${path} (${body.length} bytes)`);
  return body;
}

const page = await check('/', { type: /^text\/html/, contains: '<title>Budget Gate dashboard</title>' });
const script = /<script[^>]+src="([^"]+\.js)"/.exec(page)?.[1];
if (script) await check(script, { type: /^(text|application)\/javascript/ });
else failures.push('/: no script tag');
const embedPage = await check('/embed.html', { type: /^text\/html/, contains: '<title>Budget Gate chart</title>' });
const embedScript = /<script[^>]+src="([^"]+\.js)"/.exec(embedPage)?.[1];
if (embedScript) await check(embedScript, { type: /^(text|application)\/javascript/ });
else failures.push('/embed.html: no script tag');
if (historyFile) {
  const body = await check(`/histories/${historyFile}`, { type: /^application\/json/ });
  try { JSON.parse(body); } catch { failures.push(`/histories/${historyFile}: not JSON`); }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  process.exit(1);
}
console.log('All responses carry the vercel.json headers.');
