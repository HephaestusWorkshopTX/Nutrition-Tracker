import { useState } from 'react';
import { useAsyncAction } from '../lib/useAsyncAction';
import { api, clearKioskToken } from '../api/client';
import { HelixMark } from '../components/HelixMark';
import { navigate } from '../nav';
import type { Session, User } from '../types';

type LoginPageProps = { onReady: (session: Session) => void; search?: string };

export function LoginPage({ onReady, search }: LoginPageProps) {
  const [error, setError] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [email, setEmail] = useState('');
  const params = new URLSearchParams(search ?? '');
  const resetPending = params.get('reset') === '1';
  const householdExists = params.get('exists') === '1';
  const { busy, run } = useAsyncAction();
  async function submit(form: FormData): Promise<void> {
    try {
      clearKioskToken();
      const result = await api<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({
        name: form.get('name'), password: form.get('password'),
      }) });
      const session = await api<Session>('/api/session');
      onReady({ ...session, user: result.user, mode: 'user' });
      navigate('/');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign-in failed');
    }
  }
  async function requestEmailReset(): Promise<void> {
    setResetError(null);
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setResetError('Enter a valid email address');
      return;
    }
    setResetBusy(true);
    try {
      await api('/api/auth/reset-request-by-email', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setEmail('');
      setResetError(null);
    } catch (caught) {
      setResetError(caught instanceof Error ? caught.message : 'Could not send reset email');
    } finally {
      setResetBusy(false);
    }
  }
  return (
    <main className="app auth-screen">
      <div className="brand"><HelixMark size={56} /></div>
      <form className="card" onSubmit={(event) => {
        event.preventDefault();
        void run(() => submit(new FormData(event.currentTarget)));
      }}>
        <label>Name<input name="name" required autoComplete="username" disabled={busy} /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" disabled={busy} /></label>
        {error && <p className="notice" role="alert">{error}</p>}
        {resetPending && (
          <p className="notice">Your password was reset. Sign in with your new password.</p>
        )}
        {householdExists && (
          <p className="notice">This server already has a household. Sign in below.</p>
        )}
        <button className="primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <section className="card">
        <h2>Forgot your password?</h2>
        <p className="muted">
          If your account has a verified email, we can send a reset link to your inbox.
          Otherwise, ask the person who runs this server for a reset token.
        </p>
        <form className="card" onSubmit={(event) => {
          event.preventDefault();
          void requestEmailReset();
        }}>
          <label>Email<input name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" disabled={resetBusy} required /></label>
          {resetError && <p className="notice" role="alert">{resetError}</p>}
          <button type="submit" className="primary" disabled={resetBusy} aria-busy={resetBusy}>
            {resetBusy ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
        <p className="notice">
          No email on file?{' '}
          <a href="/reset-password">Request a reset token from the server</a>.
        </p>
      </section>
    </main>
  );
}
