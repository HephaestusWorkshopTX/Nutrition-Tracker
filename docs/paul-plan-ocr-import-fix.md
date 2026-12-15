# PAUL Plan — OCR Import Fix (camera upload, rotation, progress UI)

- Repo: `Apps/Nutrition-Tracker` — branch `devin/paul-docs-alignment`, clean tree.
- Scope tier: **standard** (several files, one feature fix; no repo splitting needed).

## Objective
Fix three issues in the food-import pipeline:
1. **"Take a photo" returns nothing** — camera tile never passes the photo back.
2. **Rotation** — photos skew the nutrition facts table; ensure auto-orientation + row reads "straight across".
3. **Progress UI useless** — show OCR substeps, percent, elapsed; **errors must be visibly surfaced** (role="alert"), not hidden in muted lines.

## Acceptance criteria (UNIFY gate)
- Camera input fires native camera (`capture="environment"`) and the selected file flows through `uploadFile` → server import job.
- Sideways/rotated photos are EXIF-oriented and OCR variants cover 0/90/270 so rows read straight.
- `ImportProgress` renders pipeline stages (active/pending/done), percent when known, elapsed time; server `error` shown as visible alert.
- `npm run test:quick` passes; scorecard filled; commit on devin branch.

## Boundaries
- Touch only: `web/src/components/{FoodImportPanel,ImportProgress}.tsx`, `web/src/lib/{runImportWithProgress,importProcessingSteps}.ts`, `web/src/types/importJob.ts`, server `import/{importJobProgress}.ts`, `domain/{ocrPipelineStages}.ts`, `integrations/{ocrPipelineTimer,imageLayoutHint}.ts`, `web/src/styles.css` (import-* classes).
- No new dependencies; sharp + existing engines only.

## Apply increments (checkpoints)
- [ ] Re-read pipeline files (contents compacted): FoodImportPanel, ImportProgress, runImportWithProgress, importProcessingSteps, importJobProgress, ocrPipelineStages, ocrPipelineTimer
- [ ] Diagnose + fix camera capture wiring
- [ ] Verify/extend rotation path (EXIF + orientations)
- [ ] Upgrade ImportProgress UI (substeps, percent, visible errors)
- [ ] Confirm server error → UI snapshot surfacing
- [ ] UNIFY: test:quick, scorecard, commit

## Diagnostic fallback
If a checkpoint fails: re-enter PLAN with debugging-standards (capture exit code, stdout, stderr); classify as intent/spec/code issue before patching.