/**
 * The page's fixed parts: the HintWise footer embedded byte for byte (docs/new-app-guide.md
 * section 6, the sha256 the Plabs session gave for the slug udebt), the HintWise favicon, and
 * netlify.toml's Content-Security-Policy matching dev/csp.ts (which vite preview sends).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOOTER_STYLE_CSP, contentSecurityPolicy, googleStyleAttributes, sha256 } from '../dev/csp';
import { SIGN_IN_CSS } from '../src/lib/signin-styles';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const toml = readFileSync(new URL('../../netlify.toml', import.meta.url), 'utf8');

describe('the footer, the favicon and the CSP', () => {
  it("embeds footerHtml('udebt') exactly once, before </body> and outside #app", () => {
    const start = html.indexOf('<site-footer data-site-footer>');
    const end = html.indexOf('</site-footer>') + '</site-footer>'.length;
    const footer = html.slice(start, end);
    expect(html.split('data-site-footer').length - 1).toBe(1);
    expect(Buffer.byteLength(footer)).toBe(2217);
    expect(createHash('sha256').update(footer).digest('hex')).toBe('a2f8b8583bcb174e4190a1ec08019d8947573496165d94d3b6f52a815b19eb6f');
    expect(footer).toContain('subject=Project%20idea%20(via%20udebt)');
    expect(html.indexOf('<div id="app"></div>')).toBeLessThan(start);
    expect(html.slice(end).trim()).toBe('</body>\n</html>');
  });

  it("has the footer's style hash right (FOOTER_STYLE_CSP)", () => {
    const style = /<style>([\s\S]*?)<\/style>/.exec(html.slice(html.indexOf('<site-footer')))?.[1] ?? '';
    expect(sha256(style)).toBe(FOOTER_STYLE_CSP);
  });

  it("loads HintWise analytics: public/hw-events.js is the platform's script byte for byte", () => {
    const script = readFileSync(new URL('../public/hw-events.js', import.meta.url));
    // sha256 of claude-built-apps platform/src/analytics/hw-events.js at b2dce6d (#47: the path made canonical before the masks, 3 Dec 2026).
    expect(createHash('sha256').update(script).digest('hex')).toBe('60a5d0f1b298e7e2d9f2d64108bdc6a4543488d6abb60d5f3cb6506d20eba9ff');
    expect(html.match(/<script defer src="\/hw-events.js" data-app="udebt"><\/script>/g)).toHaveLength(1);
    expect(html.indexOf('hw-events.js')).toBeLessThan(html.indexOf('</head>'));
    const csp = /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1] ?? '';
    expect(/connect-src ([^;]+)/.exec(csp)?.[1]).toContain('https://auth.hintwise.org');
  });

  it('uses the HintWise favicon tag', () => {
    expect(html).toMatch(/<link rel="icon" href="data:image\/svg\+xml,%3Csvg[^>]+%23312E81/);
  });

  it('sends the same policy from netlify.toml as vite preview, with no unsafe-inline', () => {
    const csp = /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1];
    expect(csp).toBe(contentSecurityPolicy());
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).toContain(FOOTER_STYLE_CSP);
    expect(csp).toContain(sha256(SIGN_IN_CSS));
    expect(googleStyleAttributes()).toHaveLength(2);
  });

  it('builds the site from web/ with the worker URL and the functions directory', () => {
    expect(toml).toContain('base = "web"');
    expect(toml).toContain('VITE_UDEBT_WORKER_URL = "https://udebt-api.hintwise.org"');
    expect(toml).toContain('directory = "netlify/functions"');
  });
});
