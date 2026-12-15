---
description: Quick vs full tests; AskQuestion for long runs; commit batching suggestions
alwaysApply: true
trigger: always_on
---

# Testing tiers and commit hygiene

**PAUL phase:** APPLY verify steps + the UNIFY gate — `test:quick` after edits, fuller tiers before commit/deploy.

## Two automated tiers (Nutrition-Tracker)

| Tier | Command | When agents run | Typical duration |
|------|---------|-----------------|------------------|
| **Quick** | `npm run test:quick` | **After substantive edits** in NT — no ask required | ~10s (typecheck + tests minus `*localFixtures*`) |
| **Full** | `npm test` | Before deploy/"ready to merge", or when OCR/fixture paths changed | ~2 min; includes `*.localFixtures.test.js` when photos exist |

Quick includes API integration tests — integration is **not** the slow tier. Server `test:run:quick` excludes compiled `*.localFixtures.test.js`; full `test:run` runs all `dist-test/**/*.test.js`. Repo-root `npm test` = `./deploy.sh` unless `--skip-test`.

### Comprehensive (manual — always ask)

Not part of `npm test` (e.g. `ocr:local-test-images`, manifest pipeline scripts on `local/test-images/`). **Before starting:** AskQuestion yes/no with a runtime estimate (~1–15 min by photo count). Do not run unless the user chooses yes.

### Other repos

Use project `npm test`/package tests; **AskQuestion** when the suite is ≥ ~30s or I/O-heavy unless the user asked to run tests.

## Measured reference (dev machine)

`test:quick` ~10s; full `npm test` ~2 min. Docs: `Apps/Nutrition-Tracker/docs/testing-standards.md`. Logs: `local/test-last-run-quick.log`, `local/test-last-run.log`.

## Commits

- **Do not commit** unless the user explicitly asks (`git-branch-check.md`).
- With many uncommitted files or a long edit session, **suggest** review/commit — optionally split into smaller commits by concern; AskQuestion for split vs single.
- Quick tests validate types/regressions; they do not replace user review of the diff.
