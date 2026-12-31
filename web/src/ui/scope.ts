/**
 * What the page may do for one person: their store, their calls and what was read for them. A
 * screen takes the scope it was drawn for (`app.scope`) and keeps it for everything pressed on it,
 * so a sitting begun by Ann is graded and recorded as Ann's or not at all, even when the page has
 * since heard that Bob signed in and is about to draw his screen over hers. The scope of a person
 * is replaced when the page's person changes, and what it had read goes with it.
 */
import { repoScores } from '../core/repo-scores';
import type { EvidenceRow } from '../core/quiz';
import { pickAnalysis } from '../core/specs';
import type { UdebtStore } from '../data/store';
import type { AllowanceAnswer, QuizClient } from '../model/client';
import { getByokKey, getMode, type LlmMode } from '../model/prefs';
import { TreeCache } from '../model/tree';
import type { AppDeps, PersonDeps, RepoView } from './app';

export class Scope {
  private readonly cache = new Map<number, RepoView>();
  /** This person's calls (`deps.forPerson`), or the app's own where one person is all there is (the preview). */
  readonly calls: PersonDeps;
  /** Directory listings for units that name only directories, kept for this page session (model/tree.ts). */
  readonly trees: TreeCache | null;

  /** `userId`: the signed-in person, or null for a visitor who is not signed in. */
  constructor(
    readonly userId: string | null,
    private readonly deps: AppDeps,
  ) {
    this.calls = deps.forPerson?.(userId) ?? deps;
    this.trees = this.calls.tree ? new TreeCache(this.calls.tree) : null;
  }

  /** The store in use: the server's when signed in, else this browser's (the samples). */
  get store(): UdebtStore {
    return this.userId !== null || !this.deps.anon ? this.calls.store : this.deps.anon;
  }

  /**
   * The mode quizzes run in now ('off': no model, the questions written in advance). Signed in
   * and not chosen: the HintWise key. Not signed in: their own key if they chose it and saved
   * one; the HintWise key (the shared allowance) if they did not choose otherwise and it is on.
   */
  mode(): LlmMode {
    const { storage, anon, anonModel } = this.deps;
    if (this.userId !== null) return getMode(storage, 'gateway');
    if (!anon) return getMode(storage);
    const m = getMode(storage, anonModel ? 'gateway' : 'off');
    if (m === 'byok') return getByokKey(storage) ? 'byok' : 'off';
    return m === 'gateway' && anonModel ? 'gateway' : 'off';
  }

  /**
   * The quiz client for the mode in use (mode()), or null with no model: signed in, the person's
   * mode; not signed in, their own key when they saved one, the HintWise key on the shared
   * allowance when that is on, else none (the questions written in advance).
   */
  quiz(): QuizClient | null {
    const m = this.mode();
    if (this.userId !== null || !this.deps.anon) return this.calls.quiz(m);
    return m === 'off' ? null : this.calls.quiz(m);
  }

  /**
   * The signed-in person's HintWise allowance (the gateway's check mode, no model call),
   * 'signed-out' when the gateway refused the session, or null when it does not apply (not signed
   * in, not on the HintWise key) or could not be read: the cap still shows on the call itself then.
   */
  allowance(): Promise<AllowanceAnswer | null> {
    if ((this.userId === null && !this.deps.anonModel) || this.mode() !== 'gateway' || !this.calls.allowance) return Promise.resolve(null);
    return this.calls.allowance().catch(() => null);
  }

  /** A repository with its analysis, the person's records and scores (cached until `forget`). */
  async repoView(id: number): Promise<RepoView | null> {
    const hit = this.cache.get(id);
    if (hit) return hit;
    const store = this.store;
    const { repos } = await store.repositories();
    const repo = repos.find((r) => r.id === id) ?? null;
    if (!repo) return null;
    const [analyses, records] = await Promise.all([store.analyses(id), store.records(id)]);
    const analysis = pickAnalysis(analyses, this.userId);
    const view: RepoView = { repo, analysis, analyses, records, scores: analysis ? repoScores(analysis, records) : null };
    this.cache.set(id, view);
    return view;
  }

  /** Recomputes a cached repository after new records. */
  refresh(view: RepoView, records: EvidenceRow[]): RepoView {
    const next = { ...view, records, scores: view.analysis ? repoScores(view.analysis, records) : null };
    this.cache.set(view.repo.id, next);
    return next;
  }

  forget(id?: number): void {
    if (id === undefined) this.cache.clear();
    else this.cache.delete(id);
  }
}
