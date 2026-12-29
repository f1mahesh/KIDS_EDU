import { useEffect, useState } from 'react';
import { CircleUserRound } from 'lucide-react';
import googleButton from './google-sign-in.svg';
import type { getAccount } from '../grownUpAuth';

type Account = Awaited<ReturnType<typeof getAccount>>;

function accountError(error: unknown) {
  switch ((error as { code?: string })?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in cancelled. You can keep playing as a guest.';
    case 'auth/popup-blocked':
      return 'Allow pop-ups for PlaySpark, then try again.';
    case 'auth/network-request-failed':
      return 'Check your internet connection and try again.';
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
      return 'Google sign-in isn’t enabled on this site.';
    default:
      return 'Couldn’t sign in. Please try again.';
  }
}

export function GrownUpAccount() {
  const [account, setAccount] = useState<Account>();
  const [name, setName] = useState<string | null>();
  const [online, setOnline] = useState(navigator.onLine);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const hosted = ['playspark-edu.web.app', 'playspark-edu.firebaseapp.com', 'playspark.org', 'www.playspark.org']
    .includes(location.hostname);
  const enabled = hosted || (import.meta.env.DEV && import.meta.env.VITE_AUTH_EMULATOR === 'true');

  useEffect(() => {
    function networkChanged() {
      setOnline(navigator.onLine);
      setMessage('');
    }
    window.addEventListener('online', networkChanged);
    window.addEventListener('offline', networkChanged);
    return () => {
      window.removeEventListener('online', networkChanged);
      window.removeEventListener('offline', networkChanged);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !online || account) return;
    let cancelled = false;
    setFailed(false);
    import('../grownUpAuth').then(module => module.getAccount()).then(client => {
      if (!cancelled) setAccount(client);
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => { cancelled = true; };
  }, [account, attempt, enabled, online]);

  useEffect(() => account?.subscribe(setName), [account]);

  async function handleAccount() {
    if (!account || busy) return;
    setMessage('');
    setBusy(true);
    try {
      if (name) await account.signOut();
      else await account.signIn();
    } catch (error) {
      setMessage(name ? 'Couldn’t sign out. Please try again.' : accountError(error));
    } finally {
      setBusy(false);
    }
  }

  if (!enabled) return null;
  return (
    <section className="ps-account" aria-labelledby="account-heading">
      <div>
        <h2 id="account-heading"><CircleUserRound aria-hidden="true" /> Grown-up account</h2>
        <p role="status">{name ? <>Signed in as <strong>{name}</strong> for this tab.</>
          : !online ? 'Connect to the internet to sign in.'
          : failed ? 'Sign-in is temporarily unavailable.'
          : name === undefined ? 'Checking sign-in…'
          : busy ? 'Waiting for Google…' : 'Sign-in is optional. Anyone can play as a guest.'}</p>
        <p>Kids’ profiles and progress stay in this browser.</p>
      </div>
      {name ? <button className="ps-listen" type="button" disabled={busy} onClick={handleAccount}>Sign out</button>
        : online && failed ? <button className="ps-listen" type="button" onClick={() => setAttempt(n => n + 1)}>Try again</button>
        : online && name === null && <button type="button" className="ps-google" disabled={busy} onClick={handleAccount}>
          <img src={googleButton} alt="Sign in with Google" width="180" height="40" />
        </button>}
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
