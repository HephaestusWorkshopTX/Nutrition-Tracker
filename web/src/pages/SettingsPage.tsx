import { useEffect, useState } from 'react';
import { useAsyncAction } from '../lib/useAsyncAction';
import { api } from '../api/client';
import { RemoveButton } from '../components/RemoveButton';
import { navigate } from '../nav';
import { DATE_FORMAT_OPTIONS, type DateFormat } from '../dateFormat';
import {
  hydrationGoalFromInput,
  hydrationGoalInputValue,
  hydrationTargetLabel,
  type Units,
} from '../units';
import { disablePushNotifications, enablePushNotifications, fetchPushStatus, type PushStatus } from '../push';
import { DecimalInput } from '../components/DecimalInput';
import type { DietPresetPublic, MultiLabelImportDefault, Session, Targets, User, WeightStatus } from '../types';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type SettingsPageProps = {
  user: User;
  household: Session['household'];
  onSessionChange: (session: Session) => void;
};

export function SettingsPage({ user, household, onSessionChange }: SettingsPageProps) {
  const [targets, setTargets] = useState<Targets | null>(null);
  const [weight, setWeight] = useState<WeightStatus | null>(null);
  const [kioskUrl, setKioskUrl] = useState<string | null>(null);
  const [push, setPush] = useState<PushStatus | null>(null);
  useEffect(() => {
    void api<{ targets: Targets }>('/api/targets').then((result) => setTargets(result.targets));
    void api<{ weight: WeightStatus }>('/api/weight').then((result) => setWeight(result.weight));
    void fetchPushStatus().then(setPush).catch(() => setPush({ configured: false, enabled: false, subscribed: false, publicKey: null }));
  }, []);
  if (!targets || !weight || !push) return <p>Loading settings…</p>;
  return (
    <div className="page settings-page">
      <div className="settings-layout">
        <header className="settings-layout-span settings-page-head">
          <h1 className="page-title">Settings</h1>
        </header>
        <div className="settings-layout-col settings-layout-col--left">
          <TargetForm targets={targets} onSave={async (next) => {
            const result = await api<{ targets: Targets }>('/api/targets', { method: 'PUT', body: JSON.stringify(next) });
            setTargets(result.targets);
          }} />
          <section className="card settings-account">
            <h2>Account</h2>
            <p className="muted">
              Signed in as <strong>{user.name}</strong>
              {user.role === 'admin' ? ' (admin)' : ''}.
            </p>
            <button
              type="button"
              className="settings-secondary-btn"
              onClick={() =>
                void api('/api/auth/logout', { method: 'POST' })
                  .then(() => api<Session>('/api/session'))
                  .then((session) => {
                    onSessionChange(session);
                    navigate('/login');
                  })
              }
            >
              Sign out
            </button>
            <p className="muted">Use sign-in to switch to another household member on this device.</p>
          </section>
          {user.role === 'admin' && (
            <section className="card settings-household">
              <h2>Household</h2>
              <p className="muted">
                <strong>{household?.name ?? 'Home'}</strong> · times use {household?.timezone ?? 'the server timezone'}.
              </p>
              <MemberForm />
              <div className="settings-subsection">
                <h3>Family display (kiosk)</h3>
                <p className="muted">Generate a link for a wall tablet or Home Assistant panel. No logins or weight data.</p>
                <button
                  type="button"
                  className="settings-secondary-btn"
                  onClick={() => void api<{ url: string }>('/api/household/kiosk', { method: 'POST', body: '{}' }).then((result) => setKioskUrl(result.url))}
                >
                  Create family display link
                </button>
                {kioskUrl && <p className="settings-kiosk-url muted">Paste into a panel: {kioskUrl}</p>}
              </div>
            </section>
          )}
        </div>
        <div className="settings-layout-col settings-layout-col--right">
          <DisplayPreferences
            units={targets.units}
            dateFormat={targets.dateFormat}
            onChange={async (patch) => {
              const next = { ...targets, ...patch };
              const result = await api<{ targets: Targets }>('/api/targets', { method: 'PUT', body: JSON.stringify(next) });
              setTargets(result.targets);
            }}
          />
          <DietPresetPicker
            onApplied={async (next) => {
              setTargets(next);
            }}
          />
          <MultiLabelImportSettings
            value={household?.multiLabelImportDefault ?? null}
            onSave={async (value) => {
              await api('/api/household/multi-label-import-default', {
                method: 'PUT',
                body: JSON.stringify({ default: value }),
              });
              const nextSession = await api<Session>('/api/session');
              onSessionChange(nextSession);
            }}
          />
          <section className="card settings-meal-kits">
            <h2>Meal-kit reference sheets</h2>
            <p className="muted">
              Map kit ingredient names to what you buy at the store once per brand (Green Chef, HelloFresh, …). Recipes in that ecosystem reuse the sheet automatically.
            </p>
            <button type="button" className="settings-secondary-btn" onClick={() => navigate('/meal-kits')}>
              Open meal-kit sheets
            </button>
          </section>
          <WeightSettings weight={weight} onChange={setWeight} />
          <PushSettings push={push} onChange={setPush} />
          <EmailSettings user={user} onChange={async () => {
            const next = await api<Session>('/api/session');
            onSessionChange({ ...next, user: next.user ?? user });
          }} />
          <OfflineSettings />
        </div>
      </div>
    </div>
  );
}

