# Code map — feature → files

Find code by **feature or export name**, not line numbers. See [playbooks/](./playbooks/README.md) for task walkthroughs and [AGENTS.md](../AGENTS.md) for navigation rules.

Types are mirrored in `server/src/types.ts` and `web/src/types.ts` unless noted.

## Entry points

| What | Path | Start here |
| --- | --- | --- |
| HTTP server bootstrap | `server/src/index.ts`, `server/src/server.ts` | `server.ts` |
| Route registration | `server/src/server.ts` | `foodRoutes`, `boardRoutes`, … |
| Router | `server/src/http/router.ts` | `route()`, `match()` |
| Auth + JSON handler | `server/src/http/handle.ts` | `handleRequest` |
| SQLite schema + migrations | `server/src/db/database.ts` | `migrate()` |
| SPA route → page | `web/src/App.tsx` | path → component map |
| API client (cookies) | `web/src/api/client.ts` | `api()` |
| Upload progress XHR | `web/src/api/uploadWithProgress.ts` | `apiFormUpload` |
| Windows batch → WSL deploy | `deploy-from-windows.bat` → `deploy.sh` | WSL: auto `scripts/wsl-preflight.sh` in `deploy.sh` |
| Windows/WSL ops doc | `docs/WINDOWS-TROUBLESHOOTING.md`, `docs/SETUP-WINDOWS-WSL.md` | — |
| Offline cache + sync outbox | `web/src/offline/` | `sync.ts`, `mutations.ts` |
| Service worker (shell + push) | `web/public/sw.js` | — |
| Global styles | `web/src/styles.css` | `.import-progress*` for import UI |

## Label scan, OCR, and parsing

End-to-end: **`POST /api/uploads`** → OCR candidates → slot merge → **`buildNutritionImport`** → client review.

