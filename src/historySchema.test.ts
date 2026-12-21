import { describe, it, expect } from 'vitest';
import schemaText from '../public/history.schema.json?raw';
import { parseHistory } from './api';
import snapshotTestnet from './testdata/snapshot_testnet.json';
import counterV1 from './testdata/counter_snapshot_v1.json';
import counterV2 from './testdata/counter_snapshot_v2.json';

const schema = JSON.parse(schemaText) as Record<string, unknown>;

// The subset of JSON Schema the published history schema uses.
function resolveRef(ref: string): Record<string, unknown> {
  let node: unknown = schema;
  for (const part of ref.replace(/^#\//, '').split('/')) {
    node = (node as Record<string, unknown>)[part];
  }
  return node as Record<string, unknown>;
}

function matchesType(type: string, value: unknown): boolean {
  switch (type) {
    case 'object': return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'array': return Array.isArray(value);
    case 'string': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'boolean': return typeof value === 'boolean';
    case 'null': return value === null;
    default: throw new Error(`Unsupported schema type: ${type}`);
  }
}

function validate(node: Record<string, unknown>, value: unknown): boolean {
  if (typeof node.$ref === 'string') return validate(resolveRef(node.$ref), value);
  if (node.enum !== undefined && !(node.enum as unknown[]).includes(value)) return false;
  if (node.type !== undefined) {
    const types = Array.isArray(node.type) ? node.type as string[] : [node.type as string];
    if (!types.some(type => matchesType(type, value))) return false;
  }
  if (typeof value === 'number' && typeof node.minimum === 'number' && value < node.minimum) return false;
  if (typeof value === 'string') {
    if (typeof node.minLength === 'number' && value.length < node.minLength) return false;
    if (typeof node.pattern === 'string' && !new RegExp(node.pattern).test(value)) return false;
  }
  if (Array.isArray(value) && node.items !== undefined) {
    const items = node.items as Record<string, unknown>;
    if (!value.every(item => validate(items, item))) return false;
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of (node.required as string[] | undefined) ?? []) {
      if (!(key in record)) return false;
    }
    const properties = node.properties as Record<string, Record<string, unknown>> | undefined;
    for (const [key, propertySchema] of Object.entries(properties ?? {})) {
      if (key in record && !validate(propertySchema, record[key])) return false;
    }
  }
  return true;
}

function parseAccepts(value: unknown): boolean {
  try {
    parseHistory(value);
    return true;
  } catch {
    return false;
  }
}

function without(record: Record<string, unknown>, key: string): Record<string, unknown> {
  const copy = { ...record };
  delete copy[key];
  return copy;
}

function fn(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'mint',
    fixture_id: 'test1',
    cpu_instructions: 1000,
    memory_bytes: null,
    read_bytes: 200,
    write_bytes: 100,
    pct_of_network_cap: 0.05,
    ...overrides,
  };
}

function snapshot(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '2.0',
    network: 'testnet',
    generated_at: '2026-08-06T12:00:00Z',
    commit_sha: 'abc1234',
    functions: [fn()],
    ...overrides,
  };
}

function history(snapshots: unknown[] = [snapshot()]): Record<string, unknown> {
  return { snapshots };
}

const valid = (name: string, value: unknown) => ({ name, value, accepted: true });
const invalid = (name: string, value: unknown) => ({ name, value, accepted: false });

