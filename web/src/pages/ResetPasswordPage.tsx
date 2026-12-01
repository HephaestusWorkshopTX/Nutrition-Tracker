import { FormEvent, useEffect, useState } from 'react';
import { useAsyncAction } from '../lib/useAsyncAction';
import { api } from '../api/client';
import { navigate } from '../nav';
import { HelixMark } from '../components/HelixMark';

type ResetPasswordPageProps = { search: string };

export function ResetPasswordPage({ search }: ResetPasswordPageProps) {
  const params = new URLSearchParams(search);
  const [error, setError] = useState<string | null>(null);
  const [tokenStatus, setTokenStatus] = useState<'valid' | 'invalid' | 'checking' | null>(null);
  const { busy, run } = useAsyncAction();
  const [form, setForm] = useState({
    token: params.get('token') ?? '',
    password: '',
    confirm: '',
  });

  useEffect(() => {
    if (!form.token) {
      setTokenStatus(null);
      return;
    }
    setTokenStatus('checking');
    void api<{ valid: boolean }>(`/api/auth/reset-validate/${encodeURIComponent(form.token)}`)
      .then((result) => setTokenStatus(result.valid ? 'valid' : 'invalid'))
      .catch(() => setTokenStatus('invalid'));
  }, [form.token]);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    event.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setError("The two password entries don't match.");
      return;
    }
    if (form.password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }
    await run(async () => {
      await api('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: form.token, password: form.password }),
      });
      navigate('/login?reset=1');
    }).catch((caught) => {
      setError(caught instanceof Error ? caught.message : 'Reset failed');
    });
  }

  const hint =
    tokenStatus === 'valid'
      ? 'Token recognized. Enter your new password below.'
      : tokenStatus === 'invalid'
        ? 'That recovery token is invalid, already used, or has expired. Ask for a new one.'
        : 'Enter the recovery token you received, then choose a new password.';

  return (
    <main className="app auth-screen">
      <div className="brand"><HelixMark size={56} /></div>
      <form className="card" onSubmit={submit}>
        <label>
          Recovery token
          <input
            name="token"
            value={form.token}
            onChange={(event) => setForm({ ...form, token: event.target.value })}
            disabled={busy}
          />
        </label>
        {tokenStatus === 'invalid' && <p className="notice" role="alert">{hint}</p>}
        {tokenStatus === 'valid' && <p className="notice">{hint}</p>}
        <label>
          New password
          <input
            name="password"
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            autoComplete="new-password"
            disabled={busy}
          />
        </label>
        <label>
          Confirm password
          <input
            name="confirm"
            type="password"
            value={form.confirm}
            onChange={(event) => setForm({ ...form, confirm: event.target.value })}
            autoComplete="new-password"
            disabled={busy}
          />
        </label>
        {error && <p className="notice" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Resetting…' : 'Reset password'}
        </button>
      </form>
      <p className="notice">
        No token? The person with access to this server can create one — see the
        password-recovery notes for this server.
      </p>
      <p>
        <a href="/login">Remembered your password? Sign in →</a>
      </p>
    </main>
  );
}
