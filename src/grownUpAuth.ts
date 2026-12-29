import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  browserPopupRedirectResolver, browserSessionPersistence, connectAuthEmulator,
  GoogleAuthProvider, initializeAuth, onAuthStateChanged, signInWithPopup, signOut
} from 'firebase/auth';

const emulator = import.meta.env.DEV && import.meta.env.VITE_AUTH_EMULATOR === 'true';

async function hostingConfig(): Promise<FirebaseOptions> {
  if (emulator) {
    return { apiKey: 'demo-key', projectId: 'demo-playspark', authDomain: 'demo-playspark.firebaseapp.com' };
  }
  const response = await fetch('/__/firebase/init.json', {
    cache: 'no-store', signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Missing Firebase Hosting configuration.');
  const { apiKey, projectId, authDomain, appId } = await response.json();
  if (!apiKey || !projectId || !authDomain) throw new Error('Incomplete Firebase Hosting configuration.');
  return { apiKey, projectId, authDomain, appId };
}

async function createAccount() {
  const app = initializeApp(await hostingConfig());
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });
  if (emulator) connectAuthEmulator(auth, 'http://127.0.0.1:9099');

  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  return {
    subscribe: (update: (name: string | null) => void) => onAuthStateChanged(auth, user => {
      // Shared devices shouldn't show an adult's full email address in the playroom.
      update(user ? user.displayName?.trim().split(/\s+/)[0] || 'Google account' : null);
    }),
    signIn: () => signInWithPopup(auth, google, browserPopupRedirectResolver),
    signOut: () => signOut(auth)
  };
}

let account: ReturnType<typeof createAccount> | undefined;

export function getAccount() {
  return account ??= createAccount().catch(error => {
    account = undefined;
    throw error;
  });
}
