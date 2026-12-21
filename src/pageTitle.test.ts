import { describe, it, expect } from 'vitest';
import { pageIcon, pageTitle, sourceName } from './pageTitle';
import type { PageState } from './pageTitle';

describe('sourceName', () => {
  it.each([
    ['', 'Sample data'],
    ['github://BudgetGate/budgetgate-action-test/budgetgate-history/history.json', 'BudgetGate/budgetgate-action-test'],
    ['https://raw.githubusercontent.com/BudgetGate/budgetgate-action-test/budgetgate-history/history.json', 'BudgetGate/budgetgate-action-test'],
    ['https://example.com/reports/history.json', 'history.json (example.com)'],
    ['https://example.com/', 'example.com'],
    ['https://example.com/my%20history.json', 'my history.json (example.com)'],
  ])('%s is %s', (source, name) => {
    expect(sourceName(source)).toBe(name);
  });

  it.each([
    'https://example.com/history.json?token=ghp_abcdefghijklmnopqrstuvwxyz0123456789',
    'https://ghp_abcdefghijklmnopqrstuvwxyz0123456789@example.com/history.json',
    'https://example.com/history.json#access_token=glpat-abcdefghijklmnopqrst',
    'https://example.com/ghp_abcdefghijklmnopqrstuvwxyz0123456789/history.json?x=1',
    'https://example.com/github_pat_11ABCDEFGHIJ0123456789_abcdefghijklmnop',
    'github://owner/ghp_abcdefghijklmnopqrstuvwxyz0123456789/main/history.json',
  ])('keeps the token out of %s', source => {
    const name = sourceName(source);
    expect(name).not.toMatch(/ghp_|glpat-|github_pat_|token/);
    expect(pageTitle('clear', source, [])).not.toMatch(/ghp_|glpat-|github_pat_|abcdefghij/);
  });
});

describe('pageTitle', () => {
  const source = 'github://BudgetGate/budgetgate-action-test/budgetgate-history/history.json';
  it.each<[PageState, string]>([
    ['loading', 'Loading: BudgetGate/budgetgate-action-test — Budget Gate'],
    ['regression', 'Regression: BudgetGate/budgetgate-action-test — Budget Gate'],
    ['clear', 'Clear: BudgetGate/budgetgate-action-test — Budget Gate'],
    ['one-snapshot', 'One snapshot: BudgetGate/budgetgate-action-test — Budget Gate'],
    ['empty', 'No snapshots: BudgetGate/budgetgate-action-test — Budget Gate'],
    ['rate-limited', 'Rate limited: BudgetGate/budgetgate-action-test — Budget Gate'],
    ['failed', 'Error: BudgetGate/budgetgate-action-test — Budget Gate'],
  ])('names the %s state', (state, title) => {
    expect(pageTitle(state, source, [])).toBe(title);
  });

  it('names the selected or compared functions once the history is shown', () => {
    expect(pageTitle('regression', source, ['bump'])).toBe('Regression: BudgetGate/budgetgate-action-test · bump — Budget Gate');
    expect(pageTitle('clear', source, ['bump', 'greet'])).toBe('Clear: BudgetGate/budgetgate-action-test · 2 functions compared — Budget Gate');
    expect(pageTitle('loading', source, ['bump'])).toBe('Loading: BudgetGate/budgetgate-action-test — Budget Gate');
  });

  it('names sample data as such', () => {
    expect(pageTitle('regression', '', [])).toBe('Regression: Sample data — Budget Gate');
  });

  it('marks a changed state', () => {
    expect(pageTitle('regression', source, [], true)).toBe('Now regression: BudgetGate/budgetgate-action-test — Budget Gate');
  });
});

describe('pageIcon', () => {
  const states: PageState[] = ['loading', 'regression', 'clear', 'one-snapshot', 'empty', 'rate-limited', 'failed'];

  it('gives every state its own icon, and marks a change', () => {
    const icons = states.map(state => pageIcon(state));
    expect(new Set(icons).size).toBe(states.length);
    expect(icons.every(icon => icon.startsWith('data:image/svg+xml,'))).toBe(true);
    expect(pageIcon('regression', true)).not.toBe(pageIcon('regression'));
  });

  it('tells states apart by shape, not only by colour', () => {
    const shapes = states.map(state => decodeURIComponent(pageIcon(state)).replace(/#[0-9a-f]{3,6}/gi, 'COLOUR'));
    expect(new Set(shapes).size).toBe(states.length);
  });
});
