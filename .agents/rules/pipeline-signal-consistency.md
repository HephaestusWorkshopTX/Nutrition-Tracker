---
description: Thread upstream pipeline decision signals through every downstream stage; no silent re-inference
alwaysApply: true
trigger: always_on
---

# Pipeline signal consistency

Applies to **multi-step flows** (grid detect → row plan → crops → OCR → parse), CLIs, and integration code.

When a multi-stage pipeline derives a **decision signal** from data, that signal is part of one story for the whole flow — not only the stage where it was first computed. Downstream stages must **honor or propagate** that signal through the rest of the process, not act as if the raw image or text alone were the only input.

## Signal

Any structured outcome an upstream stage uses to choose behavior, including:

- Trust / quality (e.g. glare cap, SNR, parse confidence)
- Layout mode (shared rail vs per-column, column count, band bounds)
- Geometry anchors (label boundary, body top, consensus mesh)
- Normalization choices (polarity, pitch, crop envelope)
- Counts, bounds, polarity

## Do

- **Propagate or honor** — pass signals through **plan / context objects** between stages; reuse the same producer (e.g. one luminance/glare model for all geometry that reads label-band pixels). Downstream stages must use the same signal, or a deterministic transform of it documented at the producer — never silently re-derive contradictory facts from raw inputs alone.
- **Explicit overrides** — if a later stage must ignore an upstream signal, say why (different coordinate space, intentional fallback) and make the override observable (log, metric, test, or typed field).
- **One producer per fact** — avoid parallel heuristics for the same decision (e.g. two unrelated “is this glare?” checks). Extend the canonical producer or thread its output through the plan object.
- Keep **debug viz and explain scripts** aligned with runtime signals — debug artifacts should expose the same signals the code used.

## Avoid

- A new branch that **re-decides** the same fact with a second ad-hoc heuristic.
- Downstream geometry that ignores trust/mode already computed upstream (classic bug class: glare-aware gutters, glare-blind row surfaces).

## Checklist before landing

1. What signals does this stage consume from upstream? What upstream signals does it assume?
2. Does any upstream stage already classify the same span / decide trust, bounds, or mode for this pixel/text span?
3. If this adds detection, does it extend the canonical producer or duplicate it?
4. What would we log or export so a failure shows **which signal** was wrong?

## Examples (illustrative)

| Good | Smell |
|------|--------|
| Row surfaces skip rule ink where column glare mask is untrusted (same luminance model as gutter detect) | Row warp reads substrip rules with no glare cap while gutters use `classifyBandLuminance` |
| OCR crop uses `plan.band` and `rowSurfaceMode` from grid pipeline | Crop code re-estimates body top from a second edge scan |
| Import picks candidate using layout hint + parse result | Import ignores layout retry outcome and always uses primary OCR |

Companion rules: `diagnosability.md`, `universal-algorithms.md`, `resolution-invariant-image-pipelines.md` (Nutrition-Tracker image geometry).
