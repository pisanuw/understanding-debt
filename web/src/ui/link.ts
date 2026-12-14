/**
 * A sign-in link's parameters (`?token_hash=...&type=email&email_hint=...`) leave the address bar
 * as soon as the app starts (TR-udebt-3). The template's mountSignIn takes them out itself, but
 * udebt mounts it only on some screens: signed in, the first screen is the repository list, which
 * has none, so a working token stayed in the address bar and the history until Settings was
 * opened. holdSignInLink reads the link once, at start, and hands it to the next mountSignIn
 * through its `window` option (lib/auth.ts UrlWindow), which offers it as before.
 */
import type { UrlWindow } from '../lib/auth';

const LINK_PARAMS = ['token_hash', 'type', 'email_hint'];

export function holdSignInLink(win: UrlWindow): UrlWindow {
  let held: string | null = null;
  try {
    const url = new URL(win.location.href);
    if (url.searchParams.get('token_hash') && url.searchParams.get('type')) {
      held = url.href;
      for (const k of LINK_PARAMS) url.searchParams.delete(k);
      win.history.replaceState(win.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    /* not a URL: no link to hold */
  }
  return {
    location: {
      get href() {
        return held ?? win.location.href;
      },
    },
    history: {
      get state() {
        return win.history.state;
      },
      // The template's own clean-up once it has read the link. The address bar is clean already, and
      // the URL it passes is the one from start (its hash may be stale), so only let go of the link.
      replaceState: () => {
        held = null;
      },
    },
  };
}
