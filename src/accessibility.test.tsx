// Runs axe-core on each main screen of the page. A new problem fails the test; a problem listed in
// src/accessibilityKnown.ts is allowed until its issue is fixed, and a listed problem that no longer
// occurs fails too, so the list can only get shorter. See "Accessibility checks" in CONTRIBUTING.md
// for what this cannot find.
import { cloneElement, isValidElement } from 'react';
import type { ComponentProps } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axe from 'axe-core';
import App from './App';
import * as api from './api';
import type { Snapshot, SnapshotFunction } from './api';
import { KNOWN_PROBLEMS, UNDECIDED_RULES } from './accessibilityKnown';
import type { Screen } from './accessibilityKnown';

vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api');
  return { ...actual, fetchSnapshotHistory: vi.fn(), githubFetchInfo: vi.fn(() => null) };
});

// jsdom has no layout, so ResponsiveContainer would measure 0x0 and draw nothing. Giving each chart
// a fixed size draws its SVG, so the charts are checked too.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  const SizedContainer = (props: ComponentProps<typeof actual.ResponsiveContainer>) =>
    isValidElement<{ width?: number; height?: number }>(props.children)
      ? cloneElement(props.children, { width: 800, height: 300 })
      : <actual.ResponsiveContainer {...props} />;
  return { ...actual, ResponsiveContainer: SizedContainer };
});

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const fetchHistory = vi.mocked(api.fetchSnapshotHistory);

function fn(name: string, cpu: number): SnapshotFunction {
  return {
    name,
    fixture_id: `${name}_fixture`,
    cpu_instructions: cpu,
    memory_bytes: null,
    read_bytes: 200,
    write_bytes: 80,
    read_entries: 3,
    write_entries: 1,
    pct_of_network_cap: 0.05,
  };
}

function snapshot(commit: string, functions: SnapshotFunction[]): Snapshot {
  return { schema_version: '2.0', network: 'testnet', generated_at: '2026-12-01T12:00:00Z', commit_sha: commit, functions };
}

const HISTORY = {
  snapshots: [
    snapshot('aaaaaaa', [fn('mint', 1000), fn('transfer', 800)]),
    snapshot('bbbbbbb', [fn('mint', 1050), fn('transfer', 800)]),
    snapshot('ccccccc', [fn('mint', 1200), fn('transfer', 810)]),
  ],
};

function applySource(url: string) {
  fireEvent.change(screen.getByPlaceholderText('Data source URL'), { target: { value: url } });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh Data' }));
}

// Each screen: how to reach it, and text that shows it has finished rendering.
const SCREENS: Record<Screen, { reach: () => Promise<void> }> = {
  sample: {
    async reach() {
      fetchHistory.mockResolvedValue(HISTORY);
      render(<App />);
      await screen.findByRole('note', { name: 'Sample data' });
    },
  },
  loaded: {
    async reach() {
      fetchHistory.mockResolvedValue(HISTORY);
      render(<App />);
      await screen.findByRole('note', { name: 'Sample data' });
      applySource('https://example.com/history.json');
      await screen.findByText('Regression status');
      expect(screen.queryByRole('note', { name: 'Sample data' })).not.toBeInTheDocument();
    },
  },
  'function history': {
    async reach() {
      fetchHistory.mockResolvedValue(HISTORY);
      render(<App />);
      fireEvent.click((await screen.findAllByRole('button', { name: 'Show history of mint' }))[0]);
      await screen.findByRole('region', { name: 'History of mint' });
    },
  },
  error: {
    async reach() {
      fetchHistory.mockRejectedValue(new Error('Failed to fetch history: HTTP 404'));
      render(<App />);
      await screen.findByText('The data could not be loaded');
    },
  },
  'rate limit': {
    async reach() {
      fetchHistory.mockRejectedValue(new api.RateLimitError('The data source is rate-limiting requests (HTTP 403).', new Date(Date.UTC(2026, 11, 1, 13))));
      render(<App />);
      await screen.findByText('Too many requests');
    },
  },
  empty: {
    async reach() {
      fetchHistory.mockResolvedValue({ snapshots: [] });
      render(<App />);
      await screen.findByText('No snapshots');
    },
  },
};

// axe's violations for the page as it is now rendered, one per rule. Rules it could not decide are
// collected in incompleteRules.
async function violations(): Promise<axe.Result[]> {
  const results = await axe.run(document.body);
  for (const result of results.incomplete) incompleteRules.add(result.id);
  return results.violations;
}

// Rules axe could not decide on any screen, collected across the run.
const incompleteRules = new Set<string>();

function describeViolation(v: axe.Result): string {
  const targets = v.nodes.slice(0, 3).map(n => n.target.join(' ')).join('; ');
  return `${v.id} (${v.impact ?? 'no impact'}): ${v.help}. ${v.nodes.length} element(s), e.g. ${targets}`;
}

describe('accessibility (axe-core)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });
  afterEach(() => cleanup());

  for (const [name, { reach }] of Object.entries(SCREENS) as [Screen, (typeof SCREENS)[Screen]][]) {
    it(`finds no new problems on the ${name} screen`, async () => {
      await reach();
      const found = await violations();
      const known = KNOWN_PROBLEMS.filter(p => p.screens.includes(name));
      const unexpected = found.filter(v => !known.some(p => p.rule === v.id));
      const fixed = known.filter(p => !found.some(v => v.id === p.rule));

      expect(unexpected.map(describeViolation), 'new accessibility problems; fix them, or list them with an issue in src/accessibilityKnown.ts').toEqual([]);
      expect(fixed.map(p => `${p.rule} (${p.issue})`), 'listed problems that no longer occur on this screen; remove them from src/accessibilityKnown.ts').toEqual([]);
    }, 20_000);
  }

  it('links every known problem to an issue', () => {
    for (const problem of KNOWN_PROBLEMS) {
      expect(problem.issue).toMatch(/^https:\/\/github\.com\/BudgetGate\/soroban-budget-dashboard\/issues\/\d+$/);
      expect(problem.screens.length).toBeGreaterThan(0);
    }
  });

  it('names real axe rules among the undecided ones, and says how each is covered', () => {
    for (const { rule, coveredBy } of UNDECIDED_RULES) {
      expect(axe.getRules().some(r => r.ruleId === rule), `${rule} is an axe rule`).toBe(true);
      expect(coveredBy.length).toBeGreaterThan(0);
    }
  });
});

describe('rules axe cannot decide here', () => {
  it('lists every rule axe left undecided in BROWSER_ONLY_RULES', async () => {
    for (const { reach } of Object.values(SCREENS)) {
      await reach();
      await violations();
      cleanup();
    }
    const listed = new Set(UNDECIDED_RULES.map(r => r.rule));
    expect([...incompleteRules].filter(rule => !listed.has(rule))).toEqual([]);
  }, 60_000);
});
