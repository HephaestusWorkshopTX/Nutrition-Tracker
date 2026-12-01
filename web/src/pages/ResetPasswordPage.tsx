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
  const emailToken = params.get('email-token') ?? '';
  const action = params.get('action') ?? '';
  const isEmailReset = emailToken && (action === 'reset' || action === 'verify');
  const [form, setForm] = useState({
    token: params.get('token') ?? emailToken,
    password: '',
    confirm: '',
  });

  useEffect(() => {
    const token = form.token;
    if (!token) {
      setTokenStatus(null);
      return;
    }
    setTokenStatus('checking');
    const endpoint = isEmailReset
      ? `/api/auth/reset-validate-by-email/${encodeURIComponent(token)}`
      : `/api/auth/reset-validate/${encodeURIComponent(token)}`;
    void api<{ valid: boolean }>(endpoint)
      .then((result) => setTokenStatus(result.valid ? 'valid' : 'invalid'))
      .catch(() => setTokenStatus('invalid'));
  }, [form.token, isEmailReset]);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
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
      {!isEmailReset && (
        <>
          <p className="notice">
            No token? Ask the person with access to this server to create one,
            or add a verified email in Settings to use the reset-link flow.
          </p>
        </>
      )}
      <p>
        <a href="/login">Remembered your password? Sign in →</a>
      </p>
    </main>
  );
}
