/**
 * The app shell: the header, the hash router and the per-repository cache. Screens are plain
 * functions that build DOM (screens/*.ts); everything they need comes through `AppDeps`, so
 * the live site (Supabase, the gateway functions, the worker on Render) and the preview
 * (fixture rows, a fake sign-in, the functions' fakes) run the same screens.
 *
 * Signed in, the store is the server's (`deps.store`); not signed in, it is the browser's
 * (`deps.anon`, data/local.ts: the samples' static JSON and answers kept in localStorage), and
 * quizzes run on the visitor's own key or, without one, from the questions written in advance,
 * self-checked. Nothing a visitor who is not signed in does calls the gateway or writes to
 * Supabase; at sign-in the page offers once to copy their answers into the account.
 */
import type { User } from '@supabase/supabase-js';
import type { AdvanceFile } from '../core/advance';
import type { Excerpt, ExcerptRef } from '../core/excerpts';
import type { RepoScores } from '../core/repo-scores';
import type { EvidenceRow } from '../core/quiz';
import type { Analysis, Repository } from '../core/specs';
import type { LocalStore } from '../data/local';
import type { UdebtStore } from '../data/store';
import { onAuth, type AuthClient, type SignInOptions } from '../lib/auth';
import type { LlmMode } from '../model/prefs';
import type { AllowanceAnswer, QuizClient } from '../model/client';
import type { TreeCache, TreeFetch } from '../model/tree';
import type { WorkerClient } from '../model/worker';
import { clear, h } from './dom';
import { Scope } from './scope';
import { addScreen } from './screens/add';
import { homeScreen } from './screens/home';
import { offerCard } from './screens/offer';
import { repoScreen } from './screens/repo';
import { reposScreen } from './screens/repos';
import { settingsScreen } from './screens/settings';
import { signinScreen } from './screens/signin';

export interface AppDeps {
  /** The signed-in person's store (Supabase live, fixture rows in the preview). */
  store: UdebtStore;
  /** A visitor's store while not signed in: the samples, answers in this browser. Without it every screen asks to sign in. */
  anon?: LocalStore;
  /** The questions written in advance for a repository at a commit (the samples' files), or null. */
  advance?: (repoUrl: string, sha: string) => Promise<AdvanceFile | null>;
  auth: AuthClient;
  signIn: SignInOptions;
  getToken: () => Promise<string | null>;
  /** The quiz client for the person's current mode, or null when model features are off. */
  quiz: (mode?: LlmMode) => QuizClient | null;
  /** The signed-in person's HintWise allowance, through /api/allowance (no model call). */
  allowance?: () => Promise<AllowanceAnswer | null>;
  /** Visitors who are not signed in may use the HintWise key, sharing one allowance (VITE_UDEBT_ANON_MODEL=1). */
  anonModel?: boolean;
  /** A line range of a file at a commit, through /api/excerpt (no model call). */
  excerpt: (repoUrl: string, sha: string, ref: ExcerptRef) => Promise<Excerpt>;
  /** The top files under directories at a commit, through /api/tree (the tree fallback; none: no fallback). */
  tree?: TreeFetch;
  worker: WorkerClient | null;
  preview: boolean;
  storage?: Storage;
  /**
   * The calls that carry a person's sign-in, each sent with that person's session or not at all
   * (data/person.ts); null: a visitor who is not signed in, whose calls carry none. Without it (the
   * preview, one fake person) the ones above serve everybody.
   */
  forPerson?: (userId: string | null) => PersonDeps;
}

/** What is made for one person: every call that carries their session. */
export type PersonDeps = Pick<AppDeps, 'store' | 'getToken' | 'quiz' | 'allowance' | 'excerpt' | 'tree'>;

export interface RepoView {
  repo: Repository;
  analysis: Analysis | null;
  analyses: Analysis[];
  records: EvidenceRow[];
  scores: RepoScores | null;
}

export type RepoTab = 'specs' | 'quiz' | 'review' | 'debt';

