import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, readThemeChoice, resolveTheme, saveThemeChoice, systemTheme, THEME_STORAGE_KEY } from './theme';

function stubSystem(light: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === '(prefers-color-scheme: light)' ? light : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

describe('theme', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('follows the system when nothing is stored', () => {
    expect(readThemeChoice()).toBe('system');
    stubSystem(true);
    expect(systemTheme()).toBe('light');
    expect(resolveTheme('system')).toBe('light');
    stubSystem(false);
    expect(resolveTheme('system')).toBe('dark');
  });

  it('uses the dark theme where the browser cannot tell the system setting', () => {
    // jsdom has no matchMedia.
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true, writable: true });
    expect(systemTheme()).toBe('dark');
  });

  it('keeps an own choice over the system setting', () => {
    stubSystem(true);
    expect(resolveTheme('dark')).toBe('dark');
    stubSystem(false);
    expect(resolveTheme('light')).toBe('light');
  });

  it('stores a light or dark choice, and removes it for system', () => {
    saveThemeChoice('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(readThemeChoice()).toBe('light');
    saveThemeChoice('dark');
    expect(readThemeChoice()).toBe('dark');
    saveThemeChoice('system');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(readThemeChoice()).toBe('system');
  });

  it('ignores a stored value that is not a theme', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'purple');
    expect(readThemeChoice()).toBe('system');
  });

  it('copes with storage that throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readThemeChoice()).toBe('system');
    expect(() => saveThemeChoice('light')).not.toThrow();
  });

  it('sets the theme on the page', () => {
    applyTheme('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    applyTheme('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});

// Keeps the colours in one place: a component that writes its own colour would stay dark in the
// light theme.
describe('colours', () => {
  const sources = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

  // The tab icon (pageTitle.ts) is a picture of its own on a dark tile of its own: an image behind a
  // data address cannot read the page's variables, and the tab bar does not follow the page's theme.
  const drawnImages = ['./pageTitle.ts'];

  it('are not written into a component', () => {
    const found = Object.entries(sources).filter(([file]) => !drawnImages.includes(file)).flatMap(([file, text]) =>
      text.split('\n').flatMap((line, i) => (/#[0-9a-fA-F]{6}\b|\brgba?\(|\btext-(white|black)\b|\bbg-(white|black)\b/.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(found).toEqual([]);
  });

  it('are searched for in more than a handful of files', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });
});
