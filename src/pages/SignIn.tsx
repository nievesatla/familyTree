import { useAuth } from '../auth/AuthContext';

export function SignIn() {
  const { signInWithGoogle, signInWithApple, error } = useAuth();
  return (
    <div className="center-page">
      <div className="card signin">
        <h1>🌳 Family Tree</h1>
        <p>Build your family tree, invite relatives to add to it, and connect it with theirs.</p>
        <button className="provider google" onClick={signInWithGoogle}>
          Continue with Google
        </button>
        <button className="provider apple" onClick={signInWithApple}>
          Continue with Apple
        </button>
        {error ? <p className="error">{error}</p> : null}
      </div>
    </div>
  );
}
