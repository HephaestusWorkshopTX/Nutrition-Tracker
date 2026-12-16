import { useRef, useState } from 'react';
import { RemoveButton } from './RemoveButton';

type RecipeStepsEditorProps = {
  steps: string[];
  onChange: (nextSteps: string[]) => void;
};

/** Parse stored newline-separated recipe instructions into editable step items. */
export function instructionsToSteps(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((line) => (/^\s{2,}\S/.test(line) ? line.trimEnd() : line.trim()))
    .filter((line) => line.trim().length > 0);
}

/** Serialize editable steps back into the canonical newline-separated string. */
export function stepsToInstructions(steps: string[]): string {
  return steps
    .map((line) => (/^\s{2,}\S/.test(line) ? line.trimEnd() : line.trim()))
    .filter((line) => line.trim().length > 0)
    .join('\n');
}

export function RecipeStepsEditor({ steps, onChange }: RecipeStepsEditorProps) {
  const [plainMode, setPlainMode] = useState(false);
  const stepInputRefs = useRef<Array<HTMLTextAreaElement | null>>([]);

  function updateStep(index: number, value: string): void {
    const next = [...steps];
    next[index] = value;
    onChange(next);
  }

  function addStep(afterIndex?: number): void {
    const insertAt = afterIndex === undefined ? steps.length : afterIndex + 1;
    const next = [...steps.slice(0, insertAt), '', ...steps.slice(insertAt)];
    onChange(next);
    window.setTimeout(() => {
      stepInputRefs.current[insertAt]?.focus();
    }, 0);
  }

  function removeStep(index: number): void {
    onChange(steps.filter((_, i) => i !== index));
  }

  function moveStep(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const current = next[index]!;
    next[index] = next[target]!;
    next[target] = current;
    onChange(next);
  }

  const nonEmptyCount = steps.filter((step) => step.trim().length > 0).length;

  return (
    <section className="card form-section" aria-labelledby="recipe-steps-heading">
      <div className="recipe-section-head">
        <h2 id="recipe-steps-heading" className="form-section-title">
          Instructions {nonEmptyCount > 0 ? `(${nonEmptyCount})` : ''}
        </h2>
        <div className="recipe-section-actions">
          <button
            type="button"
            className="linkish"
            onClick={() => setPlainMode((mode) => !mode)}
          >
            {plainMode ? 'Step list' : 'Plain text'}
          </button>
          {!plainMode && (
            <button
              type="button"
              className="settings-secondary-btn recipe-add-btn"
              onClick={() => addStep()}
            >
              + Add step
            </button>
          )}
        </div>
      </div>

      {plainMode ? (
        <label className="recipe-instructions-label">
          <span className="sr-only">Cooking instructions</span>
          <textarea
            className="recipe-instructions"
            value={steps.join('\n')}
            onChange={(event) => {
              const raw = event.target.value;
              onChange(raw === '' ? [] : raw.split(/\r?\n/));
            }}
            rows={Math.max(6, steps.length + 1)}
            placeholder="One step per line…"
          />
        </label>
      ) : (
        <>
          {steps.length === 0 ? (
            <p className="muted">No steps yet. Add steps one at a time or paste a recipe above.</p>
          ) : (
            <ol className="recipe-step-list">
              {steps.map((step, index) => (
                <li key={index} className="recipe-step-item">
                  <span className="recipe-step-num" aria-hidden="true">{index + 1}.</span>
                  <textarea
                    ref={(el) => { stepInputRefs.current[index] = el; }}
                    className="recipe-step-input"
                    rows={2}
                    value={step}
                    placeholder={`Step ${index + 1}…`}
                    aria-label={`Instruction step ${index + 1}`}
                    onChange={(event) => updateStep(index, event.target.value)}
                    onKeyDown={(event) => {
                      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                        event.preventDefault();
                        addStep(index);
                      }
                    }}
                  />
                  <div className="recipe-step-controls">
                    <button
                      type="button"
                      className="icon-btn recipe-step-move"
                      disabled={index === 0}
                      aria-label={`Move step ${index + 1} up`}
                      title="Move up"
                      onClick={() => moveStep(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="icon-btn recipe-step-move"
                      disabled={index === steps.length - 1}
                      aria-label={`Move step ${index + 1} down`}
                      title="Move down"
                      onClick={() => moveStep(index, 1)}
                    >
                      ↓
                    </button>
                    <RemoveButton label={`Remove step ${index + 1}`} onClick={() => removeStep(index)} />
                  </div>
                </li>
              ))}
            </ol>
          )}
          {steps.length > 0 && (
            <div>
              <button
                type="button"
                className="linkish"
                onClick={() => addStep()}
              >
                + Add another step
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
