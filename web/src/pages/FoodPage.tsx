import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import { FoodImportPanel, type FoodImportStatus } from '../components/FoodImportPanel';
import type { ImportProgressState } from '../components/ImportProgress';
import { AddIngredientDialog, type CustomIngredientDraft } from '../components/AddIngredientDialog';
import { OnlineIngredientPicker } from '../components/OnlineIngredientPicker';
import { RecipeImportCard } from '../components/RecipeImportCard';
import { instructionsToSteps, RecipeStepsEditor, stepsToInstructions } from '../components/RecipeStepsEditor';
import { createImportProgressRunner } from '../lib/runImportWithProgress';
import { useAsyncAction } from '../lib/useAsyncAction';
import {
  IMAGE_IMPORT_STEPS,
  PDF_IMPORT_STEPS,
  RECIPE_CARD_IMAGE_IMPORT_STEPS,
  RECIPE_CARD_PDF_IMPORT_STEPS,
  URL_IMPORT_STEPS,
} from '../lib/importProcessingSteps';
import { missingExtraImportNotes, partialLabelImportHint } from '../components/LabelCaptureHints';
import type { ImportFieldReviewMap } from '../importFieldReview';
import { FoodLibraryPicker } from '../components/FoodLibraryPicker';
import { RemoveButton } from '../components/RemoveButton';
import { kitLineKeyFromText } from '../kitLineKey';
import { composeIngredientName, ingredientUnitOptions, parseIngredientParts } from '../lib/ingredientLine';
import { navigate } from '../nav';
import {
  addLabelExtra,
  CORE_NUTRIENT_FIELDS,
  missingLabelExtras,
  removeExtraAt,
  setCoreNutrient,
  setCoreUnit,
  setExtraAt,
  setExtraUnitAt,
  unitOptionsFor,
} from '../nutrientFields';
import {
  canonicalizeCoreNutrients,
  DEFAULT_CORE_NUTRIENT_UNITS,
  displayCoreNutrients,
  type CoreNutrientUnits,
} from '../nutrientUnits';
import { supportsNativeLabelCamera } from '../lib/cameraCapture';
import { DecimalInput } from '../components/DecimalInput';
import { EMPTY_NUTRIENTS, PROTEIN_TAGS, type Food, type IngredientMeasure, type MultiLabelImportDefault, type Nutrients, type ProteinTag, type Session } from '../types';

type FoodPageProps = { custom?: boolean; editId?: string | null };

type RecipeCardImport = {
  name: string;
  brand: string | null;
  makesServings: number;
  servingLabel: string;
  nutrients: Nutrients;
  ingredients: Array<{ name: string; servings: number }>;
  instructions: string;
};

type LabelPanelImport = {
  index: number;
  preview: string;
  draft: {
    nutrients: Nutrients;
    servingLabel: string;
    servingsPerContainer: number | null;
    kind: 'packaged' | 'restaurant';
  };
  fieldReview?: ImportFieldReviewMap;
  warning?: string | null;
};

type ImportResult = {
  uploadId: string | null;
  kind?: 'pdf' | 'image';
  textPreview?: string | null;
  draft: { nutrients: Nutrients; servingLabel: string; servingsPerContainer: number | null };
  candidates: string[];
  menuItems?: Array<{ name: string; servingLabel: string; nutrients: Nutrients }>;
  warning: string | null;
  fieldReview?: ImportFieldReviewMap;
  recipeCard?: RecipeCardImport | null;
  recipeCards?: RecipeCardImport[];
  labelPanels?: LabelPanelImport[];
};

type ImportStatus = FoodImportStatus;

export function FoodPage({ custom = false, editId = null }: FoodPageProps) {
  return custom ? <RecipeEditor editId={editId} /> : <FoodEditor editId={editId} />;
}

function planReturnHref(): string | null {
  const params = new URLSearchParams(window.location.search);
  if (params.get('from') !== 'plan') return null;
  const week = params.get('week');
  return `/plan${week ? `?week=${encodeURIComponent(week)}` : ''}`;
}

