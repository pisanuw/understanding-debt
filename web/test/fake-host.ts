/**
 * A stand-in for the platform, for the tests in which two people use one browser: supabase-js's own
 * requests (the app_udebt tables over PostgREST, the session refresh), udebt's functions at /api (the
 * real handlers in live mode), the HintWise gateway behind them and the analysis service, all over
 * one set of rows. As in the real ones, a request acts for whoever its token names: rows get that
 * user_id, reads of a person's tables return that person's rows, and a model call is charged to them.
 * Every request is noted as "METHOD path as Name". It is a small fake written for these tests, not
 * the database: the policies it follows are supabase/migrations' own ("own" tables, shared ones).
 */
import fixture from '../fixtures/digitalme.json';
import quizzes from '../fixtures/digitalme.quizzes.json';
import { resetAuthCache } from '../netlify/functions/lib/auth';
import type { FnEnv } from '../netlify/functions/lib/env';
import { fakeGateway } from '../netlify/functions/lib/fake';
import { handleAllowance, handleExcerpt, handleGrade, handleQuestions, handleTree } from '../netlify/functions/lib/handlers';

export const ANN = '00000000-0000-4000-8000-0000000000aa';
export const BOB = '00000000-0000-4000-8000-0000000000bb';
export const SAMPLE = fixture.repositories[0].url;
export const SHA = fixture.analyses[0].sha;
/** Analysed by someone, and in nobody's list. */
export const KNOWN = 'https://github.com/acme/tool';
export const WORKER = 'https://udebt-api.example.test';
const APP_KEY = 'app-key';

export const nameOf = (id: string | null): string => (id === ANN ? 'Ann' : id === BOB ? 'Bob' : 'nobody');

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
let issued = 0;
/** A token as Supabase issues it (its signature is not checked here); each one is new. */
export const tokenFor = (id: string): string => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', n: ++issued })}.sig`;

