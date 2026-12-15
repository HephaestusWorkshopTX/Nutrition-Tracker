---
description: Nutrition Tracker — find OCR/import code without reading god files whole
alwaysApply: false
---

# Nutrition Tracker — navigation

1. [Apps/Nutrition-Tracker/docs/CODE-MAP.md](Apps/Nutrition-Tracker/docs/CODE-MAP.md) — feature → paths and **symbol names**.
2. [label-ocr-and-parsing.md](Apps/Nutrition-Tracker/docs/playbooks/label-ocr-and-parsing.md) — pipeline order + debugLog prefixes.
3. Ripgrep the symbol; do **not** rely on line numbers.

## OCR / import

- Entry: `extractImageLabel` in `extractText.ts` — prefer grep `ocrAndStitchSharedLabelPlan`, `collectOcrCandidateTexts`, etc.
- Column cap: `OCR_IMPORT_MAX_PRODUCT_COLUMNS` in `columnStripDetectParams.ts`.
- Tests: `server/src/test/unit/integrations/`, manifest `varietyPackGrid.manifest.localFixtures.test.ts`.

See repo [AGENTS.md](Apps/Nutrition-Tracker/AGENTS.md) and workspace `.agents/rules/navigation.md`.
