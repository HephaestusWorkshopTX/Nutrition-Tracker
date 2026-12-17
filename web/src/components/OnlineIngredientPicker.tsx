import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { mergeFoodsCache } from '../offline/db';
import type { Food, SearchHit } from '../types';

type SearchResponse = {
  results: SearchHit[];
  usda: 'ready' | 'missing_key';
  openFoodFacts?: 'ready' | 'disabled';
  warnings?: string[];
};

type OnlineIngredientPickerProps = {
  onSelect: (food: Food) => void;
  onOpenSettings?: () => void;
  actionLabel?: string;
  autoFocus?: boolean;
};

export function OnlineIngredientPicker({
  onSelect,
  onOpenSettings,
  actionLabel = '+',
  autoFocus = false,
}: OnlineIngredientPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchHit[]>([]);
  const [usdaState, setUsdaState] = useState<'ready' | 'missing_key' | null>(null);
  const [offState, setOffState] = useState<'ready' | 'disabled' | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchedQuery, setSearchedQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    if (autoFocus) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [autoFocus]);

  // Fetch initial provider availability (instant — empty query skips external HTTP).
  useEffect(() => {
    let cancelled = false;
    void api<SearchResponse>('/api/ingredients/search?q=&remote=1')
      .then((res) => {
        if (cancelled) return;
        setUsdaState(res.usda);
        setOffState(res.openFoodFacts ?? 'ready');
      })
      .catch(() => {
        // Non-fatal: user will still see errors if a search fails.
      });
    return () => { cancelled = true; };
  }, []);

  async function runSearch(term: string): Promise<void> {
    const trimmed = term.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setWarnings([]);
      setError(null);
      setSearchedQuery('');
      setLoading(false);
      return;
    }
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    setWarnings([]);
    try {
      const res = await api<SearchResponse>(
        `/api/ingredients/search?q=${encodeURIComponent(trimmed)}&remote=1`,
      );
      if (seq !== requestSeq.current) return;
      setResults(res.results);
      setUsdaState(res.usda);
      setOffState(res.openFoodFacts ?? 'ready');
      setWarnings(res.warnings ?? []);
      setSearchedQuery(trimmed);
    } catch (caught: unknown) {
      if (seq !== requestSeq.current) return;
      setResults([]);
      setError(caught instanceof Error ? caught.message : 'Online ingredient search failed');
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setWarnings([]);
      setSearchedQuery('');
      setLoading(false);
      return;
    }
    const handle = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 380);
    return () => window.clearTimeout(handle);
  }, [query]);

  async function pickHit(hit: SearchHit, key: string): Promise<void> {
    if (importingKey) return;
    setImportingKey(key);
    setError(null);
    try {
      const res = await api<{ food: Food; created: boolean }>('/api/ingredients/import', {
        method: 'POST',
        body: JSON.stringify({
          name: hit.name,
          brand: hit.brand,
          servingLabel: hit.servingLabel,
          nutrients: hit.nutrients,
          sourceRef: hit.sourceRef,
        }),
      });
      void mergeFoodsCache([res.food]);
      onSelect(res.food);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Could not add ingredient');
    } finally {
      setImportingKey(null);
    }
  }

  const noSources = usdaState === 'missing_key' && offState === 'disabled';

  return (
    <div className="food-library-picker online-ingredient-picker">
      <div className="online-search-row">
        <input
          ref={inputRef}
          className="library-search"
          value={query}
          disabled={noSources}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search USDA / generic foods (e.g. chicken breast, rolled oats)…"
          aria-label="Search USDA and online ingredients"
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void runSearch(query);
            }
          }}
        />
        <button
          type="button"
          className="settings-secondary-btn online-search-btn"
          disabled={noSources || loading || query.trim().length < 2}
          aria-busy={loading}
          onClick={() => void runSearch(query)}
        >
          {loading ? '…' : 'Search'}
        </button>
      </div>

      {noSources ? (
        <p className="notice" role="status">
          Online ingredient search is not enabled yet. Add a USDA API key or enable Open Food Facts in Settings.{' '}
          {onOpenSettings && (
            <button type="button" className="linkish" onClick={onOpenSettings}>Open Settings</button>
          )}
        </p>
      ) : (
        <p className="library-count muted">
          {sourceSummary(usdaState, offState, onOpenSettings)}
        </p>
      )}

      {warnings.map((warning) => (
        <p key={warning} className="notice" role="status">{warning}</p>
      ))}
      {error && <p className="notice" role="alert">{error}</p>}

      {!noSources && (
        <p className="library-count muted" role="status" aria-live="polite">
          {loading
            ? 'Searching online databases…'
            : query.trim().length < 2
              ? 'Type at least 2 characters to search.'
              : results.length === 0 && searchedQuery
                ? `No online matches for “${searchedQuery}”.`
                : results.length > 0
                  ? `${results.length} result${results.length === 1 ? '' : 's'} — tap one to save & add`
                  : ''}
        </p>
      )}

      {results.length > 0 && (
        <ul className="library-list compact-list picker-scroll">
          {results.map((hit, index) => {
            const key = `${hit.sourceRef ?? hit.name}-${index}`;
            const busy = importingKey === key;
            return (
              <li key={key}>
                <button
                  type="button"
                  className="library-item"
                  disabled={Boolean(importingKey)}
                  aria-busy={busy}
                  onClick={() => void pickHit(hit, key)}
                >
                  <span className="library-item-text">
                    <span className="library-item-title">{hit.name}</span>
                    <span className="library-item-meta online-hit-meta">
                      <span className={`online-source-badge online-source-${hit.source}`}>
                        {hit.source === 'usda' ? 'USDA' : 'Open Food Facts'}
                      </span>
                      {[hit.brand, hit.servingLabel].filter(Boolean).join(' · ')}
                    </span>
                    <span className="library-item-macros">
                      {`P ${Math.round(hit.nutrients.protein)}g · C ${Math.round(hit.nutrients.carbs)}g · F ${Math.round(hit.nutrients.fat)}g`}
                    </span>
                  </span>
                  <span className="library-item-end">
                    <span className="library-item-kcal">{Math.round(hit.nutrients.calories)} kcal</span>
                    <span className="picker-action" aria-hidden="true">{busy ? '…' : actionLabel}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function sourceSummary(
  usdaState: 'ready' | 'missing_key' | null,
  offState: 'ready' | 'disabled' | null,
  onOpenSettings?: () => void,
) {
  if (usdaState === 'ready' && offState === 'ready') {
    return 'Searching USDA FoodData Central & Open Food Facts (saved to library on pick).';
  }
  if (usdaState === 'ready') {
    return 'Searching USDA FoodData Central (saved to library on pick).';
  }
  if (usdaState === 'missing_key' && offState === 'ready') {
    return (
      <>
        Searching Open Food Facts. Add a free USDA API key in{' '}
        {onOpenSettings ? (
          <button type="button" className="linkish" onClick={onOpenSettings}>Settings</button>
        ) : (
          'Settings'
        )}{' '}
        for USDA generic foods.
      </>
    );
  }
  return 'Search generic ingredients and link their nutrition automatically.';
}