function FoodEditor({ editId }: { editId: string | null }) {
  const [nutrients, setNutrients] = useState<Nutrients>(EMPTY_NUTRIENTS);
  const [nutrientUnits, setNutrientUnits] = useState<CoreNutrientUnits>({ ...DEFAULT_CORE_NUTRIENT_UNITS });
  const [servingsPerContainer, setServingsPerContainer] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [serving, setServing] = useState('1 serving');
  const [isDrink, setIsDrink] = useState(false);
  const [drinkMl, setDrinkMl] = useState('355');
  const [proteinTags, setProteinTags] = useState<ProteinTag[]>([]);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [menuItems, setMenuItems] = useState<Array<{ name: string; servingLabel: string; nutrients: Nutrients }>>([]);
  const [menuFilter, setMenuFilter] = useState('');
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [importKind, setImportKind] = useState<'pdf' | 'image' | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [foodKind, setFoodKind] = useState<'packaged' | 'restaurant'>('packaged');
  const [importUrl, setImportUrl] = useState('');
  const [importStatus, setImportStatus] = useState<ImportStatus | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const [importFieldReview, setImportFieldReview] = useState<ImportFieldReviewMap | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [batchSelect, setBatchSelect] = useState(false);
  const [selectedCandidates, setSelectedCandidates] = useState<Set<string>>(() => new Set());
  const [stubBusy, setStubBusy] = useState(false);
  const [labelPanels, setLabelPanels] = useState<LabelPanelImport[]>([]);
  const [importAllBusy, setImportAllBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(editId));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [nativeLabelCamera] = useState(() => supportsNativeLabelCamera());
  const exitToPlan = planReturnHref();
  const importRunner = useMemo(() => createImportProgressRunner(setImportProgress), []);
  const { busy: saveBusy, run: runSave } = useAsyncAction();
  const multiLabelDefaultRef = useRef<MultiLabelImportDefault | null>(null);
  const pendingAutoImportAll = useRef(false);

  useEffect(() => {
    void api<Session>('/api/session').then((session) => {
      multiLabelDefaultRef.current = session.household?.multiLabelImportDefault ?? null;
    });
  }, []);

  useEffect(() => {
    if (!pendingAutoImportAll.current || labelPanels.length <= 1 || importAllBusy) return;
    pendingAutoImportAll.current = false;
    void importAllLabelPanels();
  }, [labelPanels, importAllBusy]);

  useEffect(() => {
    if (!editId) return;
    void api<{ food: Food }>(`/api/foods/${editId}`).then((result) => {
      const food = result.food;
      setName(food.name);
      setBrand(food.brand ?? '');
      setServing(food.servingLabel);
      setServingsPerContainer(food.servingsPerContainer != null ? String(food.servingsPerContainer) : '');
      setNutrientUnits(food.nutrientUnits ?? { ...DEFAULT_CORE_NUTRIENT_UNITS });
      setNutrients({
        ...displayCoreNutrients(food.nutrients, food.nutrientUnits ?? DEFAULT_CORE_NUTRIENT_UNITS),
        extras: food.nutrients.extras,
      });
      setIsDrink(food.isDrink);
      setDrinkMl(food.drinkMl ? String(food.drinkMl) : '355');
      setProteinTags((food.proteinTags ?? []).filter((tag): tag is ProteinTag => (PROTEIN_TAGS as readonly string[]).includes(tag)));
      setLoading(false);
    }).catch(() => setSaveError('Could not load this food'));
  }, [editId]);

  function clearImportFieldReviewKey(key: string): void {
    setImportFieldReview((prev) => {
      if (!prev?.[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return Object.keys(next).length > 0 ? next : null;
    });
  }

  function applyImport(result: ImportResult): void {
    setUploadId(result.uploadId);
    setImportFieldReview(result.fieldReview ?? null);
    setImportKind(result.kind ?? null);
    setTextPreview(result.textPreview ?? null);
    const panels = result.labelPanels ?? [];
    setLabelPanels(panels);
    if (panels.length > 1) {
      setCandidates([]);
      setMenuItems([]);
      if (multiLabelDefaultRef.current === 'import_all') {
        pendingAutoImportAll.current = true;
        setImportStatus({
          kind: 'ok',
          text: result.warning ?? `Found ${panels.length} labels — importing all per household default…`,
        });
      } else {
        setImportStatus({
          kind: 'warn',
          text: result.warning ?? `Found ${panels.length} nutrition labels. Pick one to edit, or import all as separate foods.`,
        });
      }
      return;
    }
    if (result.kind === 'pdf' && (result.candidates.length > 0 || (result.menuItems?.length ?? 0) === 0)) {
      setFoodKind('restaurant');
    }
    setCandidates(result.candidates);
    const items = result.menuItems ?? [];
    setMenuItems(items);
    setMenuFilter('');
    if (items.length > 0) {
      setName('');
      setNutrients(EMPTY_NUTRIENTS);
      setServing('1 serving');
      setImportStatus({
        kind: result.warning ? 'warn' : 'ok',
        text: result.warning ?? 'Pick a menu item below, then review and save.',
      });
      return;
    }
    setNutrients(result.draft.nutrients);
    setServing(result.draft.servingLabel);
    setServingsPerContainer(
      result.draft.servingsPerContainer != null ? String(result.draft.servingsPerContainer) : '',
    );
    const emptyNutrition = result.draft.nutrients.calories === 0 && result.draft.nutrients.protein === 0;
    if (result.warning) {
      const extra = partialLabelImportHint(result.draft.nutrients, result.fieldReview);
      setImportStatus({ kind: 'warn', text: extra ? `${result.warning} ${extra}` : result.warning });
      return;
    }
    if (emptyNutrition && result.candidates.length > 0) {
      setImportStatus({ kind: 'ok', text: 'Tap a name suggestion, then enter nutrition facts below.' });
      return;
    }
    if (emptyNutrition) {
      setImportStatus({
        kind: 'warn',
        text: 'No nutrition values detected. Enter them below or try another file or URL.',
      });
      return;
    }
    const partial = partialLabelImportHint(result.draft.nutrients, result.fieldReview);
    setImportStatus({
      kind: partial ? 'warn' : 'ok',
      text: partial ?? 'Values filled below — review and save.',
    });
  }

  function pickMenuItem(item: { name: string; servingLabel: string; nutrients: Nutrients }): void {
    setName(item.name);
    setServing(item.servingLabel);
    setNutrients(item.nutrients);
    setFoodKind('restaurant');
    setImportStatus({ kind: 'ok', text: 'Menu item applied — review and save.' });
  }

  function pickCandidate(candidate: string): void {
    setName(candidate);
    setFoodKind('restaurant');
    setImportStatus({ kind: 'ok', text: `“${candidate}” — add nutrition facts below, then save.` });
  }

  function applyLabelPanel(panel: LabelPanelImport): void {
    setLabelPanels([]);
    setFoodKind(panel.draft.kind);
    setNutrients(panel.draft.nutrients);
    setServing(panel.draft.servingLabel);
    setServingsPerContainer(
      panel.draft.servingsPerContainer != null ? String(panel.draft.servingsPerContainer) : '',
    );
    setImportFieldReview(panel.fieldReview ?? null);
    setImportStatus({ kind: 'ok', text: `Label ${panel.index + 1} loaded — review and save.` });
  }

  async function importAllLabelPanels(): Promise<void> {
    if (labelPanels.length === 0) return;
    setImportAllBusy(true);
    setSaveError(null);
    const source = importKind === 'pdf' ? 'pdf' as const : 'image' as const;
    try {
      for (const panel of labelPanels) {
        const canonicalCore = canonicalizeCoreNutrients(panel.draft.nutrients, nutrientUnits);
        await api('/api/foods', {
          method: 'POST',
          body: JSON.stringify({
            name: `Imported label ${panel.index + 1}`,
            brand: null,
            kind: panel.draft.kind,
            servingLabel: panel.draft.servingLabel,
            servingsPerContainer: panel.draft.servingsPerContainer,
            nutrients: { ...canonicalCore, extras: panel.draft.nutrients.extras, units: nutrientUnits },
            isDrink: false,
            drinkMl: null,
            isFavorite: false,
            source,
            uploadId: panel.index === 0 ? uploadId ?? undefined : undefined,
          }),
        });
      }
      setLabelPanels([]);
      navigate(exitToPlan ?? '/library?shelf=foods');
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : 'Could not import all labels');
    } finally {
      setImportAllBusy(false);
    }
  }

  function toggleCandidate(candidate: string): void {
    setSelectedCandidates((prev) => {
      const next = new Set(prev);
      if (next.has(candidate)) next.delete(candidate);
      else next.add(candidate);
      return next;
    });
  }

  async function createStubFoods(): Promise<void> {
    const names = [...selectedCandidates];
    if (names.length === 0) return;
    setStubBusy(true);
    setSaveError(null);
    try {
      await api('/api/foods/stubs', {
        method: 'POST',
        body: JSON.stringify({
          names,
          uploadId,
          source: importKind === 'pdf' ? 'pdf' : 'manual',
        }),
      });
      setImportStatus({ kind: 'ok', text: `Created ${names.length} placeholder foods — add nutrition in Library.` });
      setSelectedCandidates(new Set());
      setBatchSelect(false);
      navigate('/library');
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : 'Could not create placeholders');
    } finally {
      setStubBusy(false);
    }
  }

  async function importLink(): Promise<void> {
    const url = importUrl.trim();
    if (!url) {
      setImportStatus({ kind: 'warn', text: 'Paste a link first.' });
      return;
    }
    setImportStatus(null);
    setSaveError(null);
    try {
      const result = await importRunner.runUrlImport<ImportResult>(url, URL_IMPORT_STEPS);
      applyImport(result);
    } catch (caught) {
      setImportStatus({ kind: 'err', text: caught instanceof Error ? caught.message : 'Import failed' });
    }
  }

  async function uploadFile(file: File): Promise<void> {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const processSteps = isPdf ? PDF_IMPORT_STEPS : IMAGE_IMPORT_STEPS;
    setImportStatus(null);
    setSaveError(null);
    try {
      const result = await importRunner.runFileImport<ImportResult>(file, processSteps, {
        pdf: 'Uploading PDF…',
        image: 'Uploading photo…',
      });
      applyImport(result);
    } catch (caught) {
      setImportStatus({ kind: 'err', text: caught instanceof Error ? caught.message : 'Import failed' });
    }
  }

  const importBusy = importProgress !== null;

  function save(event: { preventDefault: () => void }): void {
    event.preventDefault();
    void runSave(async () => {
    const source = uploadId
      ? (importKind === 'pdf' ? 'pdf' as const : 'image' as const)
      : 'manual' as const;
    const canonicalCore = canonicalizeCoreNutrients(nutrients, nutrientUnits);
    const payload = {
      name,
      brand: brand || null,
      kind: foodKind,
      servingLabel: serving,
      servingsPerContainer: servingsPerContainer.trim() ? Number(servingsPerContainer) : null,
      nutrients: { ...canonicalCore, extras: nutrients.extras, units: nutrientUnits },
      isDrink,
      drinkMl: isDrink ? Number(drinkMl) : null,
      isFavorite: false,
      proteinTags,
      source,
      uploadId: uploadId ?? undefined,
    };
    try {
      if (editId) {
        await api(`/api/foods/${editId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await api('/api/foods', { method: 'POST', body: JSON.stringify(payload) });
      }
      navigate(exitToPlan ?? '/library?shelf=foods');
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : 'Could not save');
    }
    });
  }

  if (loading) return <p className="page">Loading…</p>;

  return (
    <form className="page food-form" onSubmit={(event) => save(event)}>
      <header className="form-head">
        <button type="button" className="back-link" onClick={() => navigate(exitToPlan ?? '/library?shelf=foods')}>{exitToPlan ? '← Plan' : '← Foods'}</button>
        <h1>{editId ? 'Edit food' : 'Add food'}</h1>
      </header>

      <div className="food-form-layout">
        <div className="food-form-column food-form-column-import">
          <FoodImportPanel
            nativeLabelCamera={nativeLabelCamera}
            importBusy={importBusy}
            importUrl={importUrl}
            onImportUrlChange={setImportUrl}
            onImportLink={() => void importLink()}
            onUploadFile={(file) => void uploadFile(file)}
            onImportStatus={setImportStatus}
            importProgress={importProgress}
            importStatus={importStatus}
            cameraInputRef={cameraInputRef}
            fileInputRef={fileInputRef}
          >
        {(textPreview || (importKind === 'pdf' && candidates.length > 0)) && (
          <div className="pdf-review">
            <h3 className="form-section-title">Menu PDF review</h3>
            <p className="muted">Pick a dish name, then fill in nutrition from the sheet.</p>
            {textPreview && (
              <details className="pdf-text-preview">
                <summary>Extracted text</summary>
                <pre>{textPreview}</pre>
              </details>
            )}
          </div>
        )}
        {menuItems.length > MENU_FILTER_MIN_ITEMS && (
          <label className="menu-pick-filter">
            Filter {menuItems.length} menu items
            <input type="search" value={menuFilter} onChange={(event) => setMenuFilter(event.target.value)} placeholder="e.g. turkey 8&quot;" />
          </label>
        )}
        {menuItems.length > 0 && (
          <ul className="library-list compact-list menu-pick-list">
            {filterMenuItems(menuItems, menuFilter).map((item) => (
              <li key={item.name}>
                <button type="button" className="library-item" onClick={() => pickMenuItem(item)}>
                  <span className="library-item-text">
                    <span className="library-item-title">{item.name}</span>
                    <span className="library-item-meta">{item.servingLabel} · {Math.round(item.nutrients.protein)} g protein</span>
                  </span>
                  <span className="library-item-kcal">{Math.round(item.nutrients.calories)} kcal</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {labelPanels.length > 1 && (
          <div className="label-panel-pick">
            <h3 className="form-section-title">Multiple nutrition labels</h3>
            <p className="muted">This photo or PDF has {labelPanels.length} labels. Pick one to edit, or save each as its own food.</p>
            <ul className="library-list compact-list menu-pick-list">
              {labelPanels.map((panel) => (
                <li key={panel.index}>
                  <button type="button" className="library-item" onClick={() => applyLabelPanel(panel)}>
                    <span className="library-item-text">
                      <span className="library-item-title">Label {panel.index + 1}</span>
                      <span className="library-item-meta">{panel.preview}</span>
                    </span>
                    <span className="library-item-kcal">
                      {panel.warning ? 'Needs review' : `${Math.round(panel.draft.nutrients.calories)} kcal`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="settings-secondary-btn"
              disabled={importAllBusy}
              onClick={() => void importAllLabelPanels()}
            >
              {importAllBusy ? 'Importing…' : `Import all ${labelPanels.length} as separate foods`}
            </button>
          </div>
        )}
        {labelPanels.length <= 1 && menuItems.length === 0 && candidates.length > 0 && (
          <div className="pdf-candidate-batch">
            <div className="library-toolbar-top">
              <p className="muted">Name suggestions from the PDF</p>
              <button
                type="button"
                className="linkish"
                onClick={() => {
                  setBatchSelect((value) => !value);
                  setSelectedCandidates(new Set());
                }}
              >
                {batchSelect ? 'Single pick' : 'Select multiple'}
              </button>
            </div>
            <div className="chip-row">
              {candidates.map((item) => (
                <button
                  type="button"
                  className={`chip${batchSelect && selectedCandidates.has(item) ? ' active' : ''}`}
                  key={item}
                  aria-pressed={batchSelect ? selectedCandidates.has(item) : undefined}
                  onClick={() => (batchSelect ? toggleCandidate(item) : pickCandidate(item))}
                >
                  {item}
                </button>
              ))}
            </div>
            {batchSelect && (
              <button
                type="button"
                className="settings-secondary-btn"
                disabled={stubBusy || selectedCandidates.size === 0}
                onClick={() => void createStubFoods()}
              >
                {stubBusy ? 'Creating…' : `Create ${selectedCandidates.size || ''} placeholders`.trim()}
              </button>
            )}
          </div>
        )}
          </FoodImportPanel>
        </div>

        <div className="food-form-column food-form-column-manual">
          <section className="card form-section">
            <h2 className="form-section-title">Food details</h2>
            <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
            <div className="form-row-2">
              <label>Brand<input value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Optional" /></label>
              <label className={importFieldClass(importFieldReview, 'servingLabel')}>
                Serving size
                <ImportFieldHint entry={importFieldReview?.servingLabel} />
                <input
                  value={serving}
                  onChange={(event) => {
                    clearImportFieldReviewKey('servingLabel');
                    setServing(event.target.value);
                  }}
                  required
                  aria-invalid={importFieldReview?.servingLabel?.status === 'missing'}
                />
              </label>
            </div>
            <label className={importFieldClass(importFieldReview, 'servingsPerContainer')}>
              Servings per container
              <ImportFieldHint entry={importFieldReview?.servingsPerContainer} />
              <input
                type="number"
                min="0.25"
                step="0.25"
                placeholder="Optional — e.g. 1 for a single-serve bottle"
                value={servingsPerContainer}
                onChange={(event) => {
                  clearImportFieldReviewKey('servingsPerContainer');
                  setServingsPerContainer(event.target.value);
                }}
                aria-invalid={importFieldReview?.servingsPerContainer?.status === 'missing'}
              />
            </label>
            <label className="checkbox-inline">
              <input type="checkbox" checked={isDrink} onChange={(event) => setIsDrink(event.target.checked)} />
              <span>Counts as a drink (hydration)</span>
            </label>
            {isDrink && <label>Volume (ml)<input value={drinkMl} onChange={(event) => setDrinkMl(event.target.value)} /></label>}
            <fieldset className="protein-tags-field">
              <legend className="muted">Protein tags (for meal-plan shuffling)</legend>
              <div className="protein-tags-row">
                {PROTEIN_TAGS.map((tag) => (
                  <label key={tag} className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={proteinTags.includes(tag)}
                      onChange={(event) => setProteinTags((prev) => event.target.checked ? [...prev, tag] : prev.filter((item) => item !== tag))}
                    />
                    <span>{tag}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          {missingExtraImportNotes(importFieldReview).length > 0 && (
            <ul className="import-field-gaps" role="status">
              {missingExtraImportNotes(importFieldReview).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}

          <section className="card form-section">
            <NutrientFields
              nutrients={nutrients}
              units={nutrientUnits}
              fieldReview={importFieldReview}
              onChange={setNutrients}
              onUnitsChange={setNutrientUnits}
              onFieldEdited={clearImportFieldReviewKey}
            />
          </section>

          {saveError && <p className="notice">{saveError}</p>}
          <button className="primary form-save" type="submit" disabled={saveBusy} aria-busy={saveBusy}>
            {saveBusy ? 'Saving…' : 'Save food'}
          </button>
        </div>
      </div>
    </form>
  );
}

type MealKitEcosystem = { id: string; name: string; mappingCount: number };

type KitSheetMapping = {
  nameKey: string;
  kitLineName: string;
  shopEquivalentFoodId: string | null;
  shopEquivalentLabel: string | null;
  nutritionFoodId: string | null;
};

type RecipeEditorLine = {
  foodId: string | null;
  name: string;
  /** Editable quantity text for unlinked lines ("1/2", "2", "½"); '' when unset. */
  quantity: string;
  /** Editable unit for unlinked lines ('cup', 'unit', …). */
  unit: string;
  servings: number;
  servingLabel: string;
  componentRole: 'main' | 'side' | null;
  shopEquivalentFoodId: string | null;
  shopEquivalentLabel: string;
  /** Prep note shown small ("melted", "divided"). */
  notes: string;
  /** Alternate measures ("470 g" next to "2 cups"). */
  altMeasurements: IngredientMeasure[];
};

/** Stored line text: recompose editable qty+unit+name (linked lines keep their fields too, so nothing is lost on unlink). */
function fullLineName(line: RecipeEditorLine): string {
  return composeIngredientName({ name: line.name, quantity: line.quantity, unit: line.unit });
}

/** True when any core macro/fiber/sodium nutrient is non-zero. */
function hasRecipeNutrients(nutrients: Nutrients): boolean {
  return (
    nutrients.calories > 0
    || nutrients.protein > 0
    || nutrients.carbs > 0
    || nutrients.fat > 0
    || nutrients.fiber > 0
    || nutrients.sodium > 0
  );
}

function RecipeEditor({ editId }: { editId: string | null }) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [mealKitEcosystemId, setMealKitEcosystemId] = useState<string | null>(null);
  const [proteinTags, setProteinTags] = useState<ProteinTag[]>([]);
  const [ecosystems, setEcosystems] = useState<MealKitEcosystem[]>([]);
  const [makesServings, setMakesServings] = useState('1');
  const [steps, setSteps] = useState<string[]>([]);
  const [labelNutrients, setLabelNutrients] = useState<Nutrients>(EMPTY_NUTRIENTS);
  const [showNutrition, setShowNutrition] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [bookletCards, setBookletCards] = useState<RecipeCardImport[]>([]);
  const [bookletIndex, setBookletIndex] = useState(0);
  const [bookletSaved, setBookletSaved] = useState<number[]>([]);
  const [importUrl, setImportUrl] = useState('');
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const recipeImportRunner = useMemo(() => createImportProgressRunner(setImportProgress), []);
  const { busy: recipeSaveBusy, run: runRecipeSave } = useAsyncAction();
  const [lines, setLines] = useState<RecipeEditorLine[]>([]);
  const [kitMappings, setKitMappings] = useState<Array<KitSheetMapping & { id: string }>>([]);
  const [addIngredientOpen, setAddIngredientOpen] = useState(false);
  const [shopPickIndex, setShopPickIndex] = useState<number | null>(null);
  const [nutritionPickIndex, setNutritionPickIndex] = useState<number | null>(null);
  const [nutritionPickSource, setNutritionPickSource] = useState<'library' | 'online'>('library');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(editId));
  const exitToPlan = planReturnHref();

  useEffect(() => {
    void api<{ ecosystems: MealKitEcosystem[] }>('/api/meal-kits').then((result) => setEcosystems(result.ecosystems));
  }, []);

  useEffect(() => {
    if (!mealKitEcosystemId) {
      setKitMappings([]);
      return;
    }
    void api<{ mappings: Array<KitSheetMapping & { id: string }> }>(`/api/meal-kits/${mealKitEcosystemId}/mappings`)
      .then((result) => setKitMappings(result.mappings))
      .catch(() => setKitMappings([]));
  }, [mealKitEcosystemId]);

  /** What the server will rename this line to on save, or null when nothing changes. */
  function kitCanonicalSuggestion(line: RecipeEditorLine): string | null {
    if (kitMappings.length === 0) return null;
    const composed = fullLineName(line);
    const key = kitLineKeyFromText(composed);
    const map = key ? kitMappings.find((row) => row.nameKey === key) : undefined;
    if (!map) return null;
    const parts = parseIngredientParts(composed);
    const canonical = parseIngredientParts(map.kitLineName).name || map.kitLineName.trim();
    if (!canonical) return null;
    const suggested = composeIngredientName({ name: canonical, quantity: parts.quantity, unit: parts.unit });
    return suggested === composed ? null : suggested;
  }

  async function applyEcosystemMappings(ecosystemId: string, current: RecipeEditorLine[]): Promise<RecipeEditorLine[]> {
    const result = await api<{ mappings: Array<KitSheetMapping & { id: string }> }>(`/api/meal-kits/${ecosystemId}/mappings`);
    setKitMappings(result.mappings);
    const byKey = new Map(result.mappings.map((row) => [row.nameKey, row]));
    const next: RecipeEditorLine[] = [];
    for (const line of current) {
      const key = kitLineKeyFromText(fullLineName(line));
      const map = key ? byKey.get(key) : undefined;
      if (!map) {
        next.push(line);
        continue;
      }
      let servingLabel = line.servingLabel;
      const nutritionId = line.foodId ?? map.nutritionFoodId;
      if (!line.foodId && map.nutritionFoodId) {
        const hit = await api<{ food: Food }>(`/api/foods/${map.nutritionFoodId}`);
        servingLabel = hit.food.servingLabel;
      }
      let shopLabel = line.shopEquivalentLabel;
      if (!line.shopEquivalentFoodId && !shopLabel.trim() && map.shopEquivalentFoodId) {
        const hit = await api<{ food: Food }>(`/api/foods/${map.shopEquivalentFoodId}`);
        shopLabel = hit.food.name;
      } else if (!shopLabel.trim() && map.shopEquivalentLabel) {
        shopLabel = map.shopEquivalentLabel;
      }
      const kitParts = parseIngredientParts(map.kitLineName);
      next.push({
        ...line,
        name: kitParts.name,
        quantity: kitParts.quantity || line.quantity,
        unit: kitParts.quantity ? kitParts.unit : line.unit,
        foodId: nutritionId,
        servingLabel,
        shopEquivalentFoodId: line.shopEquivalentFoodId ?? map.shopEquivalentFoodId,
        shopEquivalentLabel: line.shopEquivalentLabel || shopLabel,
      });
    }
    return next;
  }

  useEffect(() => {
    if (!editId) return;
    void api<{ food: Food }>(`/api/foods/${editId}`).then(async (result) => {
      const food = result.food;
      setName(food.name);
      setBrand(food.brand ?? '');
      setMealKitEcosystemId(food.mealKitEcosystemId);
      setProteinTags((food.proteinTags ?? []).filter((tag): tag is ProteinTag => (PROTEIN_TAGS as readonly string[]).includes(tag)));
      setMakesServings(String(food.makesServings));
      setSteps(instructionsToSteps(food.instructions));
      setLabelNutrients(food.nutrients);
      if (hasRecipeNutrients(food.nutrients)) setShowNutrition(true);
      const nextLines = await Promise.all(food.ingredients.map(async (line) => {
        let shopLabel = line.shopEquivalentLabel ?? '';
        if (line.shopEquivalentFoodId) {
          const equiv = await api<{ food: Food }>(`/api/foods/${line.shopEquivalentFoodId}`);
          if (!shopLabel) shopLabel = equiv.food.name;
        }
        // Legacy rows may still carry "(melted)"/"(470 g)" inside the stored
        // name — split them into the notes/alternates fields on load.
        const parts = parseIngredientParts(line.name);
        const mergedNotes = (line.notes ?? '').trim() || parts.notes;
        const mergedAlts = (line.altMeasurements ?? []).length > 0 ? line.altMeasurements! : parts.alternates;
        const base = {
          servings: line.servings,
          componentRole: line.componentRole ?? null,
          shopEquivalentFoodId: line.shopEquivalentFoodId,
          shopEquivalentLabel: shopLabel,
          notes: mergedNotes,
          altMeasurements: mergedAlts,
        };
        if (line.childFoodId) {
          const hit = await api<{ food: Food }>(`/api/foods/${line.childFoodId}`);
          return { foodId: line.childFoodId, name: parts.name, quantity: parts.quantity, unit: parts.unit, servingLabel: hit.food.servingLabel, ...base };
        }
        return { foodId: null, name: parts.name, quantity: parts.quantity, unit: parts.unit, servingLabel: '1 item', ...base };
      }));
      setLines(nextLines);
      setLoading(false);
    }).catch(() => setError('Could not load this recipe'));
  }, [editId]);

  const excludeIds = editId ? new Set([editId]) : undefined;

  function addLibraryIngredient(food: Food): void {
    setLines((prev) => {
      const index = prev.findIndex((line) => line.foodId === food.id);
      if (index >= 0) {
        const next = [...prev];
        next[index] = { ...next[index], servings: next[index].servings + 1 };
        return next;
      }
      return [...prev, {
        foodId: food.id,
        name: food.name,
        quantity: '',
        unit: 'unit',
        servings: 1,
        servingLabel: food.servingLabel,
        componentRole: null,
        shopEquivalentFoodId: null,
        shopEquivalentLabel: '',
        notes: '',
        altMeasurements: [],
      }];
    });
  }

  function addCustomIngredient(draft: CustomIngredientDraft): void {
    setLines((prev) => [
      ...prev,
      {
        foodId: null,
        name: draft.name,
        quantity: draft.quantity,
        unit: draft.unit,
        servings: 1,
        servingLabel: '1 item',
        componentRole: null,
        shopEquivalentFoodId: null,
        shopEquivalentLabel: '',
        notes: draft.notes,
        altMeasurements: draft.altMeasurements,
      },
    ]);
  }

  function recipeCardLines(card: RecipeCardImport): RecipeEditorLine[] {
    return card.ingredients.map((line) => {
      const parts = parseIngredientParts(line.name);
      return {
        foodId: null,
        name: parts.name,
        quantity: parts.quantity,
        unit: parts.unit,
        servings: line.servings,
        servingLabel: '1 item',
        componentRole: null,
        shopEquivalentFoodId: null,
        shopEquivalentLabel: '',
        notes: parts.notes,
        altMeasurements: parts.alternates,
      };
    });
  }

  function ecosystemForBrand(ecos: MealKitEcosystem[], brandName: string | null): MealKitEcosystem | undefined {
    if (!brandName) return undefined;
    return ecos.find((eco) => eco.name.localeCompare(brandName, undefined, { sensitivity: 'accent' }) === 0);
  }

  async function importAllBookletCards(): Promise<void> {
    const pending = bookletCards.map((_card, index) => index).filter((index) => !bookletSaved.includes(index));
    if (pending.length === 0) return;
    setImportStatus(null);
    setImportError(null);
    setError(null);
    const saved = [...bookletSaved];
    const failures: string[] = [];
    try {
      const { ecosystems: ecos } = await api<{ ecosystems: MealKitEcosystem[] }>('/api/meal-kits');
      for (const [position, index] of pending.entries()) {
        const card = bookletCards[index]!;
        setImportProgress({
          phase: 'process',
          percent: Math.round((position / pending.length) * 100),
          message: `Saving recipe ${position + 1}/${pending.length}`,
          detail: card.name,
        });
        try {
          const eco = ecosystemForBrand(ecos, card.brand);
          const cardLines = eco ? await applyEcosystemMappings(eco.id, recipeCardLines(card)) : recipeCardLines(card);
          await api('/api/foods/compose', {
            method: 'POST',
            body: JSON.stringify(recipeComposePayload({
              name: card.name,
              brand: card.brand,
              mealKitEcosystemId: eco?.id ?? null,
              proteinTags: [],
              makesServings: card.makesServings,
              nutrients: card.nutrients,
              instructions: card.instructions,
              lines: cardLines,
            })),
          });
          saved.push(index);
          setBookletSaved([...saved]);
        } catch (caught) {
          failures.push(`${index + 1}. ${card.name}: ${caught instanceof Error ? caught.message : 'Could not save'}`);
        }
      }
    } catch (caught) {
      failures.push(caught instanceof Error ? caught.message : 'Could not load meal-kit ecosystems');
    } finally {
      setImportProgress(null);
    }
    if (failures.length === 0) {
      navigate(exitToPlan ?? '/library?shelf=recipes');
      return;
    }
    const nextIndex = bookletCards.findIndex((_card, index) => !saved.includes(index));
    if (nextIndex >= 0) {
      setBookletIndex(nextIndex);
      loadRecipeCard(bookletCards[nextIndex]!, null);
    }
    setImportError(
      `Saved ${saved.length - bookletSaved.length} of ${pending.length} recipes. Fix and save the rest one at a time: ${failures.join('; ')}`,
    );
  }

  function loadRecipeCard(card: RecipeCardImport, status: string | null, mergePartial = false): void {
    if (!mergePartial || card.name.trim()) setName(card.name);
    const importedBrand = card.brand ?? '';
    if (!mergePartial || importedBrand) setBrand(importedBrand);
    if (!mergePartial || card.makesServings > 1) setMakesServings(String(card.makesServings));
    const parsedSteps = instructionsToSteps(card.instructions);
    if (!mergePartial || parsedSteps.length > 0) setSteps(parsedSteps);
    if (!mergePartial || hasRecipeNutrients(card.nutrients)) {
      setLabelNutrients(card.nutrients);
      if (hasRecipeNutrients(card.nutrients)) setShowNutrition(true);
    }
    if (!mergePartial) setProteinTags([]);

    const importedLines = recipeCardLines(card);
    if (mergePartial && importedLines.length === 0) {
      setImportStatus(status ?? 'Formatted instructions from pasted text.');
      return;
    }

    setLines(importedLines);
    void api<{ ecosystems: MealKitEcosystem[] }>('/api/meal-kits').then(({ ecosystems: ecos }) => {
      setEcosystems(ecos);
      const brandMatch = ecosystemForBrand(ecos, importedBrand);
      if (brandMatch) {
        setMealKitEcosystemId(brandMatch.id);
        void applyEcosystemMappings(brandMatch.id, importedLines).then((mapped) => {
          setLines(mapped);
          setImportStatus(status ?? 'Recipe imported — kit sheet applied.');
        });
      } else {
        if (!mergePartial) setMealKitEcosystemId(null);
        setImportStatus(status ?? 'Recipe imported — review ingredients and steps below.');
      }
    });
  }

  function applyRecipeImport(result: ImportResult): void {
    const cards = result.recipeCards && result.recipeCards.length > 0
      ? result.recipeCards
      : result.recipeCard ? [result.recipeCard] : [];
    setBookletCards(cards.length > 1 ? cards : []);
    setBookletIndex(0);
    setBookletSaved([]);
    if (cards.length > 0) {
      loadRecipeCard(cards[0]!, result.warning);
      return;
    }
    setImportStatus(result.warning ?? 'No recipe sections found in that file.');
  }

  function selectBookletCard(index: number): void {
    const card = bookletCards[index];
    if (!card) return;
    setBookletIndex(index);
    loadRecipeCard(card, `Recipe ${index + 1} of ${bookletCards.length} loaded.`);
  }

  function linkLineNutrition(index: number, food: Food): void {
    setLines((prev) => {
      const line = prev[index];
      if (!line) return prev;
      const next = [...prev];
      next[index] = {
        ...line,
        foodId: food.id,
        servingLabel: food.servingLabel,
      };
      return next;
    });
    setNutritionPickIndex(null);
  }

  async function uploadRecipeCard(file: File): Promise<void> {
    setImportStatus(null);
    setImportError(null);
    setError(null);
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const processSteps = isPdf ? RECIPE_CARD_PDF_IMPORT_STEPS : RECIPE_CARD_IMAGE_IMPORT_STEPS;
    try {
      const result = await recipeImportRunner.runFileImport<ImportResult>(file, processSteps, {
        pdf: 'Uploading recipe PDF…',
        image: 'Uploading recipe photo…',
      });
      applyRecipeImport(result);
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Import failed');
    }
  }

  async function importRecipeLink(): Promise<void> {
    const url = importUrl.trim();
    if (!url) {
      setImportStatus('Paste a recipe link first.');
      return;
    }
    setImportStatus(null);
    setImportError(null);
    setError(null);
    try {
      const result = await recipeImportRunner.runUrlImport<ImportResult>(url, URL_IMPORT_STEPS);
      applyRecipeImport(result);
      setImportUrl('');
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Import failed');
    }
  }

  async function importRecipeText(text: string): Promise<boolean> {
    setImportStatus(null);
    setImportError(null);
    setError(null);
    try {
      const result = await api<ImportResult>('/api/import-recipe-text', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setBookletCards([]);
      setBookletIndex(0);
      setBookletSaved([]);
      if (result.recipeCard) {
        loadRecipeCard(result.recipeCard, result.warning, true);
        return true;
      }
      setImportStatus(result.warning ?? 'No ingredients or instructions found in that text.');
      return false;
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'Could not parse recipe text');
      return false;
    }
  }

  const recipeImportBusy = importProgress !== null;
  const allLinkedToLibrary = lines.length > 0 && lines.every((line) => Boolean(line.foodId));

  function save(): void {
    if (!name.trim()) {
      setError('Enter a recipe name.');
      return;
    }
    if (lines.length === 0) {
      setError('Add at least one ingredient.');
      return;
    }
    if (lines.some((line) => !line.foodId && !line.name.trim())) {
      setError('Every ingredient needs a name.');
      return;
    }
    setError(null);
    void runRecipeSave(async () => {
    const payload = recipeComposePayload({
      name,
      brand,
      mealKitEcosystemId,
      proteinTags,
      makesServings: Number(makesServings),
      nutrients: labelNutrients,
      instructions: stepsToInstructions(steps),
      lines,
    });
    try {
      if (editId) {
        await api(`/api/foods/${editId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await api('/api/foods/compose', { method: 'POST', body: JSON.stringify(payload) });
      }
      if (!editId && bookletCards.length > 1) {
        const saved = [...new Set([...bookletSaved, bookletIndex])];
        setBookletSaved(saved);
        const nextIndex = bookletCards.findIndex((_card, index) => !saved.includes(index));
        if (nextIndex >= 0) {
          setBookletIndex(nextIndex);
          loadRecipeCard(
            bookletCards[nextIndex]!,
            `Saved “${name}”. Loaded recipe ${nextIndex + 1} of ${bookletCards.length} — ${bookletCards.length - saved.length} left.`,
          );
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
      navigate(exitToPlan ?? '/library?shelf=recipes');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save');
    }
    });
  }

  if (loading) return <p className="page">Loading…</p>;

  return (
    <div className="page food-form">
      <header className="form-head">
        <button type="button" className="back-link" onClick={() => navigate(exitToPlan ?? '/library?shelf=recipes')}>{exitToPlan ? '← Plan' : '← Recipes'}</button>
        <h1>{editId ? 'Edit recipe' : 'New recipe'}</h1>
      </header>

      <RecipeImportCard
        defaultCollapsed={Boolean(editId)}
        importBusy={recipeImportBusy}
        importUrl={importUrl}
        onImportUrlChange={setImportUrl}
        onImportLink={() => void importRecipeLink()}
        onImportText={importRecipeText}
        onUploadFile={(file) => void uploadRecipeCard(file)}
        importProgress={importProgress}
        importStatus={importStatus}
        importError={importError}
        bookletCards={bookletCards}
        bookletIndex={bookletIndex}
        bookletSaved={bookletSaved}
        showImportAllBooklet={!editId && bookletCards.length > 1 && bookletSaved.length < bookletCards.length}
        onImportAllBooklet={() => void importAllBookletCards()}
        onSelectBookletCard={selectBookletCard}
      />

      <section className="card form-section">
        <div className="form-row-2">
          <label>Name<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label>Makes (servings)<input type="number" min="1" step="1" value={makesServings} onChange={(event) => setMakesServings(event.target.value)} required /></label>
        </div>
        <label>Brand (optional)<input value={brand} onChange={(event) => setBrand(event.target.value)} placeholder="Green Chef" /></label>
        <label>
          Meal-kit ecosystem
          <select
            value={mealKitEcosystemId ?? ''}
            onChange={(event) => {
              const nextId = event.target.value || null;
              setMealKitEcosystemId(nextId);
              if (nextId) {
                void applyEcosystemMappings(nextId, lines).then(setLines);
              }
            }}
          >
            <option value="">— none —</option>
            {ecosystems.map((eco) => (
              <option key={eco.id} value={eco.id}>{eco.name}</option>
            ))}
          </select>
        </label>
        <p className="muted">
          Reference sheet maps kit lines → store items for every recipe in this ecosystem.{' '}
          <button type="button" className="linkish" onClick={() => navigate(mealKitEcosystemId ? `/meal-kits?ecosystem=${mealKitEcosystemId}` : '/meal-kits')}>
            Edit sheet
          </button>
        </p>
        <fieldset className="protein-tags-field">
          <legend className="muted">Protein tags (for meal-plan shuffling)</legend>
          <div className="protein-tags-row">
            {PROTEIN_TAGS.map((tag) => (
              <label key={tag} className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={proteinTags.includes(tag)}
                  onChange={(event) => setProteinTags((prev) => event.target.checked ? [...prev, tag] : prev.filter((item) => item !== tag))}
                />
                <span>{tag}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className="card form-section" aria-labelledby="recipe-ingredients-heading">
        <div className="recipe-section-head">
          <h2 id="recipe-ingredients-heading" className="form-section-title">
            Ingredients {lines.length > 0 ? `(${lines.length})` : ''}
          </h2>
          <button
            type="button"
            className="primary recipe-add-btn"
            onClick={() => setAddIngredientOpen(true)}
          >
            + Add ingredient
          </button>
        </div>
        {lines.length === 0 && (
          <p className="muted">
            No ingredients yet. Tap <strong>+ Add ingredient</strong> to type one from scratch or pick from your food library.
          </p>
        )}
        <ul className="recipe-ingredients">
          {lines.map((line, index) => {
            const kitSuggestion = kitCanonicalSuggestion(line);
            return (
            <li key={`${line.foodId ?? 'free'}-${index}`} className="recipe-ingredient">
              <div className="recipe-ingredient-main">
                {line.foodId ? (
                  <>
                    <span className="recipe-ingredient-name">{line.name}</span>
                    <label className="recipe-ingredient-qty">
                      <span className="sr-only">Servings of {line.name}</span>
                      <DecimalInput
                        min="0.25"
                        step="0.25"
                        value={line.servings}
                        aria-label={`Servings of ${line.name}`}
                        onValueChange={(value) => {
                          const next = [...lines];
                          next[index] = { ...line, servings: value };
                          setLines(next);
                        }}
                      />
                      <span className="muted">× {line.servingLabel}</span>
                    </label>
                  </>
                ) : (
                  <div className="recipe-ingredient-fields">
                    <input
                      className="recipe-ingredient-qty-input"
                      value={line.quantity}
                      placeholder="qty"
                      inputMode="text"
                      aria-label={`Quantity of ${line.name || 'ingredient'}`}
                      onChange={(event) => {
                        const next = [...lines];
                        next[index] = { ...line, quantity: event.target.value };
                        setLines(next);
                      }}
                    />
                    <select
                      className="recipe-ingredient-unit"
                      value={line.unit}
                      aria-label={`Unit for ${line.name || 'ingredient'}`}
                      onChange={(event) => {
                        const next = [...lines];
                        next[index] = { ...line, unit: event.target.value };
                        setLines(next);
                      }}
                    >
                      {ingredientUnitOptions(line.unit).map((unit) => (
                        <option key={unit} value={unit}>{unit}</option>
                      ))}
                    </select>
                    <input
                      className="recipe-ingredient-name-input"
                      value={line.name}
                      placeholder="Ingredient name"
                      aria-label={`Ingredient name ${index + 1}`}
                      onChange={(event) => {
                        const next = [...lines];
                        next[index] = { ...line, name: event.target.value };
                        setLines(next);
                      }}
                    />
                  </div>
                )}
                <label className="recipe-ingredient-role">
                  <span className="sr-only">Component role for {line.name}</span>
                  <select
                    value={line.componentRole ?? ''}
                    aria-label={`Component role for ${line.name}`}
                    onChange={(event) => {
                      const next = [...lines];
                      next[index] = { ...line, componentRole: (event.target.value || null) as 'main' | 'side' | null };
                      setLines(next);
                    }}
                  >
                    <option value="">Ingredient</option>
                    <option value="main">Main</option>
                    <option value="side">Side</option>
                  </select>
                </label>
                <RemoveButton label={`Remove ${line.name}`} onClick={() => setLines(lines.filter((_, i) => i !== index))} />
              </div>
              <div className="recipe-ingredient-extras">
                <input
                  className="recipe-ingredient-note-input"
                  value={line.notes}
                  placeholder="note (e.g. melted, diced)"
                  aria-label={`Note for ${line.name || 'ingredient'}`}
                  onChange={(event) => {
                    const next = [...lines];
                    next[index] = { ...line, notes: event.target.value };
                    setLines(next);
                  }}
                />
                {!line.foodId && (
                  <div className="recipe-ingredient-alts">
                    {line.altMeasurements.map((measure, altIndex) => (
                      <span key={altIndex} className="recipe-ingredient-alt">
                        <span className="muted">or</span>
                        <input
                          className="recipe-ingredient-qty-input"
                          value={measure.quantity}
                          placeholder="qty"
                          inputMode="text"
                          aria-label={`Alternate quantity ${altIndex + 1} for ${line.name || 'ingredient'}`}
                          onChange={(event) => {
                            const next = [...lines];
                            const alts = [...next[index]!.altMeasurements];
                            alts[altIndex] = { ...alts[altIndex]!, quantity: event.target.value };
                            next[index] = { ...next[index]!, altMeasurements: alts };
                            setLines(next);
                          }}
                        />
                        <select
                          className="recipe-ingredient-unit"
                          value={measure.unit}
                          aria-label={`Alternate unit ${altIndex + 1} for ${line.name || 'ingredient'}`}
                          onChange={(event) => {
                            const next = [...lines];
                            const alts = [...next[index]!.altMeasurements];
                            alts[altIndex] = { ...alts[altIndex]!, unit: event.target.value };
                            next[index] = { ...next[index]!, altMeasurements: alts };
                            setLines(next);
                          }}
                        >
                          {ingredientUnitOptions(measure.unit).map((unit) => (
                            <option key={unit} value={unit}>{unit}</option>
                          ))}
                        </select>
                        <RemoveButton
                          label={`Remove alternate measure ${altIndex + 1}`}
                          onClick={() => {
                            const next = [...lines];
                            const alts = next[index]!.altMeasurements.filter((_, i) => i !== altIndex);
                            next[index] = { ...next[index]!, altMeasurements: alts };
                            setLines(next);
                          }}
                        />
                      </span>
                    ))}
                    {line.altMeasurements.length < 6 && (
                      <button
                        type="button"
                        className="linkish"
                        onClick={() => {
                          const next = [...lines];
                          next[index] = { ...next[index]!, altMeasurements: [...next[index]!.altMeasurements, { quantity: '', unit: 'unit' }] };
                          setLines(next);
                        }}
                      >
                        + measure
                      </button>
                    )}
                  </div>
                )}
              </div>
              {kitSuggestion && (
                <p className="kit-rename-hint">
                  Kit sheet will rename this to <strong>{kitSuggestion}</strong> on save.{' '}
                  {!line.foodId && (
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => {
                        const parts = parseIngredientParts(kitSuggestion);
                        const next = [...lines];
                        next[index] = { ...line, name: parts.name, quantity: parts.quantity, unit: parts.unit };
                        setLines(next);
                      }}
                    >
                      Use canonical name
                    </button>
                  )}
                </p>
              )}
              <div className="recipe-ingredient-shop">
                <label className="recipe-shop-label">
                  Buy at store
                  <input
                    value={line.shopEquivalentLabel}
                    placeholder="e.g. jarred chimichurri"
                    onChange={(event) => {
                      const next = [...lines];
                      next[index] = { ...line, shopEquivalentLabel: event.target.value, shopEquivalentFoodId: null };
                      setLines(next);
                    }}
                  />
                </label>
                {line.shopEquivalentFoodId ? (
                  <p className="muted">
                    Linked: {line.shopEquivalentLabel || 'library item'}{' '}
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => {
                        const next = [...lines];
                        next[index] = { ...line, shopEquivalentFoodId: null };
                        setLines(next);
                      }}
                    >
                      Clear link
                    </button>
                  </p>
                ) : (
                  <button type="button" className="linkish" onClick={() => setShopPickIndex(shopPickIndex === index ? null : index)}>
                    {shopPickIndex === index ? 'Cancel link' : 'Link store item instead'}
                  </button>
                )}
                {shopPickIndex === index && (
                  <FoodLibraryPicker
                    shelf="foods"
                    onSelect={(food) => {
                      const next = [...lines];
                      next[index] = {
                        ...line,
                        shopEquivalentFoodId: food.id,
                        shopEquivalentLabel: food.name,
                      };
                      setLines(next);
                      setShopPickIndex(null);
                    }}
                    excludeIds={excludeIds}
                    actionLabel="Link"
                  />
                )}
                {!line.foodId && (
                  <button
                    type="button"
                    className="linkish"
                    onClick={() => setNutritionPickIndex(nutritionPickIndex === index ? null : index)}
                  >
                    {nutritionPickIndex === index ? 'Cancel link' : 'Link nutrition source'}
                  </button>
                )}
                {line.foodId && (
                  <p className="muted">Nutrition linked to library item ·{' '}
                    <button type="button" className="linkish" onClick={() => {
                      const next = [...lines];
                      next[index] = { ...line, foodId: null, servingLabel: '1 item' };
                      setLines(next);
                    }}>Clear link</button>
                  </p>
                )}
                {nutritionPickIndex === index && (
                  <div className="recipe-nutrition-link-picker">
                    <div className="segmented compact" role="tablist" aria-label="Nutrition source">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={nutritionPickSource === 'library'}
                        className={nutritionPickSource === 'library' ? 'active' : ''}
                        onClick={() => setNutritionPickSource('library')}
                      >
                        Food library
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={nutritionPickSource === 'online'}
                        className={nutritionPickSource === 'online' ? 'active' : ''}
                        onClick={() => setNutritionPickSource('online')}
                      >
                        USDA / Online
                      </button>
                    </div>
                    {nutritionPickSource === 'library' ? (
                      <FoodLibraryPicker
                        shelf="foods"
                        onSelect={(food) => linkLineNutrition(index, food)}
                        excludeIds={excludeIds}
                        actionLabel="Link"
                      />
                    ) : (
                      <OnlineIngredientPicker
                        autoFocus
                        actionLabel="Link"
                        onSelect={(food) => linkLineNutrition(index, food)}
                        onOpenSettings={() => navigate('/settings')}
                      />
                    )}
                  </div>
                )}
              </div>
            </li>
            );
          })}
        </ul>
        {lines.length > 0 && (
          <div>
            <button type="button" className="linkish" onClick={() => setAddIngredientOpen(true)}>
              + Add another ingredient
            </button>
          </div>
        )}
      </section>

      <RecipeStepsEditor steps={steps} onChange={setSteps} />

      <section className="card form-section" aria-labelledby="recipe-nutrition-heading">
        <div className="recipe-section-head">
          <div className="recipe-section-head-text">
            <h2 id="recipe-nutrition-heading" className="form-section-title">Nutrition per serving (optional)</h2>
            <span className="muted recipe-section-sub">
              {allLinkedToLibrary
                ? 'Auto-calculated from linked library ingredients on save.'
                : hasRecipeNutrients(labelNutrients)
                  ? `${Math.round(labelNutrients.calories)} kcal · P ${Math.round(labelNutrients.protein)}g · C ${Math.round(labelNutrients.carbs)}g · F ${Math.round(labelNutrients.fat)}g`
                  : 'Enter per-serving macros for custom ingredients, or link library foods above.'}
            </span>
          </div>
          <button
            type="button"
            className="linkish"
            aria-expanded={showNutrition}
            onClick={() => setShowNutrition((open) => !open)}
          >
            {showNutrition ? 'Hide' : 'Edit'}
          </button>
        </div>
        {showNutrition && (
          <div className="recipe-nutrition-grid">
            {CORE_NUTRIENT_FIELDS.map((field) => (
              <label key={field.key}>
                {field.label} ({DEFAULT_CORE_NUTRIENT_UNITS[field.key]})
                <DecimalInput
                  min="0"
                  step={field.step}
                  value={labelNutrients[field.key]}
                  onValueChange={(value) => setLabelNutrients((prev) => setCoreNutrient(prev, field.key, value))}
                />
              </label>
            ))}
          </div>
        )}
      </section>

      {error && <p className="notice" role="alert">{error}</p>}
      <button
        className="primary form-save"
        type="button"
        onClick={() => save()}
        disabled={lines.length === 0 || recipeSaveBusy}
        aria-busy={recipeSaveBusy}
      >
        {recipeSaveBusy ? 'Saving…' : 'Save recipe'}
      </button>

      <AddIngredientDialog
        open={addIngredientOpen}
        excludeIds={excludeIds}
        onClose={() => setAddIngredientOpen(false)}
        onAddCustom={addCustomIngredient}
        onAddLibraryFood={addLibraryIngredient}
        onNewFoodFromLabel={() => {
          setAddIngredientOpen(false);
          navigate('/foods/new');
        }}
        onOpenSettings={() => {
          setAddIngredientOpen(false);
          navigate('/settings');
        }}
      />
    </div>
  );
}

const EXTRA_UNIT_OPTIONS = ['g', 'mg', 'mcg', 'kcal'] as const;

function recipeComposePayload(fields: {
  name: string;
  brand: string | null;
  mealKitEcosystemId: string | null;
  proteinTags: ProteinTag[];
  makesServings: number;
  nutrients: Nutrients;
  instructions: string;
  lines: RecipeEditorLine[];
}) {
  return {
    name: fields.name,
    brand: fields.brand?.trim() || null,
    mealKitEcosystemId: fields.mealKitEcosystemId,
    proteinTags: fields.proteinTags,
    kind: 'custom' as const,
    makesServings: fields.makesServings,
    servingLabel: '1 serving',
    nutrients: fields.nutrients,
    instructions: fields.instructions.trim() || null,
    isFavorite: false,
    isDrink: false,
    drinkMl: null,
    source: 'composed' as const,
    ingredients: fields.lines.map((line) => {
      // Parenthetical asides typed into the name ("butter (melted)", "flour (470 g)")
      // are moved into the notes / alternate-measures fields on save.
      const parts = parseIngredientParts(fullLineName(line));
      const name = composeIngredientName({ name: parts.name, quantity: parts.quantity, unit: parts.unit });
      const notes = [line.notes.trim(), parts.notes].filter(Boolean).join('; ') || null;
      const seen = new Set<string>();
      const altMeasurements = [...line.altMeasurements, ...parts.alternates].filter((measure) => {
        const key = `${measure.quantity} ${measure.unit}`.toLowerCase();
        if (!measure.quantity.trim() || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return {
        name,
        servings: line.servings,
        foodId: line.foodId,
        componentRole: line.componentRole,
        shopEquivalentFoodId: line.shopEquivalentFoodId,
        shopEquivalentLabel: line.shopEquivalentLabel.trim() || null,
        notes,
        altMeasurements,
      };
    }),
  };
}

function importFieldClass(review: ImportFieldReviewMap | null, key: string): string {
  const entry = review?.[key];
  if (!entry) return '';
  if (entry.status === 'missing') return 'import-field-missing';
  if (entry.status === 'review') return 'import-field-review';
  return '';
}

function ImportFieldHint({ entry }: { entry?: { status: string; reason: string } }) {
  if (!entry || entry.status === 'ok') return null;
  return (
    <span className={`import-field-hint import-field-hint-${entry.status}`} title={entry.reason}>
      {entry.status === 'missing' ? 'Not read' : 'Check value'}
    </span>
  );
}

function NutrientFields({
  nutrients,
  units,
  fieldReview,
  onChange,
  onUnitsChange,
  onFieldEdited,
}: {
  nutrients: Nutrients;
  units: CoreNutrientUnits;
  fieldReview?: ImportFieldReviewMap | null;
  onChange: (value: Nutrients) => void;
  onUnitsChange: (value: CoreNutrientUnits) => void;
  onFieldEdited?: (key: string) => void;
}) {
  return (
    <fieldset className="nutrient-fields">
      <legend>Per serving</legend>
      {CORE_NUTRIENT_FIELDS.map((field) => (
        <label key={field.key} className={`nutrient-field ${importFieldClass(fieldReview ?? null, field.key)}`}>
          <span>
            {field.label}
            <ImportFieldHint entry={fieldReview?.[field.key]} />
          </span>
          <span className="nutrient-input-wrap">
            <DecimalInput
              step={field.step}
              value={nutrients[field.key]}
              aria-invalid={fieldReview?.[field.key]?.status === 'missing'}
              aria-describedby={fieldReview?.[field.key] ? `${field.key}-import-hint` : undefined}
              onValueChange={(value) => {
                onFieldEdited?.(field.key);
                onChange(setCoreNutrient(nutrients, field.key, value));
              }}
            />
            <select
              className="nutrient-unit-select"
              aria-label={`${field.label} unit`}
              value={units[field.key]}
              onChange={(event) => onUnitsChange(setCoreUnit(units, field.key, event.target.value))}
            >
              {unitOptionsFor(field.key).map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </select>
          </span>
        </label>
      ))}
      {nutrients.extras.map((extra, index) => (
        <label
          key={`${extra.key}-${index}`}
          className={`nutrient-field ${importFieldClass(fieldReview ?? null, extra.key)}`}
        >
          <span>
            {extra.label}
            <ImportFieldHint entry={fieldReview?.[extra.key]} />
          </span>
          <span className="nutrient-input-wrap">
            <DecimalInput
              step="0.1"
              value={extra.amount}
              aria-invalid={fieldReview?.[extra.key]?.status === 'missing'}
              onValueChange={(value) => {
                onFieldEdited?.(extra.key);
                onChange(setExtraAt(nutrients, index, value));
              }}
            />
            <select
              className="nutrient-unit-select"
              aria-label={`${extra.label} unit`}
              value={extra.unit}
              onChange={(event) => onChange(setExtraUnitAt(nutrients, index, event.target.value))}
            >
              {EXTRA_UNIT_OPTIONS.map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </select>
          </span>
          <RemoveButton
            label={`Remove ${extra.label}`}
            onClick={() => onChange(removeExtraAt(nutrients, index))}
          />
        </label>
      ))}
      {missingLabelExtras(nutrients).length > 0 && (
        <label className="nutrient-field nutrient-add-extra">
          <span>Add nutrient</span>
          <select
            value=""
            aria-label="Add a nutrient row"
            onChange={(event) => {
              if (event.target.value) onChange(addLabelExtra(nutrients, event.target.value));
            }}
          >
            <option value="">Choose…</option>
            {missingLabelExtras(nutrients).map((extra) => (
              <option key={extra.key} value={extra.key}>{extra.label} ({extra.unit})</option>
            ))}
          </select>
        </label>
      )}
    </fieldset>
  );
}

const MENU_FILTER_MIN_ITEMS = 12;

function filterMenuItems<T extends { name: string }>(items: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  return items.filter((item) => {
    const name = item.name.toLowerCase();
    return words.every((word) => name.includes(word));
  });
}