const examples = [
  valid('a 2.0 history with a null memory value', history()),
  valid('a 1.0 history', history([snapshot({ schema_version: '1.0', functions: [fn({ memory_bytes: 500 })] })])),
  valid('entry counts as numbers, null or absent', history([snapshot({ functions: [fn({ read_entries: 3, write_entries: 2 }), fn({ name: 'burn', read_entries: null })] })])),
  valid('an empty snapshots list', history([])),
  valid('a name with spaces around letters', history([snapshot({ functions: [fn({ name: ' mint ' })] })])),
  valid('unknown fields at every level', { ...history(), extra: true, snapshots: [{ ...snapshot(), extra: true, functions: [{ ...fn(), extra: true }] }] }),
  valid('a dashboard_note next to snapshots', { ...history(), dashboard_note: { not_measured: 'sample', part: true } }),
  valid('a function without fixture_id', history([snapshot({ functions: [without(fn(), 'fixture_id')] })])),
  valid('a snapshot without network, which parseHistory does not check', history([without(snapshot(), 'network')])),
  valid('real core testdata wrapped as a history', { snapshots: [snapshotTestnet, counterV1, counterV2] }),
  invalid('null', null),
  invalid('a string', 'history'),
  invalid('a number', 42),
  invalid('an empty object', {}),
  invalid('snapshots that is not an array', { snapshots: {} }),
  invalid('a snapshot that is not an object', history(['snapshot'])),
  invalid('a snapshot without schema_version', history([without(snapshot(), 'schema_version')])),
  invalid('an empty schema_version', history([snapshot({ schema_version: '' })])),
  invalid('an unsupported schema_version', history([snapshot({ schema_version: '3.0' })])),
  invalid('a numeric schema_version', history([snapshot({ schema_version: 2 })])),
  invalid('a snapshot without commit_sha', history([without(snapshot(), 'commit_sha')])),
  invalid('a numeric commit_sha', history([snapshot({ commit_sha: 123 })])),
  invalid('a snapshot without generated_at', history([without(snapshot(), 'generated_at')])),
  invalid('a numeric generated_at', history([snapshot({ generated_at: 123 })])),
  invalid('a snapshot without functions', history([without(snapshot(), 'functions')])),
  invalid('functions that is not an array', history([snapshot({ functions: {} })])),
  invalid('a function that is not an object', history([snapshot({ functions: [null] })])),
  invalid('a function without a name', history([snapshot({ functions: [without(fn(), 'name')] })])),
  invalid('an empty function name', history([snapshot({ functions: [fn({ name: '' })] })])),
  invalid('a blank function name', history([snapshot({ functions: [fn({ name: '   ' })] })])),
  invalid('a numeric function name', history([snapshot({ functions: [fn({ name: 7 })] })])),
  invalid('a numeric fixture_id', history([snapshot({ functions: [fn({ fixture_id: 7 })] })])),
  invalid('a function without cpu_instructions', history([snapshot({ functions: [without(fn(), 'cpu_instructions')] })])),
  invalid('a function without memory_bytes', history([snapshot({ functions: [without(fn(), 'memory_bytes')] })])),
  invalid('a function without read_bytes', history([snapshot({ functions: [without(fn(), 'read_bytes')] })])),
  invalid('a function without write_bytes', history([snapshot({ functions: [without(fn(), 'write_bytes')] })])),
  invalid('a function without pct_of_network_cap', history([snapshot({ functions: [without(fn(), 'pct_of_network_cap')] })])),
  invalid('a negative cpu_instructions', history([snapshot({ functions: [fn({ cpu_instructions: -1 })] })])),
  invalid('a string read_bytes', history([snapshot({ functions: [fn({ read_bytes: '200' })] })])),
  invalid('a null pct_of_network_cap', history([snapshot({ functions: [fn({ pct_of_network_cap: null })] })])),
  invalid('a non-finite write_bytes', history([snapshot({ functions: [fn({ write_bytes: Number.POSITIVE_INFINITY })] })])),
  invalid('a string memory_bytes', history([snapshot({ functions: [fn({ memory_bytes: '500' })] })])),
  invalid('a negative memory_bytes', history([snapshot({ functions: [fn({ memory_bytes: -1 })] })])),
  invalid('a non-finite memory_bytes', history([snapshot({ functions: [fn({ memory_bytes: Number.NaN })] })])),
  invalid('a string read_entries', history([snapshot({ functions: [fn({ read_entries: '3' })] })])),
  invalid('negative write_entries', history([snapshot({ functions: [fn({ write_entries: -2 })] })])),
];

describe('history.schema.json', () => {
  it.each(examples)('agrees with parseHistory on: $name', ({ value, accepted }) => {
    expect(parseAccepts(value), 'parseHistory').toBe(accepted);
    expect(validate(schema, value), 'history.schema.json').toBe(accepted);
  });

  it('does not change core schema versions', () => {
    const defs = schema.$defs as Record<string, Record<string, unknown>>;
    const properties = defs.snapshot.properties as Record<string, Record<string, unknown>>;
    expect(properties.schema_version.enum).toEqual(['1.0', '2.0']);
  });
});