| Concern | Module | Key exports / symbols |
| --- | --- | --- |
| Upload + merge into draft | `server/src/routes/foodRoutes.ts` | `receiveUpload`, `applySlotMergedNutrients`, `extractUploadText` |
| OCR orchestration | `server/src/integrations/extractText.ts` | `extractImageLabel`, `extractPdfText` |
| OCR orchestration (internals — grep first) | same file + `varietyPackGridPipeline.ts` | `collectOcrCandidateTexts`, `ocrAndStitchVarietyPack`, `ocrAndStitchSharedLabelPlan`, `ocrSharedLabelGridColumns`, `ocrAndStitchColumnStrips` |
| Wide-table column cap | `server/src/domain/columnStripDetectParams.ts` | `OCR_IMPORT_MAX_PRODUCT_COLUMNS`, `DEFAULT_COLUMN_STRIP_DETECT_PARAMS` |
| Layout routing (wide table / candidate pick) | `server/src/domain/labelLayout.ts`, `server/src/integrations/imageLayoutHint.ts` | `inferLabelLayoutFromText`, `pickImportTextCandidateIndex`, `inferLabelLayoutHint` |
| Import job progress (server phases) | `server/src/import/importJobProgress.ts`, `web/src/lib/runImportWithProgress.ts` | `reportImportJobStep`, `GET /api/import-jobs/:id`, `createImportProgressRunner` |
| Variety-pack column strips (12b part B) | `server/src/integrations/labelColumnStrips.ts` | `detectColumnStrips`, `extractColumnStripBuffers`, `shouldRunColumnStripOcr` |
| Shared label + value grid | `server/src/integrations/sharedLabelValueGrid.ts`, `server/src/domain/sharedLabelGridParams.ts` | `extractSharedLabelGridBuffers`, `sharedRailLayoutFromInkProfile` |
| Variety pack grid pipeline (gated steps 1–4; `shared_rail` + `per_column_labels`) | `server/src/integrations/varietyPackGridPipeline.ts`, `server/src/integrations/ruledTableGridDetect.ts`, [variety-pack-grid-pipeline.md](./variety-pack-grid-pipeline.md), [label-table-terminology.md](./label-table-terminology.md) | `runVarietyPackGridPipeline`, `detectSharedLabelValueGrid`, `runVarietyPackGridStep1` … `Step4` |
| Column strip stitch | `server/src/domain/stitchColumnStripTexts.ts` | `stitchColumnStripOcrTexts`; wired in `extractImageLabel` |
| Shared label grid stitch | `server/src/domain/stitchSharedLabelGridTexts.ts` | `stitchSharedLabelGridTexts`, `diagnoseSharedLabelGridStitch`; tried before full-width strips in `extractImageLabel` |
| Split single label | `server/src/integrations/splitSingleLabel.ts`, `server/src/domain/stitchSplitLabelHalves.ts` | `detectSplitSingleLabel`, `stitchSplitLabelHalves` when `singleSubjectInFocus` |
| Curved-rule dewarp (split halves) | `server/src/domain/curvedRuleDewarp.ts`, `server/src/integrations/curvedLabelDewarp.ts` | `detectCurvedRules`, `dewarpToStraightRules`, `dewarpCurvedLabelRules`, `buildDewarpedStripOcrVariants` |
| Serving size / servings per container vote (OCR candidates) | `server/src/domain/labelServingVote.ts` | `voteServingFields` |
| %DV row inference (unreadable names) | `server/src/domain/labelDailyValueRowInference.ts` | `inferDailyValueRows`, `appendDailyValueInferredRows` |
| Image analysis geometry (shared) | `server/src/domain/imageAnalysisGeometry.ts` | `IMAGE_ANALYSIS_WIDTH`, side/crop fractions |
| Column-strip geometry | `server/src/domain/columnStripDetectParams.ts` | `DEFAULT_COLUMN_STRIP_DETECT_PARAMS` |
| Focus crop geometry | `server/src/domain/focusCropParams.ts` | `DEFAULT_FOCUS_CROP_PARAMS` |
| Adaptive threshold geometry | `server/src/domain/adaptiveThresholdParams.ts` | `blockSizeFraction` vs `min(width,height)` |
| Resolution-invariant pipelines doc | [resolution-invariant-image-pipelines.md](./resolution-invariant-image-pipelines.md) | Named fraction params for image geometry |
| Image preprocess (Sharp) | `server/src/integrations/ocrPreprocess.ts` | `buildOcrImageVariants`, `easyOcrVariantSubset`, `tesseractVariantSubset` |
| Focus / threshold variants | `server/src/integrations/focusCrop.ts`, `adaptiveThreshold.ts` | `focusCropVariants`, `adaptiveThresholdVariants` |
| EasyOCR (Python) | `server/src/integrations/easyOcr.ts`, `server/python/easyocr_label.py` | `extractEasyOcrTextsFromVariants`, `extractEasyOcrTextsForJobs`, `easyOcrPassEnvironments` |
| Label vs menu detection | `server/src/domain/nutritionImport.ts` | `buildNutritionImport` |
| Full label parse (text → nutrients) | `server/src/domain/parseLabel.ts` | `parseNutritionLabel`, `readSodiumMgNoisy` |
| Variety-pack column table | `server/src/domain/parseMultiProductLabelTable.ts` | `parseMultiProductLabelTable` |
| Per-slot merge across OCR strings | `server/src/domain/labelSlotExtract.ts` | `mergeSlotReadingsAcrossCandidates`, `assessSlotConsensus`, `extractSlotReadingsFromText` |
| Portrait-single OCR profile | `server/src/domain/portraitSingleOcrParams.ts` | `isPortraitSingleOcrHint`, `PORTRAIT_SINGLE_*` caps, `portraitSingleOcrEnabled` |
| Progressive OCR gate (Tess → Easy) | `server/src/domain/labelOcrMacroReadiness.ts` | `assessCoreMacroReadiness` (missing / contested / inconsistent core macros) |
| Contested-row re-read | `server/src/domain/labelRowReread.ts`, `server/src/integrations/ocrPreprocess.ts` | `findSlotRowLine`, `rowCropRect`, `buildStackedRowCrops` |
| OCR stage timing | `server/src/domain/ocrPipelineStages.ts`, `server/src/integrations/ocrPipelineTimer.ts` | `OcrPipelineTimer`, `PIPELINE_STAGE_LABELS` |
| Units, macro-gap sodium | `server/src/domain/labelUnits.ts` | `readSodiumFromMacroGap`, `readNutrientAmountInSlice`, `assignByVariantLabelWindow` |
| Fuzzy row names (Sedium, Tolal fat) | `server/src/domain/labelVariants.ts` | `findVariantLabelAnchors`, `matchVariantLabelToken` |
| OCR character normalization | `server/src/domain/ocrConfusables.ts` | confusable maps used by parsers |
| Anchor windows for rows | `server/src/domain/labelBoundaries.ts` | `sliceForLabelAnchor`, `LABEL_SLOT_ORDER` |
| Serving header OCR | `server/src/domain/labelHeaderParse.ts` | `parseServingsPerContainerVariant`, header matchers |
| Import field confidence (UI) | `server/src/domain/labelFieldReview.ts` | review map for draft fields |
| Candidate scoring | `server/src/domain/labelSlots.ts`, `labelSlotExtract.ts` | `scoreLabelExtraction`; `primaryCandidateIndex` |
| URL / PDF text import | `server/src/integrations/importUrl.ts`, `htmlText.ts` | `importNutritionFromUrl` |
| Recipe web pages (JSON-LD + text fallback) | `server/src/integrations/recipeJsonLd.ts`, `jsonLd.ts`, `server/src/domain/parseRecipePage.ts` | `recipeCardFromJsonLd`, `recipeCardFromPageText`, `pageTitleFromHtml` |
| Pasted recipe text import (ingredients + steps) | `server/src/domain/parseRecipeText.ts`, `server/src/routes/foodRoutes.ts` | `parsePastedRecipeText`, `POST /api/import-recipe-text` |
| Scanned PDF OCR (text vs label mode, worker pool) | `server/src/integrations/ocrScannedPdf.ts` | `extractPdfTextWithOcrFallback`, `classifyPdfPages`, `stripPdfPageMarkers`, `pdfOcrWorkerCount` |
| Recipe-card front geometry (ingredient table from word boxes) | `server/src/domain/recipeCardLayout.ts` | `reconstructRecipePageLayout`, `findPageTitle` |
| Recipe booklets (front/back cards → one draft each) | `server/src/domain/recipeBooklet.ts`, `nutritionImport.ts` | `groupRecipeBookletCards`, `buildRecipeBookletDraft`, `cleanRecipeStepText`, `normalizeKitQuantity` |
| URL label-image OCR fallback | `server/src/integrations/urlLabelImages.ts` | `extractLabelImageCandidates`, `importNutritionFromUrlWithImageFallback` |
| Menu tables (non-label HTML) | `server/src/domain/parseMenuTable.ts`, `menuTableSchema.ts` | table-driven columns |
| Sectioned PDF nutrition guides (stacked headers, size/portion variants) | `server/src/domain/parseMenuTextSections.ts` | `parseMenuTextSections` |
| Clearable numeric fields | `web/src/components/DecimalInput.tsx` | `DecimalInput` |

