import { describe, it, expect } from 'vitest';
import { chartPngFilename, findChartSvg, serializeChartSvg } from './exportPng';

describe('chartPngFilename', () => {
  const data = [{ commit: 'aaaaaaa' }, { commit: 'bbbbbbb' }];

  it.each([
    { name: 'CPU instructions', title: 'CPU instructions', data, want: 'budgetgate-cpu-aaaaaaa-bbbbbbb.png' },
    { name: 'Ledger bytes', title: 'Ledger bytes', data, want: 'budgetgate-ledger-bytes-aaaaaaa-bbbbbbb.png' },
    { name: 'Footprint entries', title: 'Footprint entries', data, want: 'budgetgate-footprint-entries-aaaaaaa-bbbbbbb.png' },
    { name: 'Read bytes', title: 'Read bytes', data, want: 'budgetgate-read-bytes-aaaaaaa-bbbbbbb.png' },
    { name: 'a single point', title: 'CPU instructions', data: [{ commit: 'abc1234' }], want: 'budgetgate-cpu-abc1234-abc1234.png' },
    { name: 'no points', title: 'CPU instructions', data: [], want: 'budgetgate-cpu-empty-empty.png' },
    { name: 'a commit with unsafe characters', title: 'CPU instructions', data: [{ commit: 'a/b c' }], want: 'budgetgate-cpu-a-b-c-a-b-c.png' },
  ])('builds the file name for $name', ({ title, data: points, want }) => {
    expect(chartPngFilename(title, points)).toBe(want);
  });
});

describe('findChartSvg', () => {
  it('finds the Recharts surface SVG inside a section', () => {
    const section = document.createElement('section');
    section.innerHTML = '<div><svg class="recharts-surface"><g></g></svg></div>';
    const svg = findChartSvg(section);
    expect(svg).toBe(section.querySelector('svg.recharts-surface'));
  });

  it('falls back to any SVG and returns null when there is none', () => {
    const section = document.createElement('section');
    expect(findChartSvg(section)).toBeNull();
    section.innerHTML = '<div><svg><text>chart</text></svg></div>';
    expect(findChartSvg(section)).toBe(section.querySelector('svg'));
    expect(findChartSvg(null)).toBeNull();
  });
});

describe('serializeChartSvg', () => {
  // jsdom lays nothing out, so the serialized size falls back to 800 x 300.
  it('keeps the chart markup and dash patterns, and gives the SVG an explicit size', () => {
    const section = document.createElement('section');
    section.innerHTML = '<svg class="recharts-surface" width="800" height="300"><line stroke="#ff0080" stroke-dasharray="6 4" stroke-width="2"></line></svg>';
    const svg = section.querySelector('svg') as SVGSVGElement;

    const serialized = serializeChartSvg(svg);

    expect(serialized).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(serialized).toContain('width="800"');
    expect(serialized).toContain('height="300"');
    expect(serialized).toContain('viewBox="0 0 800 300"');
    expect(serialized).toContain('stroke-dasharray="6 4"');
    expect(serialized).toContain('stroke="#ff0080"');
  });
});
