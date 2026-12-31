// @vitest-environment jsdom
/**
 * src/data/person.ts by itself: a call made for one person is sent with that person's token or not
 * at all. The page's own presses are in test/session-moved.test.ts; here are the layers, over a fake
 * of the shared client's `auth`, and the smaller rules around a refusal.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { isTheirs, personStore, personTokens, pinnedClient, sessionOf, tokenOf, tokenSubject, waitForSession, type SessionNow } from '../src/data/person';
import { SESSION_MOVED, isMoved, type UdebtStore } from '../src/data/store';
import { LocalStore, type SampleSource } from '../src/data/local';
import type { AuthClient } from '../src/lib/auth';
import { memoryStorage } from '../src/lib/llm';
import { ApiError, GatewayClient, allowanceVia } from '../src/model/client';
import { TreeCache } from '../src/model/tree';
import type { App } from '../src/ui/app';
import { offerCard } from '../src/ui/screens/offer';
import { ANN, BOB, FakeHost, tokenFor } from './fake-host';

const ENV = { url: 'https://auth.example.test', anonKey: 'anon-key' };
const own = (id: string): SessionNow => ({ userId: id, token: tokenFor(id) });
const supa = (s: SessionNow | null) => s && { user: { id: s.userId }, access_token: s.token };

let host: FakeHost;
/** The stored session, what runs inside `getSession()` before it answers, and what a refresh leaves. */
let now: SessionNow | null;
let during: ((read: number) => void) | null;
let reads: number;
let refreshed: () => { session: SessionNow | null; error?: boolean };
let refreshes: number;
const client = {
  auth: {
    getSession: async () => {
      during?.(++reads);
      await Promise.resolve();
      return { data: { session: supa(now) }, error: null };
    },
    refreshSession: async () => {
      refreshes += 1;
      const r = refreshed();
      return { data: { session: supa(r.session) }, error: r.error ? new Error('no') : null };
    },
  },
} as unknown as AuthClient;

beforeEach(() => {
  host = new FakeHost(ENV.url);
  now = own(ANN);
  during = null;
  reads = 0;
  refreshes = 0;
  refreshed = () => ({ session: (now = own(ANN)) });
});

describe('whose a session is', () => {
  it('reads a token\'s subject, and null from what is not a token', () => {
    expect(tokenSubject(tokenFor(ANN))).toBe(ANN);
    // Base64url's own two characters, and text beyond ASCII, in the payload.
    const payload = Buffer.from(JSON.stringify({ sub: ANN, name: 'Ünï ÿÿÿ >>>???' })).toString('base64url');
    expect(payload).toMatch(/[-_]/);
    expect(tokenSubject(`h.${payload}.s`)).toBe(ANN);
    const of = (v: string) => `h.${Buffer.from(v).toString('base64url')}.s`;
    for (const bad of ['', 'token', 'a.b.c', 'h.!!.s', of('{"role":"anon"}'), of('null')]) expect(tokenSubject(bad), bad).toBeNull();
  });

  it('is a person\'s only when both its user and its token\'s subject are theirs', () => {
    expect(isTheirs(own(ANN), ANN)).toBe(true);
    expect(isTheirs(own(BOB), ANN)).toBe(false);
    expect(isTheirs({ userId: ANN, token: tokenFor(BOB) }, ANN)).toBe(false);
    expect(isTheirs({ userId: BOB, token: tokenFor(ANN) }, ANN)).toBe(false);
    expect(isTheirs({ userId: ANN, token: 'unreadable' }, ANN)).toBe(false);
    expect(isTheirs(null, ANN)).toBe(false);
    expect(isTheirs(own(ANN), '')).toBe(false);
  });
});

describe('the words of a refusal', () => {
  it('never say to reload, and send the reader to look before trying again', () => {
    expect(SESSION_MOVED).not.toMatch(/reload|refresh/i);
    expect(SESSION_MOVED).toMatch(/not sent.*Copy any answer you have not saved.*new tab.*before you try again\.$/);
    expect(isMoved(new Error(`AbortError: ${SESSION_MOVED}`))).toBe(true);
    for (const e of [null, undefined, 'x', new Error('x')]) expect(isMoved(e)).toBe(false);
  });
});

