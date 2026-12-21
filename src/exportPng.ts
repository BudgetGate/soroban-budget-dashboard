import { triggerDownload } from './export';

// The CPU chart's short name in export filenames; other titles become a slug.
function chartSlug(title: string): string {
  if (title === 'CPU instructions') return 'cpu';
  const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'chart';
}

function commitSlug(commit: string): string {
  const slug = commit.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'commit';
}

// e.g. budgetgate-cpu-aaaaaaa-bbbbbbb.png, from the first and last charted commits.
export function chartPngFilename(title: string, data: { commit: string }[]): string {
  const first = data.length > 0 ? commitSlug(data[0].commit) : 'empty';
  const last = data.length > 0 ? commitSlug(data[data.length - 1].commit) : 'empty';
  return `budgetgate-${chartSlug(title)}-${first}-${last}.png`;
}

// The chart SVG Recharts drew inside a chart section.
export function findChartSvg(section: ParentNode | null): SVGSVGElement | null {
  return section?.querySelector<SVGSVGElement>('svg.recharts-surface')
    ?? section?.querySelector<SVGSVGElement>('svg')
    ?? null;
}

// Styles the page applies through CSS do not reach an SVG drawn from a string, so copy
// the computed values of the properties Recharts draws with onto the clone.
const SVG_STYLE_PROPERTIES = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'dominant-baseline',
  'visibility',
];

function inlineComputedStyles(source: Element, clone: Element): void {
  const computed = getComputedStyle(source);
  for (const property of SVG_STYLE_PROPERTIES) {
    const value = computed.getPropertyValue(property);
    if (value) (clone as SVGElement).style.setProperty(property, value);
  }
  const sourceChildren = source.children;
  const cloneChildren = clone.children;
  for (let i = 0; i < sourceChildren.length && i < cloneChildren.length; i++) {
    inlineComputedStyles(sourceChildren[i], cloneChildren[i]);
  }
}

function svgSize(svg: SVGSVGElement): { width: number; height: number } {
  const rect = svg.getBoundingClientRect();
  return {
    width: Math.round(rect.width) || 800,
    height: Math.round(rect.height) || 300,
  };
}

// A standalone SVG string of the chart as it is on screen, with an explicit size.
export function serializeChartSvg(svg: SVGSVGElement): string {
  const { width, height } = svgSize(svg);
  const clone = svg.cloneNode(true) as SVGSVGElement;
  inlineComputedStyles(svg, clone);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return new XMLSerializer().serializeToString(clone);
}

// Draws the chart SVG at 2x on a canvas with the page's dark background, since the chart
// has no background of its own. The SVG goes into the image as a data: URL because the
// site's CSP allows data: images but not blob: images. Tick labels use the page's
// monospace font; the webfont itself is not embedded.
export function chartSvgToPngBlob(svg: SVGSVGElement, scale = 2): Promise<Blob | null> {
  const { width, height } = svgSize(svg);
  const serialized = serializeChartSvg(svg);
  const image = new Image();
  return new Promise((resolve, reject) => {
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext('2d');
      if (!context) {
        resolve(null);
        return;
      }
      context.fillStyle = 'var(--surface)';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.scale(scale, scale);
      context.drawImage(image, 0, 0, width, height);
      canvas.toBlob(blob => resolve(blob), 'image/png');
    };
    image.onerror = () => reject(new Error('Could not render the chart as an image.'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
  });
}

// Browser-only: renders the chart and saves it as a PNG file.
export async function downloadChartPng(svg: SVGSVGElement, title: string, data: { commit: string }[]): Promise<void> {
  const blob = await chartSvgToPngBlob(svg);
  if (!blob) throw new Error('The browser could not create the PNG image.');
  triggerDownload(chartPngFilename(title, data), blob);
}
