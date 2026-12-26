import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { firestoreBackend } from '../data/firestoreBackend';
import { useCurrentTestUser } from '../data/localBackend';
import { firebaseAuth, isTestMode } from '../firebase';
import type { AppUser, UserProfile } from '../lib/types';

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

  useEffect(() => {
    let unsub = () => {};
    import('firebase/auth').then(({ onAuthStateChanged }) => {
      unsub = onAuthStateChanged(firebaseAuth(), async (u) => {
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
      });
    });
    return () => unsub();
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const value: AuthState = {
    user,
    profile,
    loading,
    error,
    signInWithGoogle: () =>
      run(async () => {
        const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
        await signInWithPopup(firebaseAuth(), new GoogleAuthProvider());
      }),
    signInWithApple: () =>
      run(async () => {
        const { OAuthProvider, signInWithPopup } = await import('firebase/auth');
        const provider = new OAuthProvider('apple.com');
        provider.addScope('email');
        provider.addScope('name');
        await signInWithPopup(firebaseAuth(), provider);
      }),
    signOut: () =>
      run(async () => {
        const { signOut } = await import('firebase/auth');
        await signOut(firebaseAuth());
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