describe('a person\'s token', () => {
  it('waits for a session that is late, then gives up in words', async () => {
    const pauses: number[] = [];
    const answers: (SessionNow | null | Error)[] = [null, new Error('storage'), own(BOB), own(ANN)];
    const read = async () => {
      const a = answers.shift() ?? null;
      if (a instanceof Error) throw a;
      return a;
    };
    const pause = async (ms: number) => void pauses.push(ms);
    expect(tokenSubject(await tokenOf(ANN, read, pause))).toBe(ANN);
    expect(pauses).toEqual([50, 50, 50]);
    pauses.length = 0;
    await expect(tokenOf(ANN, async () => own(BOB), pause)).rejects.toThrow(SESSION_MOVED);
    expect(pauses).toHaveLength(19);
  });

  it('checks the session that was answered, not one read before it', async () => {
    during = () => (now = own(BOB));
    await expect(personTokens(ANN, client).getToken()).rejects.toThrow(SESSION_MOVED);
  });

  it('is the token of the session that was checked, when the next reading would be Bob\'s', async () => {
    during = (n) => { if (n >= 2) now = own(BOB); };
    expect(tokenSubject((await personTokens(ANN, client).getToken()) ?? '')).toBe(ANN);
    expect(reads).toBe(1);
    now = own(ANN);
    during = null;
    const data = pinnedClient(ENV, ANN, sessionOf(client), host.fetch);
    await new Promise((r) => setTimeout(r, 0)); // supabase-js reads once as the client is made
    reads = 0;
    during = (n) => { if (n >= 2) now = own(BOB); };
    await data.from('jobs').select('id');
    expect(host.sent).toEqual(['GET jobs as Ann']);
    expect(reads).toBe(1);
  });

  it('is refreshed after a refusal only while the session is theirs', async () => {
    const { refreshToken } = personTokens(ANN, client);
    expect(tokenSubject((await refreshToken()) ?? '')).toBe(ANN);
    now = own(BOB);
    await expect(refreshToken()).rejects.toThrow(SESSION_MOVED);
    expect(refreshes).toBe(1); // Bob's session was not refreshed for Ann
    now = null;
    expect(await refreshToken()).toBeNull();
    // Bob signs in during the refresh: as its answer, or as supabase-js's error.
    now = own(ANN);
    refreshed = () => ({ session: (now = own(BOB)) });
    await expect(refreshToken()).rejects.toThrow(SESSION_MOVED);
    now = own(ANN);
    refreshed = () => ((now = own(BOB)), { session: null, error: true });
    await expect(refreshToken()).rejects.toThrow(SESSION_MOVED);
    // The session has simply ended.
    now = own(ANN);
    refreshed = () => ((now = null), { session: null, error: true });
    expect(await refreshToken()).toBeNull();
  });
});

describe('a person\'s store', () => {
  const calls: [string, (s: UdebtStore) => Promise<unknown>][] = [
    ['repositories', (s) => s.repositories()],
    ['findRepository', (s) => s.findRepository('https://github.com/acme/tool')],
    ['addMine', (s) => s.addMine(2)],
    ['removeMine', (s) => s.removeMine(2)],
    ['analyses', (s) => s.analyses(1)],
    ['records', (s) => s.records(1)],
    ['addRecords', (s) => s.addRecords([{ repo_id: 1, unit_id: 'u', ts: '2026-12-01T00:00:00Z', level: 1, verdict: 'correct' } as never])],
    ['startSession', (s) => s.startSession(1, 'sha', [])],
    ['finishSession', (s) => s.finishSession(1)],
    ['jobs', (s) => s.jobs()],
  ];

  it.each(calls)('%s: sent as Ann, refused before the call, and refused as its request is sent', async (_name, call) => {
    const store = personStore(ANN, client, ENV, host.fetch);
    await call(store);
    expect(host.sent.length).toBeGreaterThan(0);
    expect(host.sent.filter((s) => !s.endsWith(' as Ann'))).toEqual([]);
    host.sent = [];
    // Between the check before the call (the first read) and the request (the second).
    during = (n) => { if (n >= 2) now = own(BOB); };
    reads = 0;
    const cut = await call(store).catch((e: unknown) => e);
    if (cut instanceof Error) expect(cut.message).toBe(SESSION_MOVED);
    else expect(cut ?? null).toBeNull(); // the two calls whose failure the quiz goes on without
    expect(host.sent).toEqual([]);
    during = null;
    now = own(BOB);
    await expect(call(store)).rejects.toThrow(SESSION_MOVED);
    expect(host.sent).toEqual([]);
  });

  it('refuses the second request of a call when Bob signs in after the first', async () => {
    host.after = { request: 'GET my_repositories', run: () => (now = own(BOB)) };
    await expect(personStore(ANN, client, ENV, host.fetch).repositories()).rejects.toThrow(SESSION_MOVED);
    expect(host.sent).toEqual(['GET my_repositories as Ann']);
  });

  it('is nobody\'s for a visitor: nothing is sent, whoever is signed in', async () => {
    await expect(waitForSession({ f: async () => 1 }, '', async () => own(BOB), async () => undefined).f()).rejects.toThrow(SESSION_MOVED);
    const { error } = (await pinnedClient(ENV, '', async () => null, host.fetch).from('jobs').select('id')) as { error: { message: string } };
    expect(isMoved(error)).toBe(true);
    expect(host.sent).toEqual([]);
  });

  it('leaves what is not a call alone', () => {
    expect(personStore(ANN, client, ENV, host.fetch).live).toBe(true);
  });
});

