// @vitest-environment jsdom
/**
 * The sign-in follow-ups of the top-tier recheck: a sign-in link leaves the address bar when the
 * app starts and waits for the next sign-in panel (TR-udebt-3, ui/link.ts); the code box in a
 * card stays open on a click elsewhere (TR-udebt-5, the template's inPlace); and "What udebt
 * stores" names who else handles email sign-in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import fixture from '../fixtures/digitalme.json';
import type { Fixture } from '../src/data/store';
import { completeSignInFromUrl, TURNSTILE_SCRIPT, type AuthClient } from '../src/lib/auth';
import { memoryStorage } from '../src/lib/llm';
import { FakeAuth } from '../src/fake/auth';
import { App } from '../src/ui/app';
import { liveSignIn, previewDeps } from '../src/ui/boot';
import { holdSignInLink } from '../src/ui/link';
import { SIGN_IN_SERVICES } from '../src/ui/screens/settings';

const tick = async (n = 8) => {
  for (let i = 0; i < n; i += 1) await new Promise((r) => setTimeout(r, 0));
};
const byText = (sel: string, text: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.textContent?.trim() === text);
const LINK = '?token_hash=abc&type=email&email_hint=b***@example.org';

/** A window whose replaceState moves its address, as a browser's does. */
function fakeWin(href: string) {
  const w = {
    location: { href },
    history: {
      state: { s: 1 } as unknown,
      replaceState: vi.fn((_d: unknown, _u: string, url?: string | URL | null) => {
        w.location.href = new URL(String(url), w.location.href).href;
      }),
    },
  };
  return w;
}

describe('holdSignInLink', () => {
  it('takes the link out of the address bar at once, keeps the rest, and hands it to one panel', () => {
    const w = fakeWin(`https://udebt.hintwise.org/?x=1&token_hash=abc&type=email&email_hint=a***@example.com#/settings`);
    const held = holdSignInLink(w);
    expect(w.history.replaceState).toHaveBeenCalledWith({ s: 1 }, '', '/?x=1#/settings');
    expect(w.location.href).toBe('https://udebt.hintwise.org/?x=1#/settings');
    expect(held.location.href).toContain('token_hash=abc');
    expect(held.history.state).toEqual({ s: 1 });
    // The template's own clean-up carries the URL from start: it lets go of the link and leaves the address bar alone.
    held.history.replaceState(null, '', '/?x=1');
    expect(held.location.href).toBe('https://udebt.hintwise.org/?x=1#/settings');
    expect(w.history.replaceState).toHaveBeenCalledTimes(1);
  });
  it('leaves an address with no link alone', () => {
    for (const href of ['https://udebt.hintwise.org/#/settings', 'https://udebt.hintwise.org/?type=email', 'https://udebt.hintwise.org/?token_hash=abc', 'not a url']) {
      const w = fakeWin(href);
      const held = holdSignInLink(w);
      expect(w.history.replaceState, href).not.toHaveBeenCalled();
      expect(held.location.href).toBe(href);
    }
  });
  it('gives the template the link once, then the clean address', async () => {
    const fake = new FakeAuth(null);
    const client = fake as unknown as AuthClient;
    const held = holdSignInLink(fakeWin(`https://udebt.hintwise.org/${LINK}`));
    expect(await completeSignInFromUrl(client, held)).toMatchObject({ status: 'finish' });
    expect(await completeSignInFromUrl(client, held)).toEqual({ status: 'none' });
  });
  it('is the live wiring, with the panel laid out in place', () => {
    const client = new FakeAuth(null) as unknown as AuthClient;
    const w = fakeWin(`https://udebt.hintwise.org/${LINK}`);
    const opts = liveSignIn(client, w);
    expect(opts).toMatchObject({ client, inPlace: true });
    expect(w.location.href).toBe('https://udebt.hintwise.org/');
    expect(opts.window?.location.href).toContain('token_hash=abc');
  });
});