function DisplayPreferences({
  units,
  dateFormat,
  onChange,
}: {
  units: Units;
  dateFormat: DateFormat;
  onChange: (patch: Partial<Pick<Targets, 'units' | 'dateFormat'>>) => Promise<void>;
}) {
  return (
    <section className="card">
      <h2>Display</h2>
      <p className="muted">Personal preferences for dates and units on Home and Family. “Hide year” formats omit the year for the current calendar year; if you browse another year, the year appears so days stay unambiguous.</p>
      <label>
        Date format
        <select
          value={dateFormat}
          onChange={(event) => void onChange({ dateFormat: event.target.value as DateFormat })}
        >
          {DATE_FORMAT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.example}</option>
          ))}
        </select>
      </label>
      <p className="muted">Hydration uses fluid ounces in imperial mode and milliliters in metric mode.</p>
      <div className="segmented" role="group" aria-label="Measurement units">
        <button type="button" className={units === 'imperial' ? 'active' : ''} onClick={() => void onChange({ units: 'imperial' })}>Imperial</button>
        <button type="button" className={units === 'metric' ? 'active' : ''} onClick={() => void onChange({ units: 'metric' })}>Metric</button>
      </div>
    </section>
  );
}

function DietPresetPicker({ onApplied }: { onApplied: (targets: Targets) => Promise<void> }) {
  const [presets, setPresets] = useState<DietPresetPublic[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void api<{ presets: DietPresetPublic[] }>('/api/diet-presets').then((result) => setPresets(result.presets));
  }, []);
  const selected = presets.find((preset) => preset.id === selectedId) ?? null;
  return (
    <section className="card diet-presets">
      <h2>Diet templates</h2>
      <p className="muted">
        Starting points from public nutrition guidelines (NIH, USDA, ADA, and similar). Not medical advice—adjust with your care team.
      </p>
      <label>
        Template
        <select value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setError(null); }}>
          <option value="">Choose a pattern…</option>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>{preset.name}</option>
          ))}
        </select>
      </label>
      {selected && (
        <div className="diet-preset-detail">
          <p>{selected.summary}</p>
          <p className="muted">
            Source:{' '}
            <a href={selected.sourceUrl} target="_blank" rel="noreferrer noopener">{selected.sourceLabel}</a>
          </p>
        </div>
      )}
      {error && <p className="notice">{error}</p>}
      <button
        type="button"
        className="primary"
        disabled={!selectedId || busy}
        aria-busy={busy}
        onClick={() => {
          setBusy(true);
          void api<{ targets: Targets }>('/api/targets/apply-preset', {
            method: 'POST',
            body: JSON.stringify({ presetId: selectedId }),
          })
            .then((result) => onApplied(result.targets))
            .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Could not apply template'))
            .finally(() => setBusy(false));
        }}
      >
        {busy ? 'Applying…' : 'Apply template to my targets'}
      </button>
    </section>
  );
}

