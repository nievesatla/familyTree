import { initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

const useEmulators = env.VITE_USE_EMULATORS === 'true';

/** False until the VITE_FIREBASE_* values are filled in (see README). */
export const isConfigured = useEmulators || Boolean(config.apiKey && config.projectId && config.appId);

/**
 * Test mode: no sign-in and no Firebase. A sample family and demo users are
 * kept in this browser's local storage. On when VITE_TEST_MODE=true, or
 * automatically when no Firebase settings are present.
 */
export const isTestMode = env.VITE_TEST_MODE === 'true' || !isConfigured;

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;

if (!isTestMode) {
  app = initializeApp(
    useEmulators
      ? { apiKey: 'demo-key', projectId: config.projectId || 'demo-familytree', authDomain: 'localhost', storageBucket: config.storageBucket || 'demo-familytree.appspot.com' }
      : config,
  );
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
  }
}

function need<T>(value: T | undefined, name: string): T {
  if (!value) throw new Error(`Firebase ${name} is not configured. See README.`);
  return value;
}

export const firebaseAuth = () => need(auth, 'auth');
export const firestore = () => need(db, 'Firestore');
export const firebaseStorage = () => need(storage, 'Storage');