export type Route =
  | { name: 'repos' }
  | { name: 'repo'; id: number; tab: RepoTab }
  | { name: 'unit'; id: number; unit: string }
  | { name: 'settings' }
  | { name: 'signin' }
  | { name: 'add' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'settings') return { name: 'settings' };
  if (parts[0] === 'signin') return { name: 'signin' };
  if (parts[0] === 'add') return { name: 'add' };
  if (parts[0] === 'r' && /^\d+$/.test(parts[1] ?? '')) {
    const id = Number(parts[1]);
    if (parts[2] === 'u' && parts[3]) return { name: 'unit', id, unit: decodeURIComponent(parts.slice(3).join('/')) };
    if (parts[2] === 'quiz' || parts[2] === 'review' || parts[2] === 'debt') return { name: 'repo', id, tab: parts[2] };
    return { name: 'repo', id, tab: 'specs' };
  }
  return { name: 'repos' };
}

export function repoHref(id: number, tab: RepoTab = 'specs'): string {
  return tab === 'specs' ? `#/r/${id}` : `#/r/${id}/${tab}`;
}

export function unitHref(id: number, unit: string): string {
  return `#/r/${id}/u/${encodeURIComponent(unit)}`;
}

export class App {
  user: User | null = null;
  private current: Scope | null = null;
  private readonly main: HTMLElement;
  private readonly who: HTMLElement;
  private renderSeq = 0;
  private stopAuth: (() => void) | null = null;
  /** The quiz unit the next quiz screen preselects (set by "Quiz this unit"). */
  quizUnit: string | null = null;
  /** What the current screen asked to undo when it is replaced (a sign-in panel's subscription). */
  private leaving: (() => void)[] = [];
  /** The same for the screen being built. */
  private building: (() => void)[] = [];
  /** Whether the first sign-in state (the session restored at load) has arrived. */
  private authKnown = false;

  constructor(
    readonly root: HTMLElement,
    readonly deps: AppDeps,
    readonly win: Window = window,
  ) {
    this.who = h('nav', { class: 'who', 'aria-label': 'Account' });
    const top = h('header', { class: 'top' }, h('div', { class: 'wrap' }, h('a', { class: 'brand', href: '#/' }, h('strong', null, 'udebt'), h('span', null, 'understanding debt')), this.who));
    this.main = h('main', { class: 'wrap', id: 'main' });
    clear(root).append(top, this.main);
    if (deps.preview) root.prepend(h('p', { class: 'preview-banner' }, 'Preview: fixture data and fake sign-in, gateway and GitHub; nothing leaves this tab.'));
  }

  start(): void {
    this.win.addEventListener('hashchange', () => void this.render());
    this.stopAuth = onAuth((user) => {
      const before = this.user;
      const changed = (user?.id ?? null) !== (before?.id ?? null);
      const first = !this.authKnown;
      this.authKnown = true;
      this.user = user;
      // The same person with a new token (TOKEN_REFRESHED, about hourly, or after a refused call):
      // nothing to draw again, and drawing would throw away a sitting in progress.
      if (!changed && !first) return;
      if (changed && !first && this.deps.anon) {
        // Repository ids differ between the browser's samples and the signed-in store: signing in
        // or out starts again from the list (a repository page, the sign-in page, or any page on
        // signing out).
        const r = parseRoute(this.win.location.hash);
        if ((before && !user) || r.name === 'repo' || r.name === 'unit' || r.name === 'signin') {
          if (this.win.location.hash !== '#/') {
            this.win.location.hash = '#/';
            return;
          }
        }
      }
      void this.render();
    }, this.deps.auth);
  }

  /** What the page may do for the person it now shows (scope.ts); a new one when that person changes. */
  get scope(): Scope {
    const id = this.user?.id ?? null;
    if (this.current?.userId !== id) this.current = new Scope(id, this.deps);
    return this.current as Scope;
  }

  /** The store in use: the server's when signed in, else this browser's (the samples). */
  get store(): UdebtStore {
    return this.scope.store;
  }

  get trees(): TreeCache | null {
    return this.scope.trees;
  }

  /** True while a visitor uses udebt without signing in. */
  get anonymous(): boolean {
    return !this.user && !!this.deps.anon;
  }

  /** True when visitors who are not signed in may use the HintWise key (one shared allowance; VITE_UDEBT_ANON_MODEL). */
  get anonModel(): boolean {
    return !!this.deps.anonModel;
  }

  /** The quiz client for the mode in use (scope.ts), or null with no model. */
  quiz(): QuizClient | null {
    return this.scope.quiz();
  }

  /** The mode quizzes run in now (scope.ts). */
  mode(): LlmMode {
    return this.scope.mode();
  }