function TargetForm({ targets, onSave }: { targets: Targets; onSave: (targets: Targets) => Promise<void> }) {
  const [draft, setDraft] = useState(targets);
  const { busy, run } = useAsyncAction();
  useEffect(() => setDraft(targets), [targets]);
  return (
    <form className="card" onSubmit={(event) => { event.preventDefault(); void run(() => onSave(draft)); }}>
      <h2>Daily targets</h2>
      <p className="muted">Personal goals, not medical advice.</p>
      {(['calories', 'protein', 'fiber', 'fat', 'carbs'] as const).map((key) => (
        <label key={key}>
          {key}{draft.carbsIsLimit && key === 'carbs' ? ' (daily max)' : ''}
          <DecimalInput min={0} value={draft[key]} onValueChange={(value) => setDraft({ ...draft, [key]: value })} />
        </label>
      ))}
      <label>
        {hydrationTargetLabel(draft.units)}
        <DecimalInput
          min={0}
          step={draft.units === 'imperial' ? 1 : 50}
          value={hydrationGoalInputValue(draft.hydrationMl, draft.units)}
          onValueChange={(raw) => setDraft({ ...draft, hydrationMl: hydrationGoalFromInput(raw, draft.units) })}
        />
      </label>
      {draft.units === 'imperial' ? (
        <p className="muted">Fluid ounces; Add/remove water on Today uses 8 oz per glass.</p>
      ) : (
        <p className="muted">Milliliters; Add/remove water on Today uses one 250 ml glass.</p>
      )}
      <label>
        Sodium {draft.sodiumIsLimit ? 'limit (mg)' : 'target (mg)'}, blank to hide
        <input value={draft.sodium ?? ''} onChange={(event) => setDraft({ ...draft, sodium: event.target.value === '' ? null : Number(event.target.value) })} />
      </label>
      <label className="checkbox-row">
        <input type="checkbox" checked={draft.sodiumIsLimit} onChange={(event) => setDraft({ ...draft, sodiumIsLimit: event.target.checked })} />
        Treat sodium as a daily limit (stay at or below)
      </label>
      <label className="checkbox-row">
        <input type="checkbox" checked={draft.carbsIsLimit} onChange={(event) => setDraft({ ...draft, carbsIsLimit: event.target.checked })} />
        Treat carbs as a daily limit (stay at or below)
      </label>
      <ExtraGoalsEditor
        extras={draft.extras}
        onChange={(extras) => setDraft({ ...draft, extras })}
      />
      <div className="settings-form-actions">
        <button className="primary settings-save-btn" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Saving…' : 'Save daily targets'}
        </button>
      </div>
    </form>
  );
}

