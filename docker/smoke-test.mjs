// Checks a running dashboard container: the page and its script load, a mounted history is
// served as JSON, and every response carries the headers vercel.json sets.
// Usage: node docker/smoke-test.mjs [base URL] [history file name under /histories/]
import { readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:8080';
const historyFile = process.argv[3];
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const want = vercel.headers.flatMap(rule => rule.headers);
const failures = [];

async function check(path, { type, contains } = {}) {
  const response = await fetch(new URL(path, base));
  const body = await response.text();
  if (!response.ok) failures.push(`${path}: HTTP ${response.status}`);
  if (type && !type.test(response.headers.get('content-type') ?? '')) {
    failures.push(`${path}: content-type ${response.headers.get('content-type')}, expected ${type}`);
  }
  if (contains && !body.includes(contains)) failures.push(`${path}: body does not contain ${JSON.stringify(contains)}`);
  for (const { key, value } of want) {
    if (response.headers.get(key) !== value) failures.push(`${path}: ${key} is ${JSON.stringify(response.headers.get(key))}`);
  }
  console.log(`${response.status} ${path} (${body.length} bytes)`);
  return body;
}

const page = await check('/', { type: /^text\/html/, contains: '<title>Budget Gate dashboard</title>' });
const script = /<script[^>]+src="([^"]+\.js)"/.exec(page)?.[1];
if (script) await check(script, { type: /^(text|application)\/javascript/ });
else failures.push('/: no script tag');
if (historyFile) {
  const body = await check(`/histories/${historyFile}`, { type: /^application\/json/ });
  try { JSON.parse(body); } catch { failures.push(`/histories/${historyFile}: not JSON`); }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  process.exit(1);
}
console.log('All responses carry the vercel.json headers.');
