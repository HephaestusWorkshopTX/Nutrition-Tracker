import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { postMealLog } from '../offline/mutations';
import { mergeFoodsCache, readDashboardCache, readTargetsCache, saveDashboardCache } from '../offline/db';
import { FoodLibraryPicker, type LibraryShelf } from '../components/FoodLibraryPicker';
import { useAsyncAction } from '../lib/useAsyncAction';
import { navigate, nowLocalInput } from '../nav';
import { CORE_NUTRIENT_FIELDS, setCoreNutrient, setExtraAt } from '../nutrientFields';
import { DecimalInput } from '../components/DecimalInput';
import { EMPTY_NUTRIENTS, type Food, type MealLog, type Nutrients, type Targets } from '../types';

const SLOTS: MealLog['slot'][] = ['meal', 'side', 'snack', 'dessert', 'drink'];
type LogMode = 'library' | 'quick';

type NutrientField = { key: string; label: string; unit: string };
type Member = { id: string; name: string; nutrientFields?: NutrientField[] };
const MEMBERS_CACHE_KEY = 'household-members';

export function AddLogPage({ currentUserId }: { currentUserId: string | null }) {
  const [mode, setMode] = useState<LogMode>('library');
  const [slot, setSlot] = useState<MealLog['slot']>('meal');
  const [shelf, setShelf] = useState<LibraryShelf>('foods');
  const [food, setFood] = useState<Food | null>(null);
  const [servings, setServings] = useState('1');
  const [eatenAt, setEatenAt] = useState(nowLocalInput());
  const [drinkMl, setDrinkMl] = useState('355');
  const [drinkMlEdited, setDrinkMlEdited] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [entryTotals, setEntryTotals] = useState(false);
  const [quickNutrients, setQuickNutrients] = useState<Nutrients>(EMPTY_NUTRIENTS);
  const [error, setError] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [ownFields, setOwnFields] = useState<NutrientField[] | null>(null);
  const [forUserId, setForUserId] = useState<string | null>(currentUserId);
  const { busy: saveBusy, run: runSave } = useAsyncAction();

  useEffect(() => {
    const toFields = (targets: Targets) => targets.extras.map(({ key, label, unit }) => ({ key, label, unit }));
    void api<{ targets: Targets }>('/api/targets').then((result) => setOwnFields(toFields(result.targets))).catch(async () => {
      const cached = await readTargetsCache();
      if (cached) setOwnFields(toFields(cached));
    });
  }, []);

  useEffect(() => {
    void api<{ users: Member[] }>('/api/users')
      .then((result) => {
        setMembers(result.users);
        void saveDashboardCache(MEMBERS_CACHE_KEY, result.users);
      })
      .catch(async () => {
        const cached = await readDashboardCache<Member[]>(MEMBERS_CACHE_KEY);
        setMembers(cached?.payload ?? []);
      });
  }, []);

  const options = currentUserId && !members.some((member) => member.id === currentUserId)
    ? [{ id: currentUserId, name: '' }, ...members]
    : members;
  const memberFields = members.find((member) => member.id === forUserId)?.nutrientFields;
  const fields = (forUserId === currentUserId ? ownFields : null) ?? memberFields ?? ownFields;
  useEffect(() => {
    if (!fields) return;
    setQuickNutrients((current) => ({
      ...current,
      extras: fields.map((field) => ({
        ...field,
        amount: current.extras.find((extra) => extra.key === field.key)?.amount ?? 0,
      })),
    }));
  }, [fields]);

  useEffect(() => {
    if (food) void mergeFoodsCache([food]);
    setDrinkMlEdited(false);
  }, [food]);

  const libraryDrinkMl = drinkMlEdited || !food ? drinkMl : defaultDrinkMlText(food, servings);

  function editDrinkMl(value: string): void {
    setDrinkMl(value);
    setDrinkMlEdited(true);
  }

  const otherMember = forUserId && forUserId !== currentUserId ? members.find((member) => member.id === forUserId) ?? null : null;
  const target = otherMember ? { userId: otherMember.id } : {};
  const saveLabel = otherMember ? `Add to ${otherMember.name}'s day` : 'Add to today';

  const createHref = shelf === 'foods' ? '/foods/new' : '/recipes/new';
  const createLabel = shelf === 'foods' ? 'New food from label' : 'New recipe';

  async function saveLibrary(): Promise<void> {
    if (!food) return;
    await postMealLog({
      ...target,
      foodId: food.id,
      slot,
      servings: Number(servings),
      eatenAt,
      drinkMl: slot === 'drink' || food.isDrink ? Number(libraryDrinkMl) : null,
    });
    navigate('/');
  }

  async function saveQuick(): Promise<void> {
    await postMealLog({
      ...target,
      adHoc: true,
      name: quickName.trim(),
      slot,
      servings: Number(servings),
      eatenAt,
      entryTotals,
      nutrients: quickNutrients,
      drinkMl: slot === 'drink' ? Number(drinkMl) : null,
    });
    navigate('/');
  }

  function save(): void {
    void runSave(async () => {
      setError(null);
      try {
        if (mode === 'quick') await saveQuick();
        else await saveLibrary();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not save');
      }
    });
  }

  return (
    <div className="page add-log-page">
      <header className="page-layout-span add-log-head">
        <button type="button" className="back-link" onClick={() => navigate('/')}>← Today</button>
        <div className="segmented compact log-mode-tabs" role="group" aria-label="Log type">
        <button type="button" className={mode === 'library' ? 'active' : ''} onClick={() => { setMode('library'); setFood(null); }}>From library</button>
        <button type="button" className={mode === 'quick' ? 'active' : ''} onClick={() => setMode('quick')}>Quick entry</button>
        </div>
        <div className="segmented compact slot-tabs" role="group" aria-label="Meal slot">
        {SLOTS.map((item) => (
          <button type="button" className={item === slot ? 'active' : ''} key={item} onClick={() => setSlot(item)}>
            {item}
          </button>
        ))}
        </div>
        {options.length > 1 && (
          <label className="add-log-for">
            Log for
            <select value={forUserId ?? ''} onChange={(event) => setForUserId(event.target.value)}>
              {options.map((member) => (
                <option key={member.id} value={member.id}>{member.id === currentUserId ? (member.name ? `${member.name} (me)` : 'Me') : member.name}</option>
              ))}
            </select>
          </label>
        )}
      </header>

      {mode === 'library' && !food && (
        <section className="card form-section">
          <div className="library-toolbar-top add-log-toolbar">
            <div className="segmented compact shelf-tabs" role="tablist" aria-label="Library type">
              <button type="button" role="tab" aria-selected={shelf === 'foods'} className={shelf === 'foods' ? 'active' : ''} onClick={() => setShelf('foods')}>Foods</button>
              <button type="button" role="tab" aria-selected={shelf === 'recipes'} className={shelf === 'recipes' ? 'active' : ''} onClick={() => setShelf('recipes')}>Recipes</button>
            </div>
            <button type="button" className="linkish" onClick={() => navigate(createHref)}>{createLabel}</button>
          </div>
          <FoodLibraryPicker shelf={shelf} onSelect={setFood} actionLabel="Log" />
        </section>
      )}

      {mode === 'library' && food && (
        <form className="card form-section" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <div className="form-head">
            <button type="button" className="back-link" onClick={() => setFood(null)}>← Pick another</button>
            <h1>{food.name}</h1>
            <p className="muted">{food.servingLabel} · {Math.round(food.nutrients.calories)} kcal per serving</p>
          </div>
          <label>Servings<input value={servings} onChange={(event) => setServings(event.target.value)} inputMode="decimal" required /></label>
          <label>When<input type="datetime-local" value={eatenAt} onChange={(event) => setEatenAt(event.target.value)} required /></label>
          {(slot === 'drink' || food.isDrink) && (
            <label>Volume (ml)<input value={libraryDrinkMl} onChange={(event) => editDrinkMl(event.target.value)} inputMode="decimal" /></label>
          )}
          {error && <p className="notice">{error}</p>}
          <button className="primary form-save" type="submit" disabled={saveBusy} aria-busy={saveBusy}>
            {saveBusy ? 'Adding…' : saveLabel}
          </button>
        </form>
      )}

      {mode === 'quick' && (
        <form className="card form-section add-log-quick-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <h1>Quick entry</h1>
          <p className="muted">Log once without saving to your library.</p>
          <label>Name<input value={quickName} onChange={(event) => setQuickName(event.target.value)} required /></label>
          <label>Servings<input value={servings} onChange={(event) => setServings(event.target.value)} inputMode="decimal" required /></label>
          <label className="checkbox-row">
            <input type="checkbox" checked={entryTotals} onChange={(event) => setEntryTotals(event.target.checked)} />
            Numbers below are totals for this log (not per serving)
          </label>
          <fieldset className="nutrient-fields">
            <legend>{entryTotals ? 'Totals for this entry' : 'Per serving'}</legend>
            {CORE_NUTRIENT_FIELDS.map((field) => (
              <label key={field.key} className="nutrient-field">
                <span>{field.label}</span>
                <span className="nutrient-input-wrap">
                  <DecimalInput
                    step={field.step}
                    value={quickNutrients[field.key]}
                    onValueChange={(value) => setQuickNutrients(setCoreNutrient(quickNutrients, field.key, value))}
                  />
                  <span className="nutrient-unit">{field.key === 'calories' ? 'kcal' : field.key === 'sodium' ? 'mg' : 'g'}</span>
                </span>
              </label>
            ))}
            {quickNutrients.extras.map((extra, index) => (
              <label key={`${extra.key}-${index}`} className="nutrient-field">
                <span>{extra.label}</span>
                <span className="nutrient-input-wrap">
                  <DecimalInput
                    step="0.1"
                    value={extra.amount}
                    onValueChange={(value) => setQuickNutrients(setExtraAt(quickNutrients, index, value))}
                  />
                  <span className="nutrient-unit">{extra.unit}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <label>When<input type="datetime-local" value={eatenAt} onChange={(event) => setEatenAt(event.target.value)} required /></label>
          {slot === 'drink' && (
            <label>Volume (ml)<input value={drinkMl} onChange={(event) => setDrinkMl(event.target.value)} /></label>
          )}
          {error && <p className="notice">{error}</p>}
          <button className="primary form-save" type="submit" disabled={saveBusy} aria-busy={saveBusy}>
            {saveBusy ? 'Adding…' : saveLabel}
          </button>
        </form>
      )}
    </div>
  );
}

const DEFAULT_DRINK_ML = 355;

/** The food's saved volume × servings, so a 500 ml bottle logs 500 ml unless the user changes it. */
function defaultDrinkMlText(food: Pick<Food, 'drinkMl'>, servings: string): string {
  const count = Number(servings);
  if (!food.drinkMl || food.drinkMl <= 0) return String(DEFAULT_DRINK_ML);
  return String(Math.round(food.drinkMl * (Number.isFinite(count) && count > 0 ? count : 1)));
}
