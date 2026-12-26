import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import type { Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  disableNetwork,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

const env = import.meta.env;

/** Without Firebase keys the app runs on sample data that stays in this browser. */
export const isDemo = !env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_PROJECT_ID;

const app = initializeApp(
  isDemo
    ? { apiKey: 'demo', projectId: 'demo-tea-bench' }
    : {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      },
);

/**
 * The local cache is what keeps the app quick and usable without internet:
 * screens fill from this device first, and changes made offline are sent later.
 */
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
});

export const auth = isDemo
  ? null
  : initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });

/**
 * Firebase checks a saved sign-in with its server before the app may start, and
 * on a bad connection it waits up to 30 seconds for the answer. Here those first
 * requests fail at once. Firebase then opens with the saved sign-in, as it does
 * without internet. The real check follows straight after and signs the owner
 * out if the account is gone. The database checks every request by itself.
 */
function startWithSavedSignIn(accounts: Auth) {
  const realFetch = window.fetch;
  window.fetch = (input, init) =>
    /(identitytoolkit|securetoken)\.googleapis\.com/.test(input instanceof Request ? input.url : String(input))
      ? Promise.reject(new TypeError('The sign-in is checked after the start'))
      : realFetch(input, init);
  void accounts
    .authStateReady()
    .finally(() => {
      window.fetch = realFetch;
    })
    .then(() => accounts.currentUser?.reload())
    .catch(() => undefined);
}

if (auth) startWithSavedSignIn(auth);

if (isDemo) {
  void disableNetwork(db);
} else if (env.VITE_USE_EMULATORS === 'true') {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  if (auth) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}
