import { useState } from 'react';
import { authMessage, sendReset, signIn, signUp } from '../data/auth';
import { TextField } from '../ui/fields';
import { WallScene } from '../ui/WallScene';
import './login.css';

type Mode = 'in' | 'up' | 'reset';

const COPY: Record<Mode, { title: string; button: string; busy: string }> = {
  in: { title: 'Open your shop', button: 'Sign in', busy: 'Signing in…' },
  up: { title: 'Set up your shop', button: 'Create account', busy: 'Creating…' },
  reset: { title: 'Reset your password', button: 'Send reset link', busy: 'Sending…' },
};

export default function Login() {
  const [mode, setMode] = useState<Mode>('in');
  const [shopName, setShopName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const copy = COPY[mode];

  const change = (next: Mode) => {
    setMode(next);
    setError(undefined);
    setSent(false);
  };

  const submit = async () => {
    if (mode === 'up' && !shopName.trim()) return setError('Give your shop a name.');
    if (!email.trim()) return setError('Enter your email address.');
    if (mode !== 'reset' && !password) return setError('Enter your password.');
    setBusy(true);
    setError(undefined);
    try {
      if (mode === 'in') await signIn(email.trim(), password);
      else if (mode === 'up') await signUp(shopName.trim(), email.trim(), password);
      else {
        await sendReset(email.trim());
        setSent(true);
      }
    } catch (problem) {
      setError(authMessage(problem));
    }
    setBusy(false);
  };

  return (
    <main className="wall login">
      <WallScene level={0.86} />
      <form
        className="login-card"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div>
          <p className="login-brand">Tea Bench</p>
          <h1>{copy.title}</h1>
        </div>
        {mode === 'up' && (
          <TextField label="Shop name" value={shopName} onChange={setShopName} maxLength={60} autoComplete="organization" />
        )}
        <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        {mode !== 'reset' && (
          <TextField
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            hint={mode === 'up' ? 'At least 6 characters.' : undefined}
          />
        )}
        {error && (
          <p className="login-message is-error" role="alert">
            {error}
          </p>
        )}
        {sent && (
          <p className="login-message" role="status">
            If this email has an account, a reset link is on its way. Check your spam folder too.
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-wide" disabled={busy}>
          {busy ? copy.busy : copy.button}
        </button>
        <div className="login-links">
          {mode === 'in' ? (
            <>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => change('reset')}>
                Forgot password?
              </button>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => change('up')}>
                New shop
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-quiet btn-small" onClick={() => change('in')}>
              Back to sign in
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
