import { useAuth } from '../auth/AuthContext';
import { HOME_SCREEN_MESSAGE, chooseSignInMethod, isAppleSignInEnabled, isHomeScreenApp } from '../auth/signInMethod';

const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
const showApple = isAppleSignInEnabled(import.meta.env.VITE_APPLE_SIGN_IN as string | undefined);

export function SignIn() {
  const { signInWithGoogle, signInWithApple, error } = useAuth();
  const unsupported =
    typeof window !== 'undefined' &&
    chooseSignInMethod({ authDomain, host: window.location.host, homeScreenApp: isHomeScreenApp() }) === 'unsupported';
  return (
    <div className="center-page">
      <div className="card signin">
        <h1>🌳 Family Tree</h1>
        <p>Build your family tree, invite relatives to add to it, and connect it with theirs.</p>
        <button className="provider google" onClick={signInWithGoogle}>
          Continue with Google
        </button>
        {showApple ? (
          <button className="provider apple" onClick={signInWithApple}>
            Continue with Apple
          </button>
        ) : null}
        {unsupported && !error ? <p className="hint">{HOME_SCREEN_MESSAGE}</p> : null}
        {error ? <p className="error">{error}</p> : null}
      </div>
    </div>
  );
}
