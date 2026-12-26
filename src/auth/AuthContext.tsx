import {
  GoogleAuthProvider,
  OAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ensureUserProfile } from '../data/api';
import { firebaseAuth } from '../firebase';
import type { UserProfile } from '../lib/types';

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(firebaseAuth(), async (u) => {
        setUser(u);
        setProfile(null);
        if (u) {
          try {
            setProfile(await ensureUserProfile(u));
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          }
        }
        setLoading(false);
      }),
    [],
  );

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
    signInWithGoogle: () => run(() => signInWithPopup(firebaseAuth(), new GoogleAuthProvider())),
    signInWithApple: () =>
      run(() => {
        const provider = new OAuthProvider('apple.com');
        provider.addScope('email');
        provider.addScope('name');
        return signInWithPopup(firebaseAuth(), provider);
      }),
    signOut: () => run(() => fbSignOut(firebaseAuth())),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