**Env (runtime):** `.env.example` — `EASYOCR_ENABLED`, `EASYOCR_MAX_VARIANTS`, `EASYOCR_AB`, `TESSERACT_MAX_VARIANTS`, `TESSERACT_DUAL_PSM`, `OCR_PORTRAIT_SINGLE` (`0` = disable portrait-single profile).

**Playbook:** [playbooks/label-ocr-and-parsing.md](./playbooks/label-ocr-and-parsing.md)

## Food import UI (web)

| Concern | Module | Key symbols |
| --- | --- | --- |
| Label / PDF / URL import page | `web/src/pages/FoodPage.tsx` | `FoodEditor`, `uploadFile`, `startProcessMessages` |
| Drop zone, camera, URL field | `web/src/components/FoodImportPanel.tsx` | `FoodImportPanel` |
| Recipe editor + scratch / link / text / card import | `web/src/pages/FoodPage.tsx`, `web/src/components/RecipeImportCard.tsx`, `web/src/components/AddIngredientDialog.tsx`, `web/src/components/OnlineIngredientPicker.tsx`, `web/src/components/RecipeStepsEditor.tsx` | `RecipeEditor`, `RecipeImportCard`, `AddIngredientDialog`, `OnlineIngredientPicker`, `RecipeStepsEditor`, `importRecipeLink`, `importRecipeText` |
| Progress bar + steps | `web/src/components/ImportProgress.tsx` | `ImportProgress`, `ImportProgressState` |
| Step copy (image/PDF/URL) | `web/src/lib/importProcessingSteps.ts` | `IMAGE_IMPORT_STEPS`, … |
| Field-level review flags | `web/src/importFieldReview.ts` | maps server review → form |
| Capture hints | `web/src/components/LabelCaptureHints.tsx` | partial import messaging |

