// @vitest-environment jsdom
/**
 * The page keeps one sign-in client, and its session follows whoever is signed in in this browser.
 * Here the live wiring runs (`boot`, with `liveDeps` and supabase-js over test/fake-host.ts) while
 * another tab signs Ann out and Bob in: the stored session changes, and this page, which still shows
 * Ann, has not heard of it. A press made in Ann's page must reach Ann's account or no account.
 * Nothing here imports the fix, so the same file run over the code before it shows each press
 * landing in Bob's account.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { App } from '../src/ui/app';
import { ANN, BOB, FakeHost, KNOWN, SHA, nameOf, tokenFor } from './fake-host';

const NOT_SENT =
  'This browser could not confirm the sign-in for this account, so the request was not sent. Someone else may have signed in here. Copy any answer you have not saved, then open udebt in a new tab to see which account is signed in before you try again.';
/** The page asks for the session for about a second before it refuses. */
const SOON = { timeout: 8000, interval: 10 };
const NONE = { repos: [], records: [], sessions: 0, jobs: [] };

let host: FakeHost;
let app: App | null = null;
let key = '';
let hosts = 0;

function sessionOf(user: string, seconds = 3600, token = tokenFor(user)) {
  return { access_token: token, token_type: 'bearer', expires_in: seconds, expires_at: Math.floor(Date.now() / 1000) + seconds, refresh_token: `refresh-${nameOf(user)}`, user: { id: user, email: `${nameOf(user).toLowerCase()}@example.com`, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' } };
}
/** The session another tab leaves in the storage every tab of the site reads. */
const store = (s: ReturnType<typeof sessionOf>) => localStorage.setItem(key, JSON.stringify(s));
const bobSignsIn = () => store(sessionOf(BOB));
/** This page hears of the session now stored, as supabase-js tells it when another tab says so. */
async function pageHears(user: string): Promise<void> {
  const { getSupabase } = await import('../src/lib/supabase');
  await (getSupabase().auth as unknown as { _notifyAllSubscribers(e: string, s: unknown, broadcast: boolean): Promise<void> })._notifyAllSubscribers('SIGNED_IN', sessionOf(user), false);
}

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => {
  const e = document.querySelector<T>(sel);
  if (!e) throw new Error(`no ${sel}: ${document.querySelector('main')?.textContent?.slice(0, 300) ?? ''}`);
  return e;
};
const main = () => document.querySelector('main')?.textContent ?? '';
const button = (text: string): HTMLButtonElement => {
  const b = [...document.querySelectorAll('button')].find((e) => e.textContent?.trim() === text && !e.hidden);
  if (!b) throw new Error(`no button ${text}: ${main().slice(0, 300)}`);
  return b;
};
const shows = (text: string | RegExp) => vi.waitFor(() => expect(main()).toMatch(typeof text === 'string' ? new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : text), SOON);

/** The live page at `hash`, opened with `session` in storage. */
async function open(hash: string, session: ReturnType<typeof sessionOf> | null): Promise<void> {
  const url = `https://t${++hosts}.example.test`;
  key = `sb-t${hosts}-auth-token`;
  host = new FakeHost(url);
  vi.stubGlobal('fetch', host.fetch);
  vi.stubEnv('VITE_SUPABASE_URL', url);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('VITE_UDEBT_WORKER_URL', 'https://udebt-api.example.test');
  vi.stubEnv('VITE_UDEBT_ANON_MODEL', '1');
  if (session) store(session);
  window.location.hash = hash;
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  const { boot } = await import('../src/ui/boot');
  app = await boot($('#app'));
}

async function annsPage(hash: string, ready: string | RegExp): Promise<void> {
  await open(hash, sessionOf(ANN));
  await shows(ready);
  expect($('.who .email').textContent).toBe('ann@example.com');
}

const add = (url: string) => {
  $<HTMLInputElement>('#add-url').value = url;
  $('form').dispatchEvent(new Event('submit', { cancelable: true }));
};
/** Starts a one-question sitting of the model's quiz and waits for its question. */
async function modelQuestion(): Promise<void> {
  $<HTMLSelectElement>('#quiz-n').value = '1';
  button('Start').click();
  await vi.waitFor(() => $('.card.question textarea'), SOON);
}
const answerIt = (text = 'It streams the reply.') => {
  $<HTMLTextAreaElement>('.card.question textarea').value = text;
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(async () => {
  app?.stop();
  app = null;
  const { getSupabase } = await import('../src/lib/supabase');
  await getSupabase().auth.stopAutoRefresh();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('one person alone', () => {
  it('control: Ann adds a repository, takes a quiz and starts an analysis, all in her account', async () => {
    localStorage.setItem('hintwise.anthropicKey', 'sk-ann');
    await annsPage('#/add', 'A new analysis');
    add(KNOWN);
    await shows('tool is in your list');
    add('https://github.com/acme/new');
    await shows('Analysing acme/new (running)');
    window.location.hash = '#/r/1/quiz';
    await shows('Written and graded by the model');
    await modelQuestion();
    answerIt();
    button('Check Answer and Grade').click();
    await shows('1 correct (one grading call).');
    window.location.hash = '#/r/1/debt';
    await shows(/debt/i);
    const kept = host.kept(ANN);
    expect(kept).toMatchObject({ repos: [2], sessions: 1, jobs: ['https://github.com/acme/new'] });
    expect(kept.records).toHaveLength(1);
    expect(host.charged).toEqual(['Ann', 'Ann']);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
  }, 30_000);

  it('control: a visitor who is not signed in takes a quiz on the shared allowance and keeps the answers here', async () => {
    await open('#/r/1/quiz', null);
    await shows('Written and graded by the model');
    await modelQuestion();
    answerIt();
    button('Check Answer and Grade').click();
    await shows('1 correct (one grading call).');
    expect(host.charged).toEqual(['the shared allowance', 'the shared allowance']);
    expect(host.sent.filter((s) => !s.endsWith(' as nobody'))).toEqual([]);
    expect(JSON.parse(localStorage.getItem('udebt.local.v1.digitalme') ?? '{}').records).toHaveLength(1);
  }, 30_000);
});

describe('another tab signs Bob in, and Ann\'s page has not heard of it', () => {
  it('adding a repository to my list', async () => {
    await annsPage('#/add', 'A new analysis');
    bobSignsIn();
    add(KNOWN);
    await vi.waitFor(() => expect(main()).toMatch(/is in your list|not sent/), SOON);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.kept(ANN)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
  }, 30_000);

  it('adding a repository, Bob signing in between its requests', async () => {
    await annsPage('#/add', 'A new analysis');
    host.after = { request: 'GET analyses', run: bobSignsIn };
    add(KNOWN);
    await vi.waitFor(() => expect(main()).toMatch(/is in your list|not sent/), SOON);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
  }, 30_000);

  it('an analysis started on the worker, with the own key kept in this browser', async () => {
    localStorage.setItem('hintwise.anthropicKey', 'sk-ann');
    await annsPage('#/add', 'A new analysis');
    host.after = { request: 'GET repositories', run: bobSignsIn };
    add('https://github.com/acme/new');
    await vi.waitFor(() => expect(main()).toMatch(/Analysing|not sent/), SOON);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
  }, 30_000);

  it('questions written by the model: Bob\'s allowance is not charged', async () => {
    await annsPage('#/r/1/quiz', 'Written and graded by the model');
    bobSignsIn();
    button('Start').click();
    await vi.waitFor(() => expect(document.querySelector('.card.question') ?? document.querySelector('p.error')).not.toBeNull(), SOON);
    expect(host.charged).toEqual([]);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
  }, 30_000);

  it('a quiz session kept after the questions are written', async () => {
    await annsPage('#/r/1/quiz', 'Written and graded by the model');
    host.after = { request: 'POST /api/questions', run: bobSignsIn };
    await modelQuestion();
    expect(host.charged).toEqual(['Ann']);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
  }, 30_000);

  it('a sitting graded and recorded; the typed answer stays on the page', async () => {
    await annsPage('#/r/1/quiz', 'Written and graded by the model');
    await modelQuestion();
    answerIt('Typed by Ann.');
    bobSignsIn();
    button('Check Answer and Grade').click();
    await vi.waitFor(() => expect(main()).toMatch(/one grading call|not sent/), SOON);
    expect(host.charged).toEqual(['Ann']);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.kept(ANN).records).toEqual([]);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
    expect($<HTMLTextAreaElement>('.card.question textarea').value).toBe('Typed by Ann.');
    // Ann signs in again in the other tab: the same press then goes through, once, to her account.
    store(sessionOf(ANN));
    button('Check Answer and Grade').click();
    await shows('1 correct (one grading call).');
    expect(host.kept(ANN).records).toHaveLength(1);
    expect(host.asBob()).toEqual([]);
  }, 30_000);

  it('a sitting graded for Ann, Bob signing in before the page reads it back: shown as graded, never as not sent', async () => {
    await annsPage('#/r/1/quiz', 'Written and graded by the model');
    await modelQuestion();
    answerIt();
    host.after = { request: 'POST /api/grade', run: bobSignsIn };
    button('Check Answer and Grade').click();
    await vi.waitFor(() => expect(main()).toMatch(/one grading call|not sent/), SOON);
    expect(host.kept(ANN).records).toHaveLength(1);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain('1 correct (one grading call).');
  }, 30_000);

  it('a sitting graded but left for the page to record, Bob signing in between: both halves are said', async () => {
    await annsPage('#/r/1/quiz', 'Written and graded by the model');
    await modelQuestion();
    answerIt();
    host.noRecords = true;
    host.after = { request: 'POST /api/grade', run: bobSignsIn };
    button('Check Answer and Grade').click();
    await vi.waitFor(() => expect(main()).toMatch(/one grading call|not sent/), SOON);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(`Your answers were graded, but the result was not recorded. ${NOT_SENT}`);
  }, 30_000);

  it('answers marked by the person and saved by the page; pressing again saves them once', async () => {
    localStorage.setItem('hintwise.llmMode', 'off');
    await annsPage('#/r/1/quiz', 'Questions written in advance');
    $<HTMLSelectElement>('#quiz-n').value = '1';
    button('Start').click();
    await vi.waitFor(() => $('.card.question textarea'), SOON);
    answerIt();
    button('Check Answer').click();
    bobSignsIn();
    button('Correct').click();
    await vi.waitFor(() => expect(main()).toMatch(/Recorded1|not sent/), SOON);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.kept(ANN)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
    store(sessionOf(ANN));
    button('Correct').click();
    await shows('Recorded1 correct');
    expect(host.kept(ANN).records).toHaveLength(1);
  }, 30_000);

  it('answers from before signing in, copied into "my account", which the offer names', async () => {
    const r = (id: number) => ({ id, repo_id: 1, sha: SHA, unit_id: 'chat-flow', ts: `2026-12-01T0${id}:00:00.000Z`, level: 1, verdict: 'correct', confidence: 2, type: 'self-checked', source: 'advance', question: 'Q?', data: {} });
    localStorage.setItem('udebt.local.v1.digitalme', JSON.stringify({ records: [r(1), r(2)], decided: 0 }));
    await annsPage('#/', 'Answers from before you signed in');
    bobSignsIn();
    button('Copy into my account').click();
    await vi.waitFor(() => expect(`${main()} ${document.querySelector('#toast')?.textContent ?? ''}`).toMatch(/Copied 2|Not copied/), SOON);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.kept(ANN)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(`Not copied: ${NOT_SENT} Your answers are still in this browser.`);
    expect(main()).toContain('They go to the account of ann@example.com.');
    expect(JSON.parse(localStorage.getItem('udebt.local.v1.digitalme') ?? '{}').decided).toBe(0);
  }, 30_000);

  it('Bob\'s answers are not read into Ann\'s page', async () => {
    await annsPage('#/', 'digitalme');
    app?.forget();
    host.tables.records.push({ id: 1, user_id: BOB, repo_id: 1, sha: SHA, unit_id: 'chat-flow', ts: '2026-12-01T00:00:00.000Z', level: 1, verdict: 'wrong', confidence: 3, type: 'quiz', source: 'quiz', question: 'Asked of Bob?', data: {} });
    bobSignsIn();
    window.location.hash = '#/r/1/u/chat-flow';
    await vi.waitFor(() => expect(main()).toMatch(/Your answers on this unit|not sent/), SOON);
    expect(main()).not.toContain('Asked of Bob?');
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
  }, 30_000);
});

describe('the session changes while a call asks for its token', () => {
  it.each([
    ['adding a repository', '#/add', 'A new analysis', () => add(KNOWN)],
    ['the model\'s questions', '#/r/1/quiz', 'Written and graded by the model', () => button('Start').click()],
  ])('%s: supabase-js refreshes Ann\'s last minute of token, and Bob signs in meanwhile', async (_what, hash, ready, press) => {
    await annsPage(hash, ready);
    store(sessionOf(ANN, 60));
    let refreshes = 0;
    host.refresh = () => {
      refreshes += 1;
      bobSignsIn();
      return sessionOf(ANN);
    };
    press();
    await vi.waitFor(() => expect(main()).toMatch(/is in your list|\[1\/|not sent/), SOON);
    expect(refreshes).toBe(1);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.charged).toEqual([]);
    expect(host.asBob()).toEqual([]);
  }, 30_000);

  it('a call the server refused is not sent again with Bob\'s token', async () => {
    await annsPage('#/r/1/quiz', 'Written and graded by the model');
    host.refresh = () => sessionOf(BOB);
    host.refuse = 'POST /api/questions';
    host.after = { request: 'POST /api/questions', run: bobSignsIn };
    button('Start').click();
    await vi.waitFor(() => expect(host.asBob().length > 0 || main().includes('not sent')).toBe(true), SOON);
    expect(host.charged).toEqual([]);
    expect(host.asBob()).toEqual([]);
    expect(main()).toContain(NOT_SENT);
  }, 30_000);

  it('a stored session that names Ann and holds Bob\'s token is not used', async () => {
    await annsPage('#/add', 'A new analysis');
    store(sessionOf(ANN, 3600, tokenFor(BOB)));
    add(KNOWN);
    await vi.waitFor(() => expect(main()).toMatch(/is in your list|not sent/), SOON);
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.asBob()).toEqual([]);
  }, 30_000);
});

describe('the page hears of Bob while a sitting of Ann\'s is under way', () => {
  it('what Ann marked is not saved in Bob\'s account by the screen still drawn for her', async () => {
    localStorage.setItem('hintwise.llmMode', 'off');
    await annsPage('#/r/1/quiz', 'Questions written in advance');
    $<HTMLSelectElement>('#quiz-n').value = '1';
    button('Start').click();
    await vi.waitFor(() => $('.card.question textarea'), SOON);
    answerIt();
    button('Check Answer').click();
    const correct = button('Correct');
    bobSignsIn();
    await pageHears(BOB);
    correct.click();
    await vi.waitFor(() => expect($('.who .email').textContent).toBe('bob@example.com'), SOON);
    await shows('Repositories');
    await new Promise((r) => setTimeout(r, 1500));
    expect(host.kept(BOB)).toEqual(NONE);
    expect(host.kept(ANN)).toEqual(NONE);
  }, 30_000);

  it('Ann\'s grading ends after Bob opened the same repository: his page keeps his own debt index', async () => {
    await annsPage('#/r/1/quiz', 'Written and graded by the model');
    await modelQuestion();
    answerIt();
    let answered = () => {};
    host.after = { request: 'POST /api/grade', run: () => new Promise<void>((r) => (answered = r)) };
    button('Check Answer and Grade').click();
    await vi.waitFor(() => expect(host.kept(ANN).records).toHaveLength(1), SOON);
    bobSignsIn();
    await pageHears(BOB);
    await shows('Pick one to read its specs');
    window.location.hash = '#/r/1';
    await shows('Architecture tour');
    expect($('[data-testid=debt-index]').textContent).toBe('100.0');
    answered();
    await new Promise((r) => setTimeout(r, 2500)); // Ann's page would ask for her session for about two seconds
    expect($('[data-testid=debt-index]').textContent).toBe('100.0');
    expect(host.kept(ANN).records).toHaveLength(1);
    expect(host.kept(BOB)).toEqual(NONE);
  }, 30_000);

  it('a screen drawn for Ann is not put up once the page is Bob\'s', async () => {
    await annsPage('#/r/1', 'Architecture tour');
    const drawing = app?.render();
    if (app) app.user = sessionOf(BOB).user;
    $('main').textContent = 'as it was';
    await drawing;
    expect(main()).toBe('as it was');
  }, 30_000);

  it('what was read for Ann is not shown to Bob', async () => {
    await annsPage('#/', 'digitalme');
    app?.forget();
    host.tables.records.push({ id: 1, user_id: ANN, repo_id: 1, sha: SHA, unit_id: 'chat-flow', ts: '2026-12-01T00:00:00.000Z', level: 1, verdict: 'wrong', confidence: 3, type: 'quiz', source: 'quiz', question: 'Asked of Ann?', data: {} });
    let heard: Promise<void> | null = null;
    host.after = { request: 'GET records', run: () => { bobSignsIn(); heard = pageHears(BOB); } };
    const read = app?.repoView(1);
    await read;
    await heard;
    window.location.hash = '#/r/1/u/chat-flow';
    await shows('Your answers on this unit');
    expect($('.who .email').textContent).toBe('bob@example.com');
    expect(main()).not.toContain('Asked of Ann?');
  }, 30_000);
});

describe('a visitor\'s page, and Bob signs in in another tab', () => {
  it('the visitor\'s quiz stays on the shared allowance', async () => {
    await open('#/r/1/quiz', null);
    await shows('Written and graded by the model');
    bobSignsIn();
    await modelQuestion();
    expect(host.charged).toEqual(['the shared allowance']);
    expect(host.asBob()).toEqual([]);
    expect(host.sent).toContain('POST /api/questions as nobody');
  }, 30_000);
});
