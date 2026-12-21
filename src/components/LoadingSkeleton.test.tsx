import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadingSkeleton, ReloadingStatus, SKELETON_DELAY_MS } from './LoadingSkeleton';
import MetricChart from './MetricChart';
import StatusCards from './StatusCards';

// Recharts' ResponsiveContainer needs ResizeObserver, which jsdom does not provide.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

function wait(ms: number) {
  act(() => { vi.advanceTimersByTime(ms); });
}

// The outline, once it has had its moment to appear.
function shownSkeleton(container: HTMLElement): HTMLElement {
  wait(SKELETON_DELAY_MS);
  const skeleton = container.querySelector<HTMLElement>('[aria-hidden="true"]');
  if (!skeleton) throw new Error('no skeleton');
  return skeleton;
}

describe('LoadingSkeleton', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('announces loading at once, but draws nothing for a fast answer', () => {
    const { container } = render(<LoadingSkeleton />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();

    wait(SKELETON_DELAY_MS - 1);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();

    wait(1);
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('says it once, and keeps the outline away from screen readers', () => {
    const { container } = render(<LoadingSkeleton />);
    const skeleton = shownSkeleton(container);

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(skeleton).toHaveAttribute('aria-hidden', 'true');
    // A picture of a layout carries no words, headings or controls to stumble over.
    expect(skeleton.textContent).toBe('');
    expect(skeleton.querySelectorAll('a, button, input, h1, h2, h3, table')).toHaveLength(0);
  });

  it('holds still for a reader who asked for less motion', () => {
    const { container } = render(<LoadingSkeleton />);

    const skeleton = shownSkeleton(container);
    expect(skeleton.classList).toContain('animate-pulse');
    expect(skeleton.classList).toContain('motion-reduce:animate-none');
  });

  // jsdom has no layout, so this cannot measure 320, 768 and 1280 pixels or any shift. What it
  // can do is notice drift: the outline is compared with the containers the real cards and
  // charts render, so changing their grid, padding or plot height fails here until the outline
  // is changed with them.
  it('mirrors the real cards, charts and table', () => {
    const cards = render(
      <StatusCards
        latestSnapshot={{ schema_version: '2.0', network: 'testnet', generated_at: '', commit_sha: 'abc1234', functions: [] }}
        regression={{ comparable: true, hasRegression: false, affectedFunctions: 0, affectedMetrics: [] }}
        offenders={[]}
        onSelect={() => {}}
        functionCount={2}
      />
    );
    const realGrid = cards.container.firstElementChild?.className;
    cards.unmount();

    const chart = render(
      <MetricChart
        title="CPU instructions"
        unit="instructions"
        data={[{ commit: 'abc1234', cpu_instructions: 100 }]}
        series={[{ key: 'cpu_instructions', name: 'CPU_INSTRUCTIONS', color: '#00ff9d' }]}
        pinnedIndex={null}
        onHover={() => {}}
        onPin={() => {}}
        chartId="cpu_instructions"
        onModeChange={() => {}}
      />
    );
    const realSection = chart.container.querySelector('section')?.className;
    const realPlot = [...chart.container.querySelectorAll('div')].find(div => div.className.includes('h-['))?.className.split(' ') ?? [];
    chart.unmount();
    expect(realPlot.length).toBeGreaterThan(0);

    const { container } = render(<LoadingSkeleton />);
    const skeleton = shownSkeleton(container);
    // Guide, cards, the three panels between them and the charts, then the telemetry panel.
    expect(skeleton.children).toHaveLength(6);
    const [guide, cardGrid, , , , telemetry] = [...skeleton.children];

    // One column on a phone, three from md up, in the guide as in the cards.
    expect(guide.querySelector('.md\\:grid-cols-3')).not.toBeNull();
    expect(cardGrid.className).toBe(realGrid);
    expect(cardGrid.children).toHaveLength(3);

    // Header, controls, range, three charts, table.
    expect(telemetry.children).toHaveLength(7);
    const charts = [...telemetry.children].slice(3, 6);
    for (const outline of charts) {
      expect(outline.className).toBe(realSection);
      const plot = outline.children[1];
      for (const name of realPlot) expect(plot.classList).toContain(name);
    }

    const table = telemetry.children[6];
    expect(table.className).toBe(realSection);
    // A heading, a line under it, then a header row and four rows of cells.
    const rows = [...table.children].slice(2);
    expect(rows).toHaveLength(5);
    for (const row of rows) expect(row.children).toHaveLength(4);
  });
});

describe('ReloadingStatus', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('announces at once and shows its corner note only for a slow reload', () => {
    const { container } = render(<ReloadingStatus />);

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();

    const note = shownSkeleton(container);
    expect(note).toHaveTextContent('Loading...');
    // Over the corner, not in the flow, so the copy underneath does not move.
    expect(note.classList).toContain('absolute');
    expect(note.classList).toContain('motion-reduce:animate-none');
    // The note is the picture; the status line is still the only announcement.
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });
});