**Playbook:** [playbooks/food-import-ui.md](./playbooks/food-import-ui.md)

## Routes (server)

| Prefix / area | File | Notable handlers |
| --- | --- | --- |
| Setup, login, targets, diet presets | `server/src/routes/authRoutes.ts` | login, targets |
| Password recovery (server-driven) | `server/src/routes/authRoutes.ts` | `resetRequest`, `resetPassword`, `resetValidate` |
| Password recovery (email-based) | `server/src/routes/authRoutes.ts` | `setEmail`, `verifyEmail`, `removeEmail`, `resetRequestByEmail`, `resetValidateByEmail` |
| Dashboard, family board | `server/src/routes/boardRoutes.ts` | dashboard, family |
| Foods, uploads, compose, search, recipe text | `server/src/routes/foodRoutes.ts` | `receiveUpload`, `importFromUrl`, `importRecipeFromText`, `searchIngredients`, `importIngredientFromSearch` |
| Meal + hydration logs | `server/src/routes/logRoutes.ts` | ad-hoc logs, `logTargetUserId` (log for another member) |
| Weight prefs + entries | `server/src/routes/weightRoutes.ts`, `weightStatus.ts` | — |
| Meal plan (OpenCookbook) | `server/src/routes/mealPlanRoutes.ts` | — |
| Goal alert dismiss | `server/src/routes/alertRoutes.ts` | — |
| Server settings (admin) | `server/src/routes/settingsRoutes.ts` | `GET/PUT /api/settings/server` |

## Web pages

| URL path | Component |
| --- | --- |
| `/` | `web/src/pages/DashboardPage.tsx` |
| `/add` | `web/src/pages/AddLogPage.tsx` |
| `/plan` | `web/src/pages/PlanPage.tsx` |
| `/library` | `web/src/pages/LibraryPage.tsx` |
| `/foods/new`, `/foods/edit`, `/recipes/*` | `web/src/pages/FoodPage.tsx` |
| `/family` | `web/src/pages/FamilyPage.tsx` |
| `/settings` | `web/src/pages/SettingsPage.tsx` |
| `/weight` | `web/src/pages/WeightPage.tsx` |
| `/login`, `/setup` | `web/src/pages/LoginPage.tsx`, `SetupPage.tsx` |
| `/reset-password` | `web/src/pages/ResetPasswordPage.tsx` |

Shell / nav: `web/src/components/AppShell.tsx`.

## Today dashboard (UI building blocks)

