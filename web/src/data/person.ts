/**
 * Each call sent with its own person's session. The page has one sign-in client (lib/supabase.ts),
 * whose session follows whoever is signed in in this browser: another tab can sign Ann out and Bob
 * in. A call made for Ann and sent after that would carry Bob's token, and the database, the
 * functions and the analysis service act for whoever a token names; row level security cannot tell.
 * So everything the page sends for a signed-in person takes its token from here, where a token is
 * given only while the session is that person's; otherwise the call is not made and fails with
 * SESSION_MOVED. What is checked is the session `getSession()` answered with, whose own token is
 * then sent: the call may first refresh a token about to run out, and someone may sign in meanwhile.
 *
 * The store is held twice: `waitForSession` before each call, and `pinnedClient` again as each of
 * the call's requests is sent.
 */
import { createClient, type Session } from '@supabase/supabase-js';
import type { AuthClient } from '../lib/auth';
import { APP_SCHEMA, type SupabaseEnv } from '../lib/supabase';
import type { ClientDeps } from '../model/client';
import { SESSION_MOVED, type UdebtStore } from './store';
import { SupabaseStore, type TableClient } from './supabase-store';

/** The session this tab holds now: whose it is, and its token. */
export interface SessionNow {
  readonly userId: string;
  readonly token: string;
}

type ReadSession = () => Promise<SessionNow | null>;

/**
 * Whom a token is for: the `sub` of its payload, or null when it cannot be read. The signature is
 * not checked (the server checks it); this only tells whom the server would take the request to be from.
 */
export function tokenSubject(token: string): string | null {
  try {
    const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown } | null;
    return typeof claims?.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
}

/** Whether `s` is this person's: the session names them, and its token is theirs too. */
export const isTheirs = (s: SessionNow | null, personId: string): s is SessionNow => s?.userId === personId && tokenSubject(s.token) === personId;

const now = (s: Session | null | undefined): SessionNow | null => (s ? { userId: s.user.id, token: s.access_token } : null);

/** The session of the page's sign-in client, which is asked for nothing else. */
export function sessionOf(client: AuthClient): ReadSession {
  return async () => now((await client.auth.getSession()).data.session);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * This person's token, or a SESSION_MOVED failure. A tab can hear of a sign-in before its client
 * has the token, so it asks up to `tries` times, `pauseMs` apart, before it gives up.
 */
export async function tokenOf(personId: string, session: ReadSession, pause: (ms: number) => Promise<void> = sleep, tries = 20, pauseMs = 50): Promise<string> {
  for (let i = 0; i < tries; i += 1) {
    if (i > 0) await pause(pauseMs);
    const s = await session().catch(() => null);
    if (isTheirs(s, personId)) return s.token;
  }
  throw new Error(SESSION_MOVED);
}

/** A Data API client that sends a request only with this person's token. `fetchImpl` is for tests. */
export function pinnedClient(env: SupabaseEnv, personId: string, session: ReadSession, fetchImpl?: typeof fetch): TableClient {
  return createClient(env.url, env.anonKey, {
    db: { schema: APP_SCHEMA },
    accessToken: async () => {
      const s = await session().catch(() => null);
      // An AbortError, because supabase-js tries a read again for seconds after any other error.
      if (!isTheirs(s, personId)) throw new DOMException(SESSION_MOVED, 'AbortError');
      return s.token;
    },
    ...(fetchImpl ? { global: { fetch: fetchImpl } } : {}),
  }) as unknown as TableClient;
}

/** `store`, with each call made only once this tab's session is this person's (`tokenOf`). */
export function waitForSession<T extends object>(store: T, personId: string, session: ReadSession, pause?: (ms: number) => Promise<void>): T {
  return new Proxy(store, {
    get(target, k) {
      const f = (target as Record<string | symbol, unknown>)[k];
      if (typeof f !== 'function') return f;
      return async (...a: unknown[]) => {
        await tokenOf(personId, session, pause);
        return (f as (...x: unknown[]) => unknown).apply(target, a);
      };
    },
  });
}

/** This person's store over their own Data API client. */
export function personStore(personId: string, client: AuthClient, env: SupabaseEnv, fetchImpl?: typeof fetch): UdebtStore {
  const session = sessionOf(client);
  let own: TableClient | null = null;
  // Made at the first request, which `waitForSession` has let through: supabase-js asks for a token as soon as a client is made.
  const lazy: TableClient = { from: (table) => (own ??= pinnedClient(env, personId, session, fetchImpl)).from(table) };
  return waitForSession(new SupabaseStore(lazy), personId, session);
}

/**
 * The tokens of this person's function and analysis calls (model/client.ts, model/worker.ts). After
 * a 401 the session is refreshed only while it is theirs, and the new token is given only when it
 * is theirs too; null when there is no session left, as before.
 */
export function personTokens(personId: string, client: AuthClient): Required<Pick<ClientDeps, 'getToken' | 'refreshToken'>> {
  const session = sessionOf(client);
  /** The session when it is this person's, null when there is none; another person's is a SESSION_MOVED failure. */
  const theirs = (s: SessionNow | null): SessionNow | null => {
    if (s && !isTheirs(s, personId)) throw new Error(SESSION_MOVED);
    return s;
  };
  return {
    getToken: () => tokenOf(personId, session),
    refreshToken: async () => {
      if (!theirs(await session())) return null;
      const { data, error } = await client.auth.refreshSession();
      // Someone may have signed in during the refresh, which supabase-js then answers with an error.
      if (error) return theirs(await session()) && null;
      return theirs(now(data.session))?.token ?? null;
    },
  };
}

