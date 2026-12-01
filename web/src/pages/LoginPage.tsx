import { useState } from 'react';
import { useAsyncAction } from '../lib/useAsyncAction';
import { api, clearKioskToken } from '../api/client';
import { HelixMark } from '../components/HelixMark';
import { navigate } from '../nav';
import type { Session, User } from '../types';

type LoginPageProps = { onReady: (session: Session) => void; search?: string };

export function LoginPage({ onReady, search }: LoginPageProps) {
  const [error, setError] = useState<string | null>(null);
  const resetPending = new URLSearchParams(search ?? '').get('reset') === '1';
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
        <p className="notice">
          Forgot your password?{' '}
          <a href="/reset-password">Request a reset token from the server</a>.
        </p>
        <button className="primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