| UI | Files |
| --- | --- |
| Date navigation | `web/src/components/DateBar.tsx`, `web/src/dateFormat.ts` |
| Macro pie + goal drawer | `web/src/components/MacroPieChart.tsx`, `GoalCards.tsx`, `web/src/goalCeiling.ts` |
| Meals list + log (+) | `web/src/components/DayLog.tsx` |
| Hydration stepper | `web/src/components/HydrationMeter.tsx` |
| Trends + weight sparkline | `web/src/components/TrendsPanel.tsx` |
| Family member cards | `web/src/components/FamilySummary.tsx` |

## Domain logic (server)

| Concern | Module |
| --- | --- |
| Day totals from logs | `server/src/domain/day.ts` |
| Nutrients, targets, scaling | `server/src/domain/nutrients.ts` |
| Custom meal math | `server/src/domain/compose.ts` |
| Ingredient notes + alt measures | `web/src/lib/ingredientLine.ts` (`parseIngredientParts`, `scaledIngredientDisplay`), `server/src/domain/foodInput.ts` (`readIngredientExtras`), `food_ingredients.notes` / `alt_measurements_json` |
| Trends series | `server/src/domain/trends.ts`, `server/src/db/trends.ts` |
| Family board (no weight) | `server/src/domain/familyView.ts` |
| Per-member insights | `server/src/domain/familyInsights.ts` |
| Weight reminders | `server/src/domain/weight.ts` |
| Diet templates | `server/src/domain/dietPresets.ts` |
| Grocery from meal plan | `server/src/domain/groceryList.ts` (unit-family merge: volume↔volume, weight↔weight; metric/imperial display via `targets.units`), `web/src/lib/measureUnits.ts` (shop-mode unit switching), `PlanPage.tsx` shop modes (Shop/Edit/Text) |
| Meal-plan shuffle (protein tags, main/side parts) | `server/src/domain/mealPlanGenerate.ts`, `server/src/domain/proteinTags.ts` |
| Goal alerts | `server/src/domain/alerts.ts`, `server/src/db/alerts.ts`, `web/src/components/GoalAlertBanners.tsx` |
| Timezone / local dates | `server/src/domain/time.ts` |

**Playbook:** [playbooks/family-privacy.md](./playbooks/family-privacy.md)

## Password recovery

| Concern | Module | Key exports / symbols |
| --- | --- | --- |
| Reset-token lifecycle | `server/src/db/passwordResets.ts` | `createPasswordResetToken`, `consumePasswordResetToken`, `deletePasswordResetTokensForUser`, `PASSWORD_RESET_TTL_MS` |
| Email-based reset-token lifecycle | `server/src/db/emailVerification.ts` | `createEmailToken`, `consumeEmailToken`, `deleteEmailTokensForUserAndPurpose`, `EMAIL_TOKEN_TTL_MS` |
| Direct password reset (server filesystem access, no API) | `server/scripts/reset-password.mjs` | `reset-password.mjs --user <name>` |
| Config flags | `server/src/config.ts` | `passwordResetEnabled`, `passwordResetSecret`, `emailResetEnabled`, `smtp` |
| Password hashing | `server/src/auth/passwords.ts` | `hashPassword`, `verifyPassword`, `hashToken` |
| Session invalidation on reset | `server/src/db/sessions.ts` | `deleteSessionsForUser` |
| Password update | `server/src/db/users.ts` | `updatePassword` |
| User email management | `server/src/db/users.ts` | `findUserByEmail`, `updateUserEmail`, `markEmailVerified` |

**Env (runtime):** `.env.example` — `PASSWORD_RESET_ENABLED=1` turns on the unauthenticated `/api/auth/reset-*` endpoints; `PASSWORD_RESET_SECRET` is required as the `X-Reset-Secret` header for `reset-request`. Reset tokens are single-use, expire after 1 hour, and invalidate all sessions for the account when used. `EMAIL_RESET_ENABLED=1` turns on email-based password reset; `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` configure the SMTP server for sending verification and reset emails.

**Playbook:** [playbooks/password-recovery.md](./playbooks/password-recovery.md)

## Data access (server `db/`)

