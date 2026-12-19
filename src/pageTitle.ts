// The tab's title and icon: the source, what is shown and its state, so one dashboard among many
// tabs is easy to find, and a screen reader says something useful when switching to it.

const APP = 'Budget Gate';
// Token shapes that must never reach the title, wherever they appear in an address.
const TOKEN = /\b(?:gh[pousr]_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|glpat-[A-Za-z0-9_-]{10,})/g;

export type PageState = 'loading' | 'regression' | 'clear' | 'one-snapshot' | 'empty' | 'rate-limited' | 'failed';

// A short name for a source: '' is the sample data, github:// and raw.githubusercontent.com
// addresses give owner/repo, any other address its file name and host. Query, fragment and
// user info are never used, and any token-shaped text is removed.
export function sourceName(source: string): string {
  if (source === '') return 'Sample data';
  let name: string;
  if (source.startsWith('github://')) {
    const [owner, repo] = source.slice('github://'.length).split(/[/?#]/);
    name = repo ? `${owner}/${repo}` : owner;
  } else {
    try {
      const url = new URL(source);
      const parts = url.pathname.split('/').filter(Boolean).map(part => {
        try {
          return decodeURIComponent(part);
        } catch {
          return part;
        }
      });
      if (url.hostname === 'raw.githubusercontent.com' && parts.length >= 2) name = `${parts[0]}/${parts[1]}`;
      else name = parts.length > 0 ? `${parts[parts.length - 1]} (${url.hostname})` : url.hostname;
    } catch {
      name = source.split(/[?#]/)[0];
    }
  }
  name = name.replace(TOKEN, '[hidden]').trim();
  return name === '' ? 'Data source' : name;
}

const STATE_WORDS: Record<PageState, string> = {
  loading: 'Loading',
  regression: 'Regression',
  clear: 'Clear',
  'one-snapshot': 'One snapshot',
  empty: 'No snapshots',
  'rate-limited': 'Rate limited',
  failed: 'Error',
};

// What is shown: all functions (nothing added), one function, or a number compared.
function selectionText(selection: string[]): string {
  if (selection.length === 0) return '';
  if (selection.length === 1) return ` · ${selection[0].replace(TOKEN, '[hidden]')}`;
  return ` · ${selection.length} functions compared`;
}

// For example "Regression: owner/repo · bump — Budget Gate". The state comes first, so it is the
// first thing heard and the part a narrow tab still shows. `changed` marks a reload whose state
// differs from the last load of the same source.
export function pageTitle(state: PageState, source: string, selection: string[], changed = false): string {
  const word = STATE_WORDS[state];
  const stateText = changed ? `Now ${word.toLowerCase()}` : word;
  const shown = state === 'regression' || state === 'clear' || state === 'one-snapshot' ? selectionText(selection) : '';
  return `${stateText}: ${sourceName(source)}${shown} — ${APP}`;
}

// The tab icon for each state, as a self-contained SVG. Each has its own shape, so they can be told
// apart without colour: the gauge with a tick (clear), a triangle with ! (regression), a
// gauge alone (one snapshot), three dots (loading), a cross (error), an hourglass (rate limited)
// and an empty frame (no snapshots). A changed state adds a ring around the icon.
const SHAPES: Record<PageState, string> = {
  clear:
    '<path d="M14 40a18 18 0 0 1 36 0" fill="none" stroke="#00ff9d" stroke-width="7" stroke-linecap="round"/><path d="M22 44l8 8 14-16" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  regression:
    '<path d="M32 8L58 54H6z" fill="#ff0080" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M32 24v14" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="47" r="4" fill="#fff"/>',
  'one-snapshot':
    '<path d="M14 42a18 18 0 0 1 36 0" fill="none" stroke="#00ff9d" stroke-width="7" stroke-linecap="round"/><path d="M32 42l9-12" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
  loading: '<circle cx="16" cy="32" r="6" fill="#00ff9d"/><circle cx="32" cy="32" r="6" fill="#00ff9d"/><circle cx="48" cy="32" r="6" fill="#00ff9d"/>',
  failed: '<circle cx="32" cy="32" r="22" fill="#ff0080"/><path d="M23 23l18 18M41 23L23 41" stroke="#fff" stroke-width="7" stroke-linecap="round"/>',
  'rate-limited':
    '<path d="M18 10h28M18 54h28M21 10c0 14 22 16 22 22s-22 8-22 22M43 10c0 14-22 16-22 22s22 8 22 22" fill="none" stroke="#ffcc00" stroke-width="5" stroke-linecap="round"/>',
  empty: '<rect x="12" y="12" width="40" height="40" rx="4" fill="none" stroke="#00ff9d" stroke-width="5" stroke-dasharray="8 6"/>',
};

export function pageIcon(state: PageState, changed = false): string {
  const ring = changed ? '<rect x="2" y="2" width="60" height="60" rx="14" fill="none" stroke="#fff" stroke-width="4"/>' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#030303"/>${SHAPES[state]}${ring}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
