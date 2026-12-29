import {
  GoogleAuthProvider,
  OAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type AuthProvider as FirebaseProvider,
} from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { firestoreBackend } from '../data/firestoreBackend';
import { useCurrentTestUser } from '../data/localBackend';
import { firebaseAuth, isTestMode } from '../firebase';
import type { AppUser, UserProfile } from '../lib/types';
import { HOME_SCREEN_MESSAGE, chooseSignInMethod, friendlyAuthError, isHomeScreenApp } from './signInMethod';

interface AuthState {
  user: AppUser | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Real sign-in with Firebase Auth (Google and Apple). */
function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(firebaseAuth(), async (u) => {
        const appUser = u ? { uid: u.uid, displayName: u.displayName, photoURL: u.photoURL } : null;
        setUser(appUser);
        setProfile(null);
        if (appUser) {
          try {
            setProfile(await firestoreBackend.ensureUserProfile(appUser));
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          }
        }
        setLoading(false);
      }),
    [],
  );

  // Finish a redirect sign-in, and show its error if it failed.
  useEffect(() => {
    getRedirectResult(firebaseAuth()).catch((e) => setError(friendlyAuthError(e)));
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      setError(friendlyAuthError(e));
    }
  };

  const signInWith = (provider: FirebaseProvider) =>
    run(async () => {
      const auth = firebaseAuth();
      const method = chooseSignInMethod({
        authDomain: auth.app.options.authDomain,
        host: window.location.host,
        homeScreenApp: isHomeScreenApp(),
      });
      if (method === 'unsupported') throw new Error(HOME_SCREEN_MESSAGE);
      if (method === 'redirect') return signInWithRedirect(auth, provider);
      try {
        await signInWithPopup(auth, provider);
      } catch (e) {
        // Only fall back to a full-page redirect when the browser blocked the popup.
        if ((e as { code?: string }).code === 'auth/popup-blocked') return signInWithRedirect(auth, provider);
        throw e;
      }
    });

  const value: AuthState = {
    user,
    profile,
    loading,
    error,
    signInWithGoogle: () => signInWith(new GoogleAuthProvider()),
    signInWithApple: () => {
      const provider = new OAuthProvider('apple.com');
      provider.addScope('email');
      provider.addScope('name');
      return signInWith(provider);
    },
    signOut: () =>
      run(async () => {
        await fbSignOut(firebaseAuth());
      }),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Test mode: no sign-in. You are whichever demo user is picked in the top bar. */
function TestAuthProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useCurrentTestUser();
  const noop = async () => {};
  const value: AuthState = {
    user,
    profile,
    loading: false,
    error: null,
    signInWithGoogle: noop,
    signInWithApple: noop,
    signOut: noop,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return isTestMode ? <TestAuthProvider>{children}</TestAuthProvider> : <FirebaseAuthProvider>{children}</FirebaseAuthProvider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
