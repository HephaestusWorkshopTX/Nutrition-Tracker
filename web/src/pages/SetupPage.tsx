import { useState } from 'react';
import { useAsyncAction } from '../lib/useAsyncAction';
import { ApiError, api, readPreviouslySeenHousehold, rememberEstablishedHousehold } from '../api/client';
import { HelixMark } from '../components/HelixMark';
import { replaceNavigate } from '../nav';
import type { Session, User } from '../types';

type SetupPageProps = { onReady: (session: Session) => void };

export function SetupPage({ onReady }: SetupPageProps) {
  const [error, setError] = useState<string | null>(null);
  const previouslySeen = readPreviouslySeenHousehold();
  const { busy, run } = useAsyncAction();
  async function submit(form: FormData): Promise<void> {
    const password = String(form.get('password') ?? '');
    if (password !== String(form.get('confirm') ?? '')) {
      setError('Passwords do not match');
      return;
    }
    try {
      const householdName = String(form.get('householdName') || 'Household');
      const result = await api<{ user: User }>('/api/setup', { method: 'POST', body: JSON.stringify({
        name: form.get('name'), password, householdName: form.get('householdName'),
      }) });
      rememberEstablishedHousehold(householdName);
      onReady({
        setupRequired: false,
        mode: 'user',
        user: result.user,
        household: {
          name: householdName,
          timezone: 'America/Chicago',
          multiLabelImportDefault: null,
        },
      });
      replaceNavigate('/');
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        onReady({ setupRequired: false, mode: 'none', user: null, household: null });
        replaceNavigate('/login?exists=1');
        return;
      }
      setError(caught instanceof Error ? caught.message : 'Setup failed');
    }
  }
  return (
    <main className="app auth-screen">
      <div className="brand"><HelixMark size={56} /></div>
      <form className="card" onSubmit={(event) => {
        event.preventDefault();
        void run(() => submit(new FormData(event.currentTarget)));
      }}>
        {previouslySeen && (
          <p className="notice" role="alert">
            <strong>Warning:</strong> this browser previously used an existing household
            {previouslySeen.householdName ? ` (${previouslySeen.householdName})` : ''}. If the server PC just restarted,
            stop before creating a new household — restart the <code>nutrition-tracker</code> container in Docker Desktop
            and check <code>data/nutrition.sqlite</code> first.
          </p>
        )}
        <label>Household name<input name="householdName" required disabled={busy} /></label>
        <label>Your name<input name="name" required disabled={busy} /></label>
        <label>Password<input name="password" type="password" minLength={8} required disabled={busy} /></label>
        <label>Confirm password<input name="confirm" type="password" minLength={8} required disabled={busy} /></label>
        {error && <p className="notice" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Creating…' : 'Create the household'}
        </button>
      </form>
    </main>
  );
}
