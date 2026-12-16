import { useRef, useState } from 'react';
import { ImportProgress, type ImportProgressState } from './ImportProgress';

export type RecipeImportTab = 'link' | 'text' | 'file';

export type BookletCardSummary = {
  name: string;
};

type RecipeImportCardProps = {
  /** Collapse behind a compact button when editing an existing recipe. */
  defaultCollapsed?: boolean;
  importBusy: boolean;
  importUrl: string;
  onImportUrlChange: (value: string) => void;
  onImportLink: () => void;
  onImportText: (text: string) => Promise<boolean>;
  onUploadFile: (file: File) => void;
  importProgress: ImportProgressState | null;
  importStatus: string | null;
  importError: string | null;
  bookletCards: BookletCardSummary[];
  bookletIndex: number;
  bookletSaved: number[];
  showImportAllBooklet: boolean;
  onImportAllBooklet: () => void;
  onSelectBookletCard: (index: number) => void;
};

export function RecipeImportCard({
  defaultCollapsed = false,
  importBusy,
  importUrl,
  onImportUrlChange,
  onImportLink,
  onImportText,
  onUploadFile,
  importProgress,
  importStatus,
  importError,
  bookletCards,
  bookletIndex,
  bookletSaved,
  showImportAllBooklet,
  onImportAllBooklet,
  onSelectBookletCard,
}: RecipeImportCardProps) {
  const [expanded, setExpanded] = useState(!defaultCollapsed);
  const [tab, setTab] = useState<RecipeImportTab>('link');
  const [pasteText, setPasteText] = useState('');
  const [textBusy, setTextBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const busy = importBusy || textBusy;

  async function submitText(): Promise<void> {
    const trimmed = pasteText.trim();
    if (!trimmed || busy) return;
    setTextBusy(true);
    try {
      const ok = await onImportText(trimmed);
      if (ok) setPasteText('');
    } finally {
      setTextBusy(false);
    }
  }

  return (
    <section className="card form-section recipe-import-card" aria-labelledby="recipe-import-heading">
      <div className="recipe-section-head">
        <div className="recipe-section-head-text">
          <h2 id="recipe-import-heading" className="form-section-title">Import recipe</h2>
          <span className="muted recipe-section-sub">Optional — or fill out the recipe below from scratch.</span>
        </div>
        <button
          type="button"
          className="linkish recipe-import-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? 'Hide' : 'Import…'}
        </button>
      </div>

      {expanded && (
        <>
          <div className="segmented compact recipe-import-tabs" role="tablist" aria-label="Import source">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'link'}
              className={tab === 'link' ? 'active' : ''}
              disabled={busy}
              onClick={() => setTab('link')}
            >
              Link
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'text'}
              className={tab === 'text' ? 'active' : ''}
              disabled={busy}
              onClick={() => setTab('text')}
            >
              Paste text
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'file'}
              className={tab === 'file' ? 'active' : ''}
              disabled={busy}
              onClick={() => setTab('file')}
            >
              PDF / Photo
            </button>
          </div>

          {tab === 'link' && (
            <div className="import-url-block">
              <div className="import-url-row">
                <input
                  value={importUrl}
                  disabled={busy}
                  onChange={(event) => onImportUrlChange(event.target.value)}
                  placeholder="https://…"
                  inputMode="url"
                  autoComplete="off"
                  aria-label="Recipe URL"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      onImportLink();
                    }
                  }}
                />
                <button
                  type="button"
                  className="primary import-url-btn"
                  disabled={busy || !importUrl.trim()}
                  aria-busy={importBusy}
                  onClick={() => onImportLink()}
                >
                  {importBusy ? 'Importing…' : 'Import'}
                </button>
              </div>
            </div>
          )}

          {tab === 'text' && (
            <div className="recipe-paste-block">
              <label className="recipe-paste-label">
                <span className="sr-only">Paste recipe text</span>
                <textarea
                  className="recipe-paste-input"
                  value={pasteText}
                  disabled={busy}
                  onChange={(event) => setPasteText(event.target.value)}
                  rows={6}
                  placeholder={'Paste a recipe — title, ingredients, and instructions.\nWe automatically format them into the ingredients and steps lists below.'}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                      event.preventDefault();
                      void submitText();
                    }
                  }}
                />
              </label>
              <div className="recipe-paste-actions">
                <span className="muted recipe-paste-hint">Works with or without headings.</span>
                <div className="recipe-paste-buttons">
                  {pasteText.trim() && (
                    <button
                      type="button"
                      className="settings-secondary-btn"
                      disabled={busy}
                      onClick={() => setPasteText('')}
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    className="primary"
                    disabled={busy || !pasteText.trim()}
                    aria-busy={textBusy}
                    onClick={() => void submitText()}
                  >
                    {textBusy ? 'Formatting…' : 'Format recipe'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'file' && (
            <div className="recipe-file-block">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) onUploadFile(file);
                }}
              />
              <button
                type="button"
                className="settings-secondary-btn"
                disabled={busy}
                aria-busy={importBusy}
                onClick={() => fileInputRef.current?.click()}
              >
                {importBusy ? 'Importing…' : 'Choose PDF or photo…'}
              </button>
              <span className="muted recipe-file-hint">Supports scanned meal-kit cards, recipe booklets, and photos.</span>
            </div>
          )}

          {importProgress && <ImportProgress progress={importProgress} compact />}
          {importStatus && !importProgress && (
            <p className="muted recipe-import-feedback" role="status" aria-live="polite">{importStatus}</p>
          )}
          {importError && !importProgress && (
            <p className="notice" role="alert">Import failed: {importError}</p>
          )}

          {showImportAllBooklet && !importProgress && (
            <button type="button" className="settings-secondary-btn" onClick={() => onImportAllBooklet()}>
              Import all {bookletCards.length - bookletSaved.length} recipes
            </button>
          )}
          {bookletCards.length > 1 && !importProgress && (
            <label className="recipe-booklet-picker">
              Recipe from this booklet ({bookletSaved.length} of {bookletCards.length} saved)
              <select value={bookletIndex} onChange={(event) => onSelectBookletCard(Number(event.target.value))}>
                {bookletCards.map((card, index) => (
                  <option key={`${index}-${card.name}`} value={index}>
                    {index + 1}. {card.name}{bookletSaved.includes(index) ? ' ✓ saved' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
    </section>
  );
}
