import { useEffect, useRef, useState } from 'react';
import { FoodLibraryPicker } from './FoodLibraryPicker';
import { OnlineIngredientPicker } from './OnlineIngredientPicker';
import { ingredientUnitOptions, parseIngredientParts } from '../lib/ingredientLine';
import type { Food, IngredientMeasure } from '../types';

export type CustomIngredientDraft = {
  name: string;
  quantity: string;
  unit: string;
  notes: string;
  altMeasurements: IngredientMeasure[];
};

type AddIngredientDialogProps = {
  open: boolean;
  excludeIds?: ReadonlySet<string>;
  onClose: () => void;
  onAddCustom: (ingredient: CustomIngredientDraft) => void;
  onAddLibraryFood: (food: Food) => void;
  onNewFoodFromLabel: () => void;
  onOpenSettings: () => void;
};

type DialogTab = 'custom' | 'library' | 'online';

export function AddIngredientDialog({
  open,
  excludeIds,
  onClose,
  onAddCustom,
  onAddLibraryFood,
  onNewFoodFromLabel,
  onOpenSettings,
}: AddIngredientDialogProps) {
  const [tab, setTab] = useState<DialogTab>('custom');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('unit');
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setAddedNotice(null);
    if (tab === 'custom') {
      window.setTimeout(() => nameInputRef.current?.focus(), 0);
    }
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function buildCustomDraft(): CustomIngredientDraft | null {
    const rawName = name.trim();
    if (!rawName) {
      setFormError('Enter an ingredient name.');
      nameInputRef.current?.focus();
      return null;
    }
    // If quantity wasn't typed separately, parse leading qty/unit/notes from the name
    // so typing "2 cups flour (sifted)" works in one field.
    if (!quantity.trim()) {
      const parts = parseIngredientParts(rawName);
      const mergedNotes = [notes.trim(), parts.notes].filter(Boolean).join('; ');
      return {
        name: parts.name || rawName,
        quantity: parts.quantity,
        unit: parts.quantity ? parts.unit : unit,
        notes: mergedNotes,
        altMeasurements: parts.alternates,
      };
    }
    const parts = parseIngredientParts(rawName);
    const mergedNotes = [notes.trim(), parts.notes].filter(Boolean).join('; ');
    return {
      name: parts.name || rawName,
      quantity: quantity.trim(),
      unit,
      notes: mergedNotes,
      altMeasurements: parts.alternates,
    };
  }

  function resetCustomFields(): void {
    setQuantity('');
    setUnit('unit');
    setName('');
    setNotes('');
    setFormError(null);
  }

  function submitCustom(keepOpen: boolean): void {
    const draft = buildCustomDraft();
    if (!draft) return;
    onAddCustom(draft);
    const label = [draft.quantity, draft.unit !== 'unit' ? draft.unit : '', draft.name].filter(Boolean).join(' ');
    resetCustomFields();
    if (keepOpen) {
      setAddedNotice(`Added “${label}”`);
      window.setTimeout(() => nameInputRef.current?.focus(), 0);
    } else {
      onClose();
    }
  }

  function handleSelectLibrary(food: Food): void {
    onAddLibraryFood(food);
    onClose();
  }

  return (
    <div className="plan-dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="card plan-dialog add-ingredient-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-ingredient-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="add-ingredient-dialog-head">
          <h2 id="add-ingredient-dialog-title">Add ingredient</h2>
          <button type="button" className="linkish" onClick={onClose} aria-label="Close dialog">
            Close
          </button>
        </div>

        <div className="segmented compact" role="tablist" aria-label="Ingredient source">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'custom'}
            className={tab === 'custom' ? 'active' : ''}
            onClick={() => setTab('custom')}
          >
            Custom
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'library'}
            className={tab === 'library' ? 'active' : ''}
            onClick={() => setTab('library')}
          >
            Food library
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'online'}
            className={tab === 'online' ? 'active' : ''}
            onClick={() => setTab('online')}
          >
            USDA / Online
          </button>
        </div>

        {tab === 'custom' ? (
          <form
            className="add-ingredient-form"
            onSubmit={(event) => {
              event.preventDefault();
              submitCustom(false);
            }}
          >
            <p className="muted add-ingredient-hint">
              Enter quantity, unit, and name — or type a full line like “2 cups rolled oats” in Name.
            </p>
            <div className="add-ingredient-fields">
              <label className="add-ingredient-qty-field">
                Qty
                <input
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  placeholder="1/2"
                  inputMode="text"
                />
              </label>
              <label className="add-ingredient-unit-field">
                Unit
                <select value={unit} onChange={(event) => setUnit(event.target.value)}>
                  {ingredientUnitOptions(unit).map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
              <label className="add-ingredient-name-field">
                Ingredient name
                <input
                  ref={nameInputRef}
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. olive oil or 2 cups flour"
                />
              </label>
            </div>
            <label>
              Note (optional)
              <input
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="e.g. diced, melted, divided"
              />
            </label>
            {formError && <p className="notice" role="alert">{formError}</p>}
            {addedNotice && !formError && (
              <p className="muted add-ingredient-status" role="status" aria-live="polite">{addedNotice}</p>
            )}
            <div className="add-ingredient-actions">
              <button type="button" className="settings-secondary-btn" onClick={() => submitCustom(true)}>
                Add &amp; another
              </button>
              <button type="submit" className="primary">
                Add ingredient
              </button>
            </div>
          </form>
        ) : tab === 'library' ? (
          <div className="add-ingredient-library">
            <p className="muted add-ingredient-hint">
              Tap a food from your library to link its nutrition to this recipe.
            </p>
            <FoodLibraryPicker shelf="foods" onSelect={handleSelectLibrary} excludeIds={excludeIds} />
            <div className="add-ingredient-library-foot">
              <button type="button" className="linkish" onClick={onNewFoodFromLabel}>
                New food from label
              </button>
            </div>
          </div>
        ) : (
          <div className="add-ingredient-library">
            <OnlineIngredientPicker
              autoFocus
              onSelect={handleSelectLibrary}
              onOpenSettings={onOpenSettings}
            />
          </div>
        )}
      </div>
    </div>
  );
}