function ExtraGoalsEditor({ extras, onChange }: { extras: Targets['extras']; onChange: (extras: Targets['extras']) => void }) {
  return (
    <div className="settings-extras">
      <h3>Extra nutrients to track</h3>
      <p className="muted">Each one gets its own card on Today when the goal is above zero.</p>
      {extras.map((extra, index) => (
        <div className="extra-goal-row" key={`${extra.key}-${index}`}>
          <div className="extra-goal-head">
            <span className="extra-goal-label">Nutrient {index + 1}</span>
            <RemoveButton
              label={`Remove extra nutrient ${extra.label || index + 1}`}
              className="remove-icon-btn-danger"
              onClick={() => onChange(extras.filter((_, i) => i !== index))}
            />
          </div>
          <div className="extra-goal-fields">
            <label>Name<input value={extra.label} onChange={(event) => {
              const next = [...extras];
              next[index] = { ...extra, label: event.target.value, key: slug(event.target.value) };
              onChange(next);
            }} /></label>
            <label>Goal<DecimalInput min={0} value={extra.amount} onValueChange={(value) => {
              const next = [...extras];
              next[index] = { ...extra, amount: value };
              onChange(next);
            }} /></label>
            <label>Unit<input value={extra.unit} onChange={(event) => {
              const next = [...extras];
              next[index] = { ...extra, unit: event.target.value };
              onChange(next);
            }} /></label>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="settings-secondary-btn"
        onClick={() => onChange([...extras, { key: `custom-${extras.length + 1}`, label: 'Custom', amount: 0, unit: 'mg' }])}
      >
        Add another nutrient
      </button>
    </div>
  );
}

function slug(label: string): string {
  const key = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return key || 'custom';
}

function EmailSettings({
  user,
  onChange,
}: {
  user: User;
  onChange: () => Promise<void>;
}) {
  const [email, setEmail] = useState(user.email ?? '');
  const [verified, setVerified] = useState(user.emailVerified);
  const [message, setMessage] = useState<string | null>(null);
  const { busy, run } = useAsyncAction();

  useEffect(() => {
    setEmail(user.email ?? '');
    setVerified(user.emailVerified);
  }, [user.email, user.emailVerified]);

  async function save(): Promise<void> {
    setMessage(null);
    const next = email.trim() || null;
    if (next && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
      setMessage('That doesn\'t look like a valid email address');
      return;
    }
    await run(async () => {
      const result = await api<{ ok: boolean; email: string | null; emailVerified: boolean }>(
        '/api/auth/email',
        { method: 'PUT', body: JSON.stringify({ email: next }) },
      );
      setVerified(result.emailVerified);
      await onChange();
      setMessage(result.email ? 'Verification email sent — check your inbox.' : 'Email removed.');
    }).catch((caught) => {
      setMessage(caught instanceof Error ? caught.message : 'Could not save email');
    });
  }

  async function confirm(token: string): Promise<void> {
    setMessage(null);
    await run(async () => {
      await api('/api/auth/email/verify', { method: 'POST', body: JSON.stringify({ token }) });
      setVerified(true);
      await onChange();
      setMessage('Email verified. You can now use it for password reset.');
    }).catch((caught) => {
      setMessage(caught instanceof Error ? caught.message : 'Could not verify email');
    });
  }

  async function remove(): Promise<void> {
    setMessage(null);
    await run(async () => {
      await api('/api/auth/email', { method: 'DELETE' });
      setEmail('');
      setVerified(false);
      await onChange();
      setMessage('Email removed from your account.');
    }).catch((caught) => {
      setMessage(caught instanceof Error ? caught.message : 'Could not remove email');
    });
  }

  const search = new URLSearchParams(window.location.search);
  const emailToken = search.get('email-token');
  const action = search.get('action');
  const showConfirm = emailToken && action === 'verify' && email;

  return (
    <section className="card">
      <h2>Email for password reset</h2>
      <p className="muted">
        Optional. Add an email so you can reset your own password if you forget it.
        We never use it for anything else.
      </p>
      {showConfirm && (
        <div className="stack">
          <p className="notice">A verification link was sent to <strong>{email}</strong>.</p>
          <button
            type="button"
            className="primary"
            disabled={busy}
            aria-busy={busy}
            onClick={() => confirm(emailToken)}
          >
            Verify email address
          </button>
          <p className="muted">
            Or open the link in the email directly — it expires in 1 hour.
          </p>
        </div>
      )}
      {!showConfirm && (
        <>
          {email ? (
            <div className="stack">
              <p className="muted">
                {verified
                  ? 'Verified email: ' + email
                  : 'Verification pending for: ' + email}
              </p>
              {!verified && (
                <button
                  type="button"
                  className="settings-secondary-btn"
                  disabled={busy}
                  aria-busy={busy}
                  onClick={save}
                >
                  Resend verification email
                </button>
              )}
              <button
                type="button"
                className="danger"
                disabled={busy}
                aria-busy={busy}
                onClick={remove}
              >
                Remove email
              </button>
            </div>
          ) : (
            <form className="card" onSubmit={(event) => { event.preventDefault(); void save(); }}>
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  disabled={busy}
                  required
                />
              </label>
              {message && <p className="notice" role="alert">{message}</p>}
              <button
                type="submit"
                className="primary settings-save-btn"
                disabled={busy}
                aria-busy={busy}
              >
                {busy ? 'Saving…' : 'Add email'}
              </button>
            </form>
          )}
          {message && <p className="notice">{message}</p>}
        </>
      )}
    </section>
  );
}

function OfflineSettings() {
  const [message, setMessage] = useState<string | null>(null);
  const [cachedFoods, setCachedFoods] = useState<Array<{ id: string; name: string; pinned: boolean }>>([]);
  useEffect(() => {
    void (async () => {
      const { listCachedFoods, readPinnedFoodIds } = await import('../offline/db');
      const [foods, pinnedIds] = await Promise.all([listCachedFoods(), readPinnedFoodIds()]);
      const pinned = new Set(pinnedIds);
      setCachedFoods(
        foods
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name))
          .slice(0, 40)
          .map((food) => ({ id: food.id, name: food.name, pinned: pinned.has(food.id) })),
      );
    })();
  }, [message]);
  return (
    <section className="card">
      <h2>Offline use</h2>
      <p className="muted">
        After you open the app online, this device keeps a copy of your library and today&apos;s dashboard for logging without the server. Pending logs upload when you reconnect.
      </p>
      {cachedFoods.length > 0 && (
        <ul className="list compact-list offline-pin-list">
          {cachedFoods.map((food) => (
            <li key={food.id}>
              <span>{food.name}</span>
              <button
                type="button"
                className="linkish"
                onClick={() => void (async () => {
                  const { togglePinnedFoodId } = await import('../offline/db');
                  const pinned = await togglePinnedFoodId(food.id);
                  setCachedFoods((rows) =>
                    rows.map((row) => (row.id === food.id ? { ...row, pinned } : row)),
                  );
                })()}
              >
                {food.pinned ? 'Pinned' : 'Pin for offline'}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="settings-secondary-btn"
        onClick={() => void (async () => {
          const { clearOfflineData } = await import('../offline/db');
          await clearOfflineData();
          setCachedFoods([]);
          setMessage('Offline cache and pending queue cleared on this device.');
        })()}
      >
        Clear offline data on this device
      </button>
      {message && <p className="muted">{message}</p>}
    </section>
  );
}

function PushSettings({ push, onChange }: { push: PushStatus; onChange: (push: PushStatus) => void }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="card">
      <h2>Goal alert notifications</h2>
      <p className="muted">Optional phone notifications when you cross daily goals (after logging a meal). Personal only — not on the family board.</p>
      {!push.configured && (
        <p className="muted">Push is not configured on this server yet (add VAPID keys to the server .env).</p>
      )}
      {push.configured && !push.enabled && (
        <button
          type="button"
          onClick={() => void (async () => {
            try {
              if (!push.publicKey) throw new Error('Missing VAPID public key');
              await enablePushNotifications(push.publicKey);
              const next = await fetchPushStatus();
              onChange(next);
              setMessage('Notifications enabled.');
            } catch (caught) {
              setMessage(caught instanceof Error ? caught.message : 'Could not enable push');
            }
          })()}
        >
          Turn on push alerts
        </button>
      )}
      {push.configured && push.enabled && (
        <div className="stack">
          <p className="muted">{push.subscribed ? 'This device is subscribed.' : 'Preference is on — subscribe this device below.'}</p>
          {!push.subscribed && push.publicKey && (
            <button type="button" onClick={() => void enablePushNotifications(push.publicKey!).then(() => fetchPushStatus().then(onChange))}>
              Subscribe this device
            </button>
          )}
          <button
            type="button"
            onClick={() => void disablePushNotifications().then(() => fetchPushStatus().then((next) => { onChange(next); setMessage('Push alerts turned off.'); }))}
          >
            Turn off push alerts
          </button>
        </div>
      )}
      {message && <p className="notice">{message}</p>}
    </section>
  );
}

function WeightSettings({ weight, onChange }: { weight: WeightStatus; onChange: (weight: WeightStatus) => void }) {
  const enabled = weight.enabled;
  return (
    <section className="card">
      <h2>Weight check-ins</h2>
      <p className="muted">Optional. Only you can see these, and they never appear on the family dashboard.</p>
      {!enabled && <button type="button" onClick={() => void api<{ weight: WeightStatus }>('/api/weight/preference', { method: 'PUT', body: JSON.stringify({ enabled: true, weekday: 1, unit: 'lb' }) }).then((result) => onChange(result.weight))}>Turn on weekly check-ins</button>}
      {enabled && (
        <div className="stack">
          <button type="button" className="linkish" onClick={() => navigate('/weight')}>View weight history</button>
          <label>Reminder day
            <select value={weight.weekday} onChange={(event) => void api<{ weight: WeightStatus }>('/api/weight/preference', { method: 'PUT', body: JSON.stringify({ enabled: true, weekday: Number(event.target.value), unit: weight.unit }) }).then((result) => onChange(result.weight))}>
              {WEEKDAYS.map((day, index) => <option value={index} key={day}>{day}</option>)}
            </select>
          </label>
          <button type="button" onClick={() => void api<{ weight: WeightStatus }>('/api/weight/preference', { method: 'PUT', body: JSON.stringify({ enabled: false, weekday: weight.weekday, unit: weight.unit }) }).then((result) => onChange(result.weight))}>Turn off</button>
          <button className="danger" type="button" onClick={() => void api<{ weight: WeightStatus }>('/api/weight', { method: 'DELETE' }).then((result) => onChange(result.weight))}>Delete saved weights</button>
        </div>
      )}
    </section>
  );
}

function MultiLabelImportSettings({
  value,
  onSave,
}: {
  value: MultiLabelImportDefault | null;
  onSave: (value: MultiLabelImportDefault | null) => Promise<void>;
}) {
  const [choice, setChoice] = useState<MultiLabelImportDefault | 'ask'>(value ?? 'ask');
  const [status, setStatus] = useState<string | null>(null);
  const { busy, run } = useAsyncAction();
  return (
    <section className="card settings-multi-label">
      <h2>Multi-label imports</h2>
      <p className="muted">When a photo or PDF contains several Nutrition Facts panels, choose the default behavior for this household.</p>
      <fieldset className="settings-multi-label-fieldset">
        <legend className="sr-only">Multi-label import default</legend>
        <label className="settings-radio">
          <input
            type="radio"
            name="multi-label-default"
            checked={choice === 'ask'}
            onChange={() => setChoice('ask')}
          />
          Always ask (pick one or import all)
        </label>
        <label className="settings-radio">
          <input
            type="radio"
            name="multi-label-default"
            checked={choice === 'pick_one'}
            onChange={() => setChoice('pick_one')}
          />
          Prefer pick one at a time
        </label>
        <label className="settings-radio">
          <input
            type="radio"
            name="multi-label-default"
            checked={choice === 'import_all'}
            onChange={() => setChoice('import_all')}
          />
          Automatically import all as separate foods
        </label>
      </fieldset>
      <button
        type="button"
        className="settings-secondary-btn"
        disabled={busy}
        aria-busy={busy}
        onClick={() => void run(async () => {
          await onSave(choice === 'ask' ? null : choice);
          setStatus('Saved multi-label default.');
        })}
      >
        {busy ? 'Saving…' : 'Save import default'}
      </button>
      {status && <p className="muted">{status}</p>}
    </section>
  );
}

function MemberForm() {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const { busy, run } = useAsyncAction();
  return (
    <form
      className="settings-subsection settings-member-form"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          setMessage(null);
          const memberName = name.trim();
          await api('/api/users', { method: 'POST', body: JSON.stringify({ name: memberName, password, role: 'member' }) });
          setName('');
          setPassword('');
          setMessage(`${memberName} can sign in with the password you set.`);
        }).catch((caught: unknown) => setMessage(caught instanceof Error ? caught.message : 'Could not add member'));
      }}
    >
      <h3>Add household member</h3>
      <p className="muted">Creates a login for someone who shares this household. Each member has their own daily targets and logs.</p>
      <label>Name<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required disabled={busy} /></label>
      <label>Password<input type="password" value={password} minLength={8} autoComplete="new-password" onChange={(event) => setPassword(event.target.value)} required disabled={busy} /></label>
      {message && <p className="notice" role="status">{message}</p>}
      <div className="settings-form-actions">
        <button type="submit" className="primary settings-save-btn" disabled={busy} aria-busy={busy}>
          {busy ? 'Adding…' : 'Add household member'}
        </button>
      </div>
    </form>
  );
}