describe('the app with a sign-in link in the address', () => {
  let app: App | null = null;
  afterEach(() => {
    app?.stop();
    app = null;
    window.history.replaceState(null, '', '/');
  });

  /**
   * The preview's fakes with the live sign-in wiring: the link held at start, the panel in place.
   * The address is the link's own (no hash), as a real boot sees it: one render, no hashchange.
   */
  async function start(signedIn: boolean): Promise<void> {
    window.history.replaceState(null, '', `/${LINK}`);
    const session = memoryStorage();
    if (signedIn) session.setItem('udebt.previewSignedIn', '1');
    const deps = previewDeps(fixture as unknown as Fixture, { session, local: memoryStorage() });
    deps.signIn = { ...deps.signIn, ...liveSignIn(deps.auth), completeFromUrl: true };
    expect(window.location.search).toBe(''); // gone before the first screen is drawn
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    app = new App(root, deps);
    app.start();
    await tick();
  }

  it('signed in: the token is not left in the address bar, and Settings still offers the link (TR-udebt-3)', async () => {
    await start(true);
    expect(document.querySelector('.signin-card')).toBeNull(); // the repository list mounts no sign-in
    expect(window.location.href).not.toContain('token_hash');
    window.location.hash = '#/settings'; // the person opens Settings: hashchange draws it
    await tick(16);
    expect(byText('button', 'Switch to b***@example.org?')).toBeTruthy();
    expect(window.location.href).not.toContain('token_hash');
  });
  it('signed out: the home page offers "Finish signing in", as before', async () => {
    await start(false);
    expect(byText('button', 'Finish signing in')).toBeTruthy();
    expect(window.location.href).not.toContain('token_hash');
  });
});

describe('the code box in a card (TR-udebt-5)', () => {
  let app: App | null = null;
  afterEach(() => {
    app?.stop();
    app = null;
  });

  it('stays open on a click or a focus elsewhere on the page; Escape still closes it', async () => {
    const deps = previewDeps(fixture as unknown as Fixture, { session: memoryStorage(), local: memoryStorage() });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    app = new App(root, deps);
    window.location.hash = '#/';
    app.start();
    await tick();
    const card = document.querySelector<HTMLElement>('.signin-card')!;
    const toggle = [...card.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Email code')!;
    toggle.click();
    card.querySelector<HTMLInputElement>('input[type=email]')!.value = 'me@example.com';
    card.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await tick();
    const panel = card.querySelector<HTMLElement>('.hw-signin-panel')!;
    expect(card.querySelector('.hw-signin-code-input')).toBeTruthy();
    document.querySelector<HTMLElement>('h1')!.click(); // back from reading the email in another window
    expect(panel.hidden).toBe(false);
    const elsewhere = [...document.querySelectorAll<HTMLElement>('a, button')].find((e) => !card.contains(e))!;
    elsewhere.focus();
    expect(panel.hidden).toBe(false);
    expect(card.querySelector('.hw-signin-code-input')).toBeTruthy();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.hidden).toBe(true);
  });
});

describe('who else handles email sign-in', () => {
  it('names the parties the code uses, in the owner\'s words', () => {
    // Read from web/, where vitest runs.
    const toml = readFileSync('../netlify.toml', 'utf8');
    const auth = readFileSync('src/lib/auth.ts', 'utf8');
    // Turnstile's script and frame come from Cloudflare (lib/auth.ts, and the policy allows them).
    expect(TURNSTILE_SCRIPT.startsWith('https://challenges.cloudflare.com/')).toBe(true);
    expect(toml).toContain('https://challenges.cloudflare.com');
    expect(SIGN_IN_SERVICES).toContain(
      "Cloudflare: carries the traffic to HintWise's sign-in service, and when that service asks for a check, Cloudflare Turnstile checks that a person is asking.",
    );
    // The email goes through the platform's sign-in-link function, which sends it through Resend.
    expect(auth).toContain('/functions/v1/sign-in-link');
    expect(SIGN_IN_SERVICES).toContain('Resend: sends the sign-in email.');
  });
});
