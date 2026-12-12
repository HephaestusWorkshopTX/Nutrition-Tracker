import { useEffect, useState } from 'react';
import { api, rememberEstablishedHousehold } from './api/client';
import { AppShell } from './components/AppShell';
import { HelixMark } from './components/HelixMark';
import { navigate, replaceNavigate, usePath } from './nav';
import { AddLogPage } from './pages/AddLogPage';
import { DashboardPage } from './pages/DashboardPage';
import { FamilyPage } from './pages/FamilyPage';
import { FoodPage } from './pages/FoodPage';
import { LibraryPage } from './pages/LibraryPage';
import { MealKitsPage } from './pages/MealKitsPage';
import { PlanPage } from './pages/PlanPage';
import { LoginPage } from './pages/LoginPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SettingsPage } from './pages/SettingsPage';
import { WeightPage } from './pages/WeightPage';
import { SetupPage } from './pages/SetupPage';
import type { Session } from './types';

export function App() {
  const href = usePath();
  const path = href.split('?')[0] ?? '/';
  const query = href.includes('?') ? href.split('?')[1] : '';
  const search = new URLSearchParams(query);
  const editId = search.get('id');
  const mealKitEcoId = search.get('ecosystem');
  const [session, setSession] = useState<Session | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    void api<Session>('/api/session')
      .then(async (value) => {
        setLoadError(null);
        if (!value.setupRequired) {
          rememberEstablishedHousehold(value.household?.name ?? null);
          const { saveSessionCache } = await import('./offline/db');
          await saveSessionCache({ ...value, cachedAt: new Date().toISOString() });
        }
        setSession(value);
      })
      .catch(async (caught: unknown) => {
        if (!navigator.onLine) {
          const { readSessionCache } = await import('./offline/db');
          const cached = await readSessionCache();
          if (cached && !cached.setupRequired) {
            setLoadError(null);
            setSession(cached);
            return;
          }
        }
        setSession(null);
        setLoadError(caught instanceof Error ? caught.message : 'Could not reach the server');
      });
  }, [path, retryKey]);
  useEffect(() => {
    if (!session || session.setupRequired || path !== '/setup') return;
    replaceNavigate(session.mode === 'none' ? '/login' : '/');
  }, [session, path]);
  if (!session) {
    if (loadError) {
      return (
        <main className="app auth-screen">
          <div className="brand"><HelixMark size={56} /></div>
          <section className="card">
            <h2>Can't reach Nutrition Tracker</h2>
            <p className="notice" role="alert">{loadError}</p>
            <p className="muted">
              If the server PC just restarted, wait 15–30 seconds and retry. Otherwise, check that{' '}
              <code>nutrition-tracker</code> is running in Docker Desktop (or click Restart) and inspect{' '}
              <code>data/last-startup-failure.txt</code> on the server if it won't stay up.
            </p>
            <button
              className="primary"
              type="button"
              onClick={() => {
                setLoadError(null);
                setRetryKey((count) => count + 1);
              }}
            >
              Retry
            </button>
            <p className="muted">
              <a href="/api/health" target="_blank" rel="noreferrer">Check /api/health</a>
            </p>
          </section>
        </main>
      );
    }
    return <p className="app">Loading…</p>;
  }
  if (session.setupRequired) return <SetupPage onReady={setSession} />;
  if (session.mode === 'none') {
    if (path === '/reset-password') return <ResetPasswordPage search={query} />;
    return <LoginPage onReady={setSession} search={query} />;
  }
  if (session.mode === 'kiosk' && path !== '/family' && path !== '/login') {
    return <AppShell path="/family" kiosk><FamilyPage kiosk /></AppShell>;
  }
  return (
    <AppShell path={path} kiosk={session.mode === 'kiosk'}>
      {path === '/family' && session.mode !== 'kiosk' && <FamilyHomeRedirect />}
      {path === '/family' && session.mode === 'kiosk' && <FamilyPage kiosk />}
      {path === '/add' && <AddLogPage currentUserId={session.user?.id ?? null} />}
      {path === '/plan' && <PlanPage />}
      {path === '/shop' && <PlanPage />}
      {path === '/library' && <LibraryPage />}
      {path === '/settings' && session.user && (
        <SettingsPage user={session.user} household={session.household} onSessionChange={setSession} />
      )}
      {path === '/meal-kits' && session.user && <MealKitsPage ecosystemId={mealKitEcoId} />}
      {path === '/weight' && <WeightPage />}
      {(path === '/foods/new' || path === '/foods/edit') && <FoodPage editId={path === '/foods/edit' ? editId : null} />}
      {(path === '/recipes/new' || path === '/recipes/edit') && <FoodPage custom editId={path === '/recipes/edit' ? editId : null} />}
      {(path === '/' || path === '/setup') && <DashboardPage />}
      {path === '/login' && <LoginPage onReady={setSession} search={query} />}
      {path === '/reset-password' && session.user && (
        <p className="app">You're already signed in. <a href="/">Go home →</a></p>
      )}
    </AppShell>
  );
}

/** Family view moved onto the home screen — keep /family links working. */
function FamilyHomeRedirect() {
  useEffect(() => {
    navigate('/?view=family');
  }, []);
  return <p className="app">Loading…</p>;
}
