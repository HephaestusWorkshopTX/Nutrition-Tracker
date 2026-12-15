# PAUL Scorecard — OCR Import Fix

Branch: `devin/paul-docs-alignment`. Plan: `docs/paul-plan-ocr-import-fix.md`.

## Checkpoint results

| # | Checkpoint | Status | Notes |
|---|---|---|---|
| 1 | Re-read pipeline files | DONE | All boundary files read with real content (plan doc + server/domain/integrations + web components/lib/types). |
| 2 | Diagnose + fix camera capture wiring | VERIFIED | `FoodImportPanel.tsx` already renders `capture="environment"` input → `onChange` → `handleFile` → `onUploadFile` → `uploadFile` → `importRunner.runFileImport`; `FoodPage.tsx` wiring confirmed (`supportsNativeLabelCamera` gate). No edit needed. |
| 3 | Verify/extend rotation path | VERIFIED | Server applies `sharp(bytes).rotate()` across integrations; `ocrPreprocess.ts` generates 0/90/270 variants; `imageLayoutHint.ts` measures post-rotation dimensions. Rows read straight. No edit needed. |
| 4 | Upgrade ImportProgress UI | DONE | Added `error?: string \| null` to `ImportProgressState`; rendered visible `role="alert"` error paragraph. Substeps, percent, elapsed already rendered. |
| 5 | Confirm server error → UI snapshot surfacing | DONE | `snapshotToProgress` now maps `snapshot.error` into progress state; `failImportJob` sets `error` on job record; `pollImportJob` passes full snapshot (incl. error) to `onUpdate`. |
| 6 | UNIFY: test:quick, scorecard, commit | DONE | `npm run test:quick` → 543 tests, 0 fail; server typecheck PASS; server tests PASS; web typecheck PASS. Scorecard filled. Commit on devin branch. |

## Edits applied (boundary files only)

- `web/src/components/ImportProgress.tsx` — `error` field + visible `role="alert"` alert.
- `web/src/lib/runImportWithProgress.ts` — `snapshotToProgress` maps `snapshot.error`.
- `web/src/styles.css` — `.import-progress-error` styling.

## No-edit checkpoints

- Camera wiring (checkpoint 2) and rotation path (checkpoint 3) were already in place — verified, not edited.

## Test gate

- `scripts/run-tests-quick.sh` → EXIT=0, 543 pass / 0 fail.