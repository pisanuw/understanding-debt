/**
 * Wires the app for the live site or the preview. Live: Supabase from VITE_SUPABASE_URL and
 * VITE_SUPABASE_ANON_KEY, the functions at /api, the worker at VITE_UDEBT_WORKER_URL, and for a
 * visitor who is not signed in the samples' static JSON in the site (samples/, with their
 * advance quizzes) and a store in this browser. Preview (no Supabase env, as `vite preview` and
 * the Playwright walkthrough build it): the fixture rows the dev server serves at
 * /__udebt/fixture.json (and its samples' advance quizzes at /__udebt/quizzes.json), the fake
 * sign-in, and the functions with their fakes.
 */
import { CODE_MESSAGES, normalizeSignInCode, type AuthClient, type SignInOptions, type UrlWindow } from '../lib/auth';
import { getMode, type LlmMode } from '../model/prefs';
import { getSupabase, hasSupabase, supabaseEnv, type SupabaseEnv } from '../lib/supabase';
import { AdvanceQuizzes, FixtureSamples, LocalStore, StaticSamples, type SampleSource } from '../data/local';
import { MemoryStore } from '../data/memory';
import type { Fixture } from '../data/store';
import { personStore, personTokens } from '../data/person';
import { FakeAuth } from '../fake/auth';
import { allowanceVia, GatewayClient, quizClient, treeVia, type ClientDeps } from '../model/client';
import { HttpWorkerClient, workerUrl } from '../model/worker';
import { App, type AppDeps, type PersonDeps } from './app';
import { holdSignInLink } from './link';

function safeStorage(kind: 'localStorage' | 'sessionStorage'): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window[kind] : undefined;
  } catch {
    return undefined;
  }
}

export const PREVIEW_ENV = { VITE_SUPABASE_URL: 'https://preview.invalid', VITE_SUPABASE_ANON_KEY: 'preview' };

/**
 * The live sign-in panel's options. udebt lays the panel out in place in its cards (styles.css),
 * so a click elsewhere on the page leaves the code box open (TR-udebt-5); and a sign-in link
 * leaves the address bar at start and waits for the next panel (TR-udebt-3, ui/link.ts).
 */
export function liveSignIn(client: AuthClient, win: UrlWindow = window): SignInOptions {
  return { client, inPlace: true, window: holdSignInLink(win) };
}

/** The delete-account function's answer in the preview: deleted. */
export const previewDeleteFetch: typeof fetch = async () => new Response(JSON.stringify({ status: 'deleted' }), { status: 200, headers: { 'content-type': 'application/json' } });

/** The store and advance quizzes of a visitor who is not signed in, over a source of samples. */
export function anonDeps(source: SampleSource, local?: Storage): Pick<AppDeps, 'anon' | 'advance'> {
  const advance = new AdvanceQuizzes(source);
  return { anon: new LocalStore(source, local ?? null), advance: (repoUrl, sha) => advance.for(repoUrl, sha) };
}

export function previewDeps(fixture: Fixture, opts: { doFetch?: typeof fetch; session?: Storage; local?: Storage; quizzes?: unknown[]; anonModel?: boolean } = {}): AppDeps {
  const fake = new FakeAuth(opts.session ?? null);
  const client = fake as unknown as AuthClient;
  const clientDeps: ClientDeps = { getToken: () => fake.token(), fetch: opts.doFetch, anonModel: opts.anonModel ?? false };
  const signIn: SignInOptions = {
    client,
    profileClient: false,
    completeFromUrl: false,
    inPlace: true,
    // "Email code" sends nothing in the preview; any 6-digit code then signs in.
    sendLink: async () => ({ status: 'sent', withCode: true }),
    verifyCode: async (_email, code) => {
      if (!normalizeSignInCode(code)) return { status: 'invalid', message: code.trim() ? CODE_MESSAGES.invalid : CODE_MESSAGES.required };
      await fake.auth.verifyOtp();
      return { status: 'signed-in' };
    },
    // The note that a code is waiting lives with the app's other settings (none: kept nowhere).
    storage: opts.local ?? null,
    deleteOptions: { env: PREVIEW_ENV, fetch: previewDeleteFetch },
  };
  const gateway = new GatewayClient(clientDeps);
  return {
    store: new MemoryStore(fixture, opts.session ?? null),
    auth: client,
    signIn,
    getToken: () => fake.token(),
    quiz: (mode?: LlmMode) => quizClient(clientDeps, mode ?? getMode(opts.local)),
    allowance: allowanceVia(clientDeps),
    excerpt: (repo, sha, ref) => gateway.excerpt(repo, sha, ref),
    tree: treeVia(clientDeps),
    worker: null,
    preview: true,
    anonModel: opts.anonModel ?? false,
    storage: opts.local,
    ...anonDeps(new FixtureSamples(fixture, opts.quizzes ?? []), opts.local),
  };
}

/**
 * The live site's calls for one person: every one carries that person's session or is not sent
 * (data/person.ts). A visitor's (null) carry none, whoever has signed in in another tab since: their
 * model calls stay on the shared allowance, and their store is `anon`, in this browser.
 */
function livePerson(userId: string | null, client: AuthClient, anonModel: boolean): PersonDeps {
  const clientDeps: ClientDeps = userId === null ? { getToken: async () => null, anonModel } : { ...personTokens(userId, client), anonModel };
  const gateway = new GatewayClient(clientDeps);
  return {
    // No session is ever a visitor's (''), so nothing leaves the page through this store.
    store: personStore(userId ?? '', client, supabaseEnv() as SupabaseEnv),
    getToken: clientDeps.getToken,
    quiz: (mode?: LlmMode) => quizClient(clientDeps, mode ?? getMode()),
    allowance: allowanceVia(clientDeps),
    excerpt: (repo, sha, ref) => gateway.excerpt(repo, sha, ref),
    tree: treeVia(clientDeps),
  };
}

export function liveDeps(): AppDeps {
  const client = getSupabase();
  const anonModel = import.meta.env.VITE_UDEBT_ANON_MODEL === '1';
  const forPerson = (userId: string | null) => livePerson(userId, client, anonModel);
  const base = workerUrl();
  return {
    ...forPerson(null),
    forPerson,
    auth: client,
    signIn: liveSignIn(client),
    worker: base ? new HttpWorkerClient(base) : null,
    preview: false,
    anonModel,
    storage: safeStorage('localStorage'),
    ...anonDeps(new StaticSamples('samples/'), safeStorage('localStorage')),
  };
}

export async function boot(root: HTMLElement, doFetch: typeof fetch = (...a) => fetch(...a)): Promise<App> {
  let deps: AppDeps;
  if (hasSupabase()) deps = liveDeps();
  else {
    const res = await doFetch('./__udebt/fixture.json');
    const fixture = (res.ok ? await res.json() : { repositories: [], analyses: [] }) as Fixture;
    const qs = await doFetch('./__udebt/quizzes.json').catch(() => null);
    const quizzes = (qs?.ok ? await qs.json().catch(() => []) : []) as unknown[];
    deps = previewDeps(fixture, { session: safeStorage('sessionStorage'), local: safeStorage('localStorage'), quizzes: Array.isArray(quizzes) ? quizzes : [] });
  }
  const app = new App(root, deps);
  app.start();
  return app;
}
