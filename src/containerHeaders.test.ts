import { describe, it, expect } from 'vitest';
import vercel from '../vercel.json';
import headersConf from '../docker/security-headers.conf?raw';
import serverConf from '../docker/default.conf?raw';

// The container image (docker/) must send the same response headers as the Vercel deployment.
function nginxHeaders(conf: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const match of conf.matchAll(/^\s*add_header\s+(\S+)\s+"([^"]*)"\s+always;\s*$/gm)) {
    headers[match[1]] = match[2];
  }
  return headers;
}

describe('container headers', () => {
  it('sends every header vercel.json sets, with the same value, and no others', () => {
    const want = Object.fromEntries(vercel.headers.flatMap(rule => rule.headers.map(h => [h.key, h.value])));
    expect(vercel.headers.map(rule => rule.source)).toEqual(['/(.*)']);
    expect(nginxHeaders(headersConf)).toEqual(want);
  });

  it('reads every add_header line', () => {
    const lines = headersConf.split('\n').filter(line => line.trim().startsWith('add_header'));
    expect(Object.keys(nginxHeaders(headersConf))).toHaveLength(lines.length);
  });

  it('adds no header inside a location, which would drop the inherited ones', () => {
    expect(serverConf).toContain('include /etc/nginx/security-headers.conf;');
    expect(serverConf).not.toMatch(/^\s*add_header/m);
  });
});
