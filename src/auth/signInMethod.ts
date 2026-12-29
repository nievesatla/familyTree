/**
 * How to run Google or Apple sign-in on this page.
 *
 * Firebase's sign-in goes through a small helper page at
 * https://<authDomain>/__/auth/handler. iPhone Safari keeps each site's
 * storage separate, so when that helper lives on another site than the app
 * (firebaseapp.com while the app is on github.io), a full-page redirect loses
 * its state and Firebase shows "missing initial state". A popup avoids that
 * in Safari, but a site opened from the Home Screen icon has no real popups:
 * iOS opens the popup in a separate browser that can't hand the result back.
 *
 * So: when the helper is on this same site (the app is hosted on Firebase
 * Hosting and authDomain is its own address), a redirect is safe everywhere
 * and is the only thing that works from the Home Screen. Otherwise use a
 * popup, fall back to a redirect only if the browser blocks the popup, and
 * tell Home Screen users to sign in from Safari instead.
 */
export type SignInMethod = 'redirect' | 'popup' | 'unsupported';

export interface SignInEnvironment {
  /** The Firebase authDomain setting, e.g. myproject.firebaseapp.com. */
  authDomain: string | undefined;
  /** The page's own host, e.g. nievesatla.github.io. */
  host: string;
  /** True when opened from an iPhone or iPad Home Screen icon. */
  homeScreenApp: boolean;
}

export function chooseSignInMethod(env: SignInEnvironment): SignInMethod {
  const helperOnThisSite = !!env.authDomain && env.authDomain.toLowerCase() === env.host.toLowerCase();
  if (helperOnThisSite) return 'redirect';
  return env.homeScreenApp ? 'unsupported' : 'popup';
}

/**
 * Whether to show the "Continue with Apple" button. It stays hidden until
 * Apple is set up in Apple Developer and Firebase, because until then the
 * button only leads to an error. Turn it on with VITE_APPLE_SIGN_IN=true
 * (a repo variable for the deployed site, .env.local for local runs).
 */
export function isAppleSignInEnabled(flag: string | undefined): boolean {
  return (flag ?? '').trim().toLowerCase() === 'true';
}

/** True when the page was opened from an iOS Home Screen icon. */
export function isHomeScreenApp(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

export const HOME_SCREEN_MESSAGE =
  'Sign-in doesn’t work from the Home Screen icon yet. Open this page in Safari to sign in.';

/** Plain-language text for the errors people actually hit. */
export function friendlyAuthError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const message = e instanceof Error ? e.message : String(e);
  if (/missing initial state/i.test(message)) {
    return 'Sign-in lost its place partway through, which happens on iPhone when the sign-in page opens in a separate window. Try again from Safari rather than the Home Screen icon.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This web address isn’t on the sign-in allow list yet. In Firebase, add it under Authentication > Settings > Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'This sign-in option isn’t turned on yet. In Firebase, enable it under Authentication > Sign-in method.';
  }
  if (code === 'auth/network-request-failed') return 'Sign-in couldn’t reach the network. Check your connection and try again.';
  return message;
}