export function subjectOf(authorization: string | null): string | null {
  try {
    return (JSON.parse(Buffer.from((authorization ?? '').split('.')[1], 'base64url').toString()) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}

type Row = Record<string, unknown>;
const OWN = new Set(['my_repositories', 'records', 'quiz_sessions', 'jobs']);

export class FakeHost {
  tables: Record<string, Row[]> = {};
  /** The app's requests, as "METHOD path as Name". */
  sent: string[] = [];
  /** Who each model call was charged to; 'the shared allowance' for a visitor's. */
  charged: string[] = [];
  /** The prompts sent to api.anthropic.com with the browser's own key. */
  ownKey: string[] = [];
  /** Runs once (awaited), when the page's request of this name has been answered and before the page hears it. */
  after: { request: string; run: () => unknown } | null = null;
  /** Auth's answer to a refresh of the stored session. */
  refresh: (() => unknown) | null = null;
  /** Refuse the next request of this name with a 401, as for a token the server no longer takes. */
  refuse: string | null = null;
  /** The functions cannot write records: the page is left to do it. */
  noRecords = false;
  private id = 100;

  constructor(readonly url: string) {
    resetAuthCache();
    const a = fixture.analyses[0];
    this.tables = {
      repositories: [
        { id: 1, ...fixture.repositories[0] },
        { id: 2, url: KNOWN, name: 'tool', license: 'MIT', is_sample: false },
      ],
      analyses: [1, 2].map((repo_id) => ({ id: repo_id, repo_id, sha: a.sha, user_id: null, created_at: '2026-12-01T00:00:00Z', manifest: a.manifest, specs: a.specs })),
      my_repositories: [],
      records: [],
      quiz_sessions: [],
      jobs: [],
    };
  }

  private env(): FnEnv {
    return { supabaseUrl: this.url, anonKey: 'anon-key', fakes: false, fakeRepos: {}, anonModel: true, appKey: APP_KEY };
  }

  /** What `person` keeps, per table, in short. */
  kept(person: string): { repos: unknown[]; records: string[]; sessions: number; jobs: unknown[] } {
    const of = (t: string) => this.tables[t].filter((r) => r.user_id === person);
    return { repos: of('my_repositories').map((r) => r.repo_id), records: of('records').map((r) => `${String(r.unit_id)} ${String(r.verdict)}`), sessions: of('quiz_sessions').length, jobs: of('jobs').map((r) => r.url) };
  }

  asBob(): string[] {
    return this.sent.filter((s) => s.endsWith(' as Bob'));
  }

  /** PostgREST for the calls udebt makes: eq filters, one insert or update, limit, single. */
  private rest(table: string, q: URLSearchParams, who: string | null, init: RequestInit | undefined): Response {
    if (!who) return Response.json({ message: 'permission denied' }, { status: 401 });
    const method = init?.method ?? 'GET';
    const rows = this.tables[table];
    const mine = (r: Row) => (!OWN.has(table) || r.user_id === who) && [...q].every(([k, v]) => !v.startsWith('eq.') || String(r[k]) === v.slice(3));
    const one = (new Headers(init?.headers).get('accept') ?? '').includes('pgrst.object');
    if (method === 'GET') return Response.json(rows.filter(mine).slice(0, Number(q.get('limit') ?? 1000)));
    if (method === 'POST') {
      const body = JSON.parse(String(init?.body)) as Row | Row[];
      const added = (Array.isArray(body) ? body : [body]).map((r) => ({ id: ++this.id, user_id: who, created_at: new Date().toISOString(), ...r }));
      rows.push(...added);
      return Response.json(one ? added[0] : added, { status: 201 });
    }
    if (method === 'PATCH') for (const r of rows.filter(mine)) Object.assign(r, JSON.parse(String(init?.body)));
    return new Response(null, { status: 204 });
  }

  /** What the functions reach with the token they were given. */
  private readonly upstream = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    const h = new Headers(init?.headers);
    const who = subjectOf(h.get('authorization'));
    if (this.noRecords && u.pathname === '/rest/v1/records') return new Response('{}', { status: 500 });
    if (u.pathname.startsWith('/rest/v1/')) return this.rest(u.pathname.slice(9), u.searchParams, who, init);
    if (u.pathname.endsWith('/llm-gateway')) {
      const body = JSON.parse(String(init?.body)) as { check?: boolean } & Parameters<typeof fakeGateway>[0];
      if (!who && h.get('x-hintwise-app-key') !== APP_KEY) return Response.json({ error: 'no session' }, { status: 401 });
      if (body.check) return Response.json({ allowed: true, scope: null, resets_at: null });
      this.charged.push(who ? nameOf(who) : 'the shared allowance');
      return Response.json(fakeGateway(body));
    }
    return new Response('a line of code\n'.repeat(80));
  }) as typeof fetch;

  readonly fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://site');
    const h = new Headers(init?.headers);
    if (u.pathname === '/samples/index.json') return Response.json({ format: 'udebt-samples', version: 1, samples: [{ name: 'digitalme', url: SAMPLE, license: 'MIT', sha: SHA, analysis: 'digitalme.json', quizzes: 'digitalme.quizzes.json' }] });
    if (u.pathname === '/samples/digitalme.json') return Response.json(fixture);
    if (u.pathname === '/samples/digitalme.quizzes.json') return Response.json(quizzes);
    if (u.pathname === '/auth/v1/token') return this.refresh ? Response.json(this.refresh()) : Response.json({ error: 'invalid_grant' }, { status: 400 });
    if (u.hostname === 'api.anthropic.com') {
      const body = JSON.parse(String(init?.body)) as Parameters<typeof fakeGateway>[0];
      this.ownKey.push(body.messages.map((m) => m.content).join('\n'));
      return Response.json({ id: 'm', type: 'message', role: 'assistant', ...fakeGateway(body) });
    }
    const rest = u.pathname.startsWith('/rest/v1/') ? u.pathname.slice(9) : null;
    // The template's own calls (ensure_profile, of the platform's schema) are not the app's.
    if (rest !== null && (h.get('content-profile') ?? h.get('accept-profile')) !== 'app_udebt') return Response.json(null);
    if (rest === null && !u.pathname.startsWith('/api/') && u.origin !== WORKER) return Response.json(null);
    const request = `${init?.method ?? 'GET'} ${rest ?? u.pathname}`;
    const who = subjectOf(h.get('authorization'));
    this.sent.push(`${request} as ${nameOf(who)}`);
    let r: Response;
    if (this.refuse === request) {
      this.refuse = null;
      r = Response.json({ error: 'Your sign-in has expired. Sign in again.' }, { status: 401 });
    } else if (rest !== null) r = this.rest(rest, u.searchParams, who, init);
    else if (u.origin === WORKER) {
      this.tables.jobs.push({ id: ++this.id, user_id: who, url: (JSON.parse(String(init?.body)) as { url: string }).url, sha: null, status: 'running', message: null, created_at: new Date().toISOString(), finished_at: null });
      r = Response.json({ job: this.id, status: 'running' }, { status: 202 });
    } else {
      const handler = { '/api/questions': handleQuestions, '/api/grade': handleGrade, '/api/excerpt': handleExcerpt, '/api/tree': handleTree, '/api/allowance': handleAllowance }[u.pathname];
      r = handler ? await handler(new Request(u, init), { env: this.env(), fetch: this.upstream, open: (repo) => repo === SAMPLE }) : new Response('{}', { status: 404 });
    }
    if (this.after?.request === request) {
      const { run } = this.after;
      this.after = null;
      await run();
    }
    return r;
  }) as typeof fetch;
}