describe('around a refusal', () => {
  const REQ = { repo: 'https://github.com/a/b', sha: 'a'.repeat(40), units: [] };

  it('a model call says it, not "sign in again"; an allowance check never says the sign-in ended', async () => {
    const f = (async () => Response.json({ error: 'expired' }, { status: 401 })) as typeof fetch;
    const moved = async () => Promise.reject(new Error(SESSION_MOVED));
    await expect(new GatewayClient({ getToken: async () => 'a', fetch: f, refreshToken: moved }).writeQuestions(REQ)).rejects.toThrow(SESSION_MOVED);
    await expect(allowanceVia({ getToken: async () => 'a', fetch: f, refreshToken: moved })()).rejects.toThrow(SESSION_MOVED);
    // Any other failure of the refresh: the server's first answer stands, as before.
    await expect(new GatewayClient({ getToken: async () => 'a', fetch: f, refreshToken: async () => Promise.reject(new Error('offline')) }).writeQuestions(REQ)).rejects.toBeInstanceOf(ApiError);
  });

  it('a listing that was never sent is asked again the next time; one that failed is not', async () => {
    let error = new Error(SESSION_MOVED);
    const trees = new TreeCache(async () => Promise.reject(error), () => 1000);
    expect((await trees.files('r', 's', ['src'])).get('src')).toEqual([]);
    error = new Error('GitHub refused');
    await trees.files('r', 's', ['src']);
    expect(trees.requests).toBe(2);
    await trees.files('r', 's', ['src']);
    expect(trees.requests).toBe(2);
  });

  it('a copy cut between two samples says what was copied, and a second try copies only the rest', async () => {
    const entries = ['one', 'two'].map((name) => ({ name, url: `https://github.com/acme/${name}`, license: null, sha: 'a'.repeat(40), analysis: null, quizzes: null }));
    const anon = new LocalStore({ entries: async () => entries, rows: async () => null, quizzes: async () => null } as unknown as SampleSource, memoryStorage());
    const row = (repo_id: number) => ({ repo_id, sha: 's', unit_id: 'u', ts: '2026-12-01T00:00:00Z', level: 1, verdict: 'correct', question: 'Q?', data: {} }) as never;
    await anon.addRecords([row(1), row(2)]);
    const copied: number[] = [];
    let moved = false;
    const store = {
      findRepository: async (url: string) => {
        if (moved) throw new Error(SESSION_MOVED);
        return { id: url.endsWith('one') ? 11 : 12 };
      },
      addRecords: async (rows: { repo_id: number }[]) => {
        copied.push(...rows.map((r) => r.repo_id));
        moved = copied.length === 1;
        return rows;
      },
    };
    const app = { user: { id: ANN }, deps: { anon }, scope: { calls: { store }, forget: () => undefined }, render: () => undefined } as unknown as App;
    const card = (await offerCard(app)) as HTMLElement;
    expect(card.textContent).toContain(`They go to the account of ${ANN}.`); // no email: the id, as nothing else names it
    const press = async () => {
      card.querySelector('button')?.click();
      await new Promise((r) => setTimeout(r, 20));
    };
    await press();
    expect(card.querySelector('[role=status]')?.textContent).toBe(`1 answer copied, the rest not: ${SESSION_MOVED} Your answers are still in this browser.`);
    moved = false;
    await press();
    expect(copied).toEqual([11, 12]);
    expect(document.querySelector('#toast')?.textContent).toBe('Copied 2 answers into your account.');
  });
});
