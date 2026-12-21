import { describe, it, expect } from 'vitest';
import vercel from '../vercel.json';
import headersConf from '../docker/security-headers.conf?raw';
import embedHeadersConf from '../docker/embed-headers.conf?raw';
import serverConf from '../docker/default.conf?raw';

// The container image (docker/) must send the same response headers as the Vercel deployment.
function nginxHeaders(conf: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const match of conf.matchAll(/^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;\s*$/gm)) {
    headers[match[1]] = match[2];
  }
  return headers;
}

function vercelRule(source: string) {
  const rule = vercel.headers.find(entry => entry.source === source);
  if (!rule) throw new Error(`No vercel.json header rule for ${source}`);
  return Object.fromEntries(rule.headers.map(header => [header.key, header.value]));
}

const MAIN_SOURCE = '/((?!embed\\.html).*)';
const EMBED_SOURCE = '/embed.html';

describe('container headers', () => {
  it('sends every header vercel.json sets, with the same value, and no others', () => {
    expect(Object.keys(vercelRule(MAIN_SOURCE))).toEqual(Object.keys(nginxHeaders(headersConf)));
    expect(vercelRule(MAIN_SOURCE)).toEqual(nginxHeaders(headersConf));
    expect(Object.keys(vercelRule(EMBED_SOURCE))).toEqual(Object.keys(nginxHeaders(embedHeadersConf)));
    expect(vercelRule(EMBED_SOURCE)).toEqual(nginxHeaders(embedHeadersConf));
    expect(vercel.headers.map(rule => rule.source)).toEqual([MAIN_SOURCE, EMBED_SOURCE]);
  });

  it('keeps the main page unframeable and allows framing only the embed page', () => {
    const mainPattern = new RegExp(`^${MAIN_SOURCE}$`);
    expect(mainPattern.test('/')).toBe(true);
    expect(mainPattern.test('/embed.html')).toBe(false);
    // Only embed.html is left out: any other path, even one starting with "embed", keeps the
    // main page's headers, so the dashboard itself can never be framed through it.
    for (const path of ['/embed', '/embedded', '/embeds/x', '/embedhtml', '/index.html']) {
      expect(mainPattern.test(path)).toBe(true);
    }
    expect(vercelRule(MAIN_SOURCE)['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(vercelRule(MAIN_SOURCE)['X-Frame-Options']).toBe('DENY');
    expect(vercelRule(EMBED_SOURCE)['Content-Security-Policy']).toContain('frame-ancestors *');
    expect(vercelRule(EMBED_SOURCE)['X-Frame-Options']).toBeUndefined();
  });

  it('reads every add_header line', () => {
    for (const conf of [headersConf, embedHeadersConf]) {
      const lines = conf.split('\n').filter(line => line.trim().startsWith('add_header'));
      expect(Object.keys(nginxHeaders(conf))).toHaveLength(lines.length);
    }
  });

  it('adds no header inside a location, which would drop the inherited ones', () => {
    expect(serverConf).toContain('include /etc/nginx/security-headers.conf;');
    expect(serverConf).toContain('include /etc/nginx/embed-headers.conf;');
    expect(serverConf).not.toMatch(/^\s*add_header/m);
  });
});