| Table area | Module |
| --- | --- |
| Users, targets, household | `server/src/db/users.ts` |
| Foods, ingredients | `server/src/db/foods.ts` |
| Meal + hydration logs | `server/src/db/logs.ts` |
| Weight | `server/src/db/weight.ts` |
| Meal plan entries | `server/src/db/mealPlan.ts` |
| Uploads | `server/src/db/uploads.ts` |
| Server settings overrides | `server/src/db/serverSettings.ts` | `listServerSettings`, `setServerSettings` |

## Tests

See [server/src/test/README.md](../server/src/test/README.md) and [testing-standards.md](./testing-standards.md). `./deploy.sh` runs **`npm test`** unless `--skip-test`.

| Kind | Location | Search for |
| --- | --- | --- |
| HTTP integration | `server/src/test/integration/` | `api.test.ts`, `coverage.test.ts` |
| Test harness | `server/src/test/helpers.ts` | `createTestServer` |
| Label / parse unit | `server/src/test/unit/domain/parseLabel.test.ts` | `parseNutritionLabel`, sodium gap |
| Slot merge unit | `server/src/test/unit/domain/labelSlotExtract.test.ts` | `mergeSlotReadingsAcrossCandidates`, `assessSlotConsensus` |
| Progressive gate / row re-read units | `server/src/test/unit/domain/labelOcrMacroReadiness.test.ts`, `labelRowReread.test.ts` | `assessCoreMacroReadiness`, `findSlotRowLine` |
| EasyOCR env unit | `server/src/test/unit/integrations/easyOcr.test.ts` | `easyOcrPassEnvironments` |
| Family privacy unit | `server/src/test/unit/domain/familyView.test.ts` | `assertFamilyBoardIsPublic` |
| Web | `web/` | `npm run check` (no component tests yet) |

**Runner:** `server/package.json` → all `dist-test/**/*.test.js` after `tsc -p tsconfig.test.json`.

## Planned work (where to edit)

| ROADMAP phase | Primary touchpoints |
| --- | --- |
| **1** Quick log | `logRoutes.ts`, `db/logs.ts`, `AddLogPage.tsx`, `test/integration/api.test.ts` |
| **3** Weight history | `weightRoutes.ts`, `db/weight.ts`, `WeightPage.tsx`, `App.tsx`, `TrendsPanel.tsx` |
| **4a** Goal alerts | `domain/alerts.ts`, `db/alerts.ts`, `database.ts`, `boardRoutes.ts`, `alertRoutes.ts` |
| **5** PDF workflow | `foodRoutes.ts`, `FoodPage.tsx`, `parseLabel.ts`, `nutritionImport.ts` |
| **7** Plan extras | `mealPlanRoutes.ts`, `PlanPage.tsx`, `groceryList.ts`, `parseIngredientLine.ts` |
| **10** Meal-kit | `parseRecipeCard.ts`, `recipeBooklet.ts`, `recipeCardLayout.ts`, `mealKitEcosystems.ts`, `mealKitRoutes.ts`, `MealKitsPage.tsx`, `FoodPage.tsx` (`RecipeEditor`), `groceryList` + `kitLineKey` |
| **11** Data / backup | `db/backup.ts`, `db/persistence.ts`, `log/startupFailure.ts`, `deploy.sh`, `scripts/backup-data.sh`, playbook |
| **12** Multi-label import | `nutritionImport.ts`, `focusCrop.ts`, `foodRoutes.ts`, `FoodPage.tsx`, `ocrScannedPdf.ts` |
| **13** Tags | `database.ts`, `db/foods.ts`, `foodRoutes.ts`, library search UI |

See [ROADMAP.md](./ROADMAP.md) for acceptance criteria.

## Maintenance

When you add or move a **domain**, **integration**, or **import/OCR** module, add a row here (and a one-line update in [ARCHITECTURE.md](./ARCHITECTURE.md) if behavior is user-visible). Do **not** store line numbers in this file.
