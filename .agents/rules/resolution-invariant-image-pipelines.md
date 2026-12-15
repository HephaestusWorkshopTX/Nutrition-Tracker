---
description: Express image gutters, crops, and thresholds as named fractions (DPI-invariant)
alwaysApply: false
---

# Resolution-invariant image geometry

Full audit: `Apps/Nutrition-Tracker/docs/resolution-invariant-image-pipelines.md`.

When tuning spatial image behavior:

1. **Store fractions in `*Params.ts`** under `server/src/domain/` (`columnStripDetectParams`, `focusCropParams`, `adaptiveThresholdParams`, shared `imageAnalysisGeometry`).
2. **Resample to `IMAGE_ANALYSIS_WIDTH` (640)** for structure detection, then map coordinates back with the same ratios.
3. **Test** with fractional synthetic layouts and **0.5× / 2×** scale sweeps when you change thresholds.

OCR upscale widths (2200–2800) and model confidence env vars stay fixed by design — document them in the audit doc, not in layout `*Params`.
