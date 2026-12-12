import { useEffect, useState } from 'react';
import { api } from './api/client';
import { AppShell } from './components/AppShell';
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
  useEffect(() => {
    void api<Session>('/api/session')
      .then(async (value) => {
        if (!value.setupRequired) {
          const { saveSessionCache } = await import('./offline/db');
          await saveSessionCache({ ...value, cachedAt: new Date().toISOString() });
        }
        setSession(value);
      })
      .catch(async () => {
        if (navigator.onLine) {
          setSession(null);
          return;
        }
        const { readSessionCache } = await import('./offline/db');
        const cached = await readSessionCache();
        setSession(cached && !cached.setupRequired ? cached : null);
      });
  }, [path]);
  useEffect(() => {
    if (!session || session.setupRequired || path !== '/setup') return;
    replaceNavigate(session.mode === 'none' ? '/login' : '/');
  }, [session, path]);
  if (!session) return <p className="app">Loading…</p>;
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