  /** Signs out of this app only (scope local, as the Sign out button does), then opens sign-in. */
  async signInAgain(): Promise<void> {
    await this.deps.auth.auth.signOut({ scope: 'local' }).catch(() => undefined);
    window.location.hash = '#/signin';
  }

  /** The questions written in advance for this repository's analysis, or null. */
  advanceFor(v: RepoView): Promise<AdvanceFile | null> {
    return v.analysis && this.deps.advance ? this.deps.advance(v.repo.url, v.analysis.sha).catch(() => null) : Promise.resolve(null);
  }

  stop(): void {
    this.stopAuth?.();
  }

  /** Runs `fn` when the screen drawn now is replaced. */
  onLeave(fn: () => void): void {
    this.building.push(fn);
  }

  go(hash: string): void {
    if (this.win.location.hash === hash) void this.render();
    else this.win.location.hash = hash;
  }

  private header(): void {
    clear(this.who);
    if (this.user) this.who.append(h('span', { class: 'email' }, this.user.email ?? ''), h('a', { href: '#/' }, 'Repositories'), h('a', { href: '#/settings' }, 'Settings'));
    else if (this.deps.anon) this.who.append(h('a', { href: '#/' }, 'Samples'), h('a', { href: '#/settings' }, 'Settings'), h('a', { href: '#/signin', class: 'signin-link' }, 'Sign in'));
  }

  /** The last screen counted for analytics: its name and tab, never a repository id or unit. */
  private counted = '';

  /**
   * Counts a change of screen for HintWise's first-party analytics (public/hw-events.js, loaded
   * by index.html). The page's path is always '/', since udebt routes in the hash, which the
   * script never sends; this sends the screen's name (and a repository's tab) instead. It runs
   * before render()'s try, so anything the script (or a replaced window.hintwise) throws is
   * swallowed here: analytics never stops a screen from drawing.
   */
  private countScreen(route: Route): void {
    const key = route.name === 'repo' ? `repo:${route.tab}` : route.name;
    if (key === this.counted) return;
    this.counted = key;
    try {
      const hw = (this.win as Window & { hintwise?: { track?: (name: string, props?: Record<string, string>) => void } }).hintwise;
      hw?.track?.('screen', route.name === 'repo' ? { name: route.name, tab: route.tab } : { name: route.name });
    } catch {
      /* analytics is best effort */
    }
  }

  /** Draws the screen for the current address; a slower earlier draw never replaces a newer one. */
  async render(): Promise<void> {
    const seq = ++this.renderSeq;
    const { scope } = this;
    const mine: (() => void)[] = [];
    this.building = mine;
    this.header();
    const route = parseRoute(this.win.location.hash);
    this.countScreen(route);
    let screen: HTMLElement;
    try {
      if (!this.user && !this.deps.anon) screen = signinScreen(this);
      else if (route.name === 'signin') screen = this.user ? await reposScreen(this) : signinScreen(this);
      else if (route.name === 'settings') screen = settingsScreen(this);
      else if (route.name === 'add') screen = await addScreen(this);
      else if (route.name === 'repo' || route.name === 'unit') screen = await repoScreen(this, route);
      else screen = this.user ? await reposScreen(this) : await homeScreen(this);
      if (this.user && this.deps.anon) {
        const offer = await offerCard(this);
        if (offer) screen.prepend(offer);
      }
    } catch (e) {
      screen = h('section', null, h('h1', null, 'Something went wrong'), h('p', { class: 'error' }, e instanceof Error ? e.message : String(e)), h('p', null, h('a', { href: '#/' }, 'Back to the repositories')));
    }
    // Drawn for a person the page no longer shows: their change has asked for a drawing of its own.
    if (seq !== this.renderSeq || scope !== this.scope) {
      for (const fn of mine) fn();
      return;
    }
    for (const fn of this.leaving.splice(0)) fn();
    this.leaving = mine;
    clear(this.main).append(screen);
    this.root.ownerDocument.title = screen.dataset.title ? `${screen.dataset.title} · udebt` : 'udebt';
  }

  /** A repository with its analysis, the person's records and scores (cached until `forget`). */
  repoView(id: number): Promise<RepoView | null> {
    return this.scope.repoView(id);
  }

  forget(id?: number): void {
    this.scope.forget(id);
  }
}
