import { detectMealKitBrand } from './parseRecipeCard.js';
import { parseNutritionLabel } from './parseLabel.js';
import type { RecipeCardImportDraft } from './nutritionImport.js';

/**
 * General-purpose parser for copy-and-pasted recipe text.
 *
 * Composable stages:
 *   1. Normalize pasted lines (strip zero-width chars, markdown wrappers, noise).
 *   2. Detect explicit section headings (Ingredients / Instructions / Nutrition /
 *      stop sections) in any order — including inline "Ingredients: a, b, c".
 *   3. When headings are absent, classify lines structurally (quantity/unit
 *      patterns vs numbered/imperative instruction prose) and split into title,
 *      ingredients, and instructions blocks.
 *   4. Clean & format each list: merge split quantity-only lines, strip
 *      checkboxes/bullets, drop pure sub-headers from ingredients, merge
 *      standalone "Step N" / "N." markers and wrapped lines in instructions,
 *      and split single-paragraph prose into one clean step per line.
 */

export type PastedRecipeParseResult = {
  draft: RecipeCardImportDraft;
  ingredientCount: number;
  stepCount: number;
  summary: string;
};

const INGREDIENT_HEADING =
  /^(?:ingredients?|what\s+you(?:'|’)?ll\s+need|what\s+you\s+need|you(?:'|’)?ll\s+need|shopping\s+list|for\s+the\s+recipe|grocery\s+list)\s*[:：\-–—]?\s*(.*)$/i;

const INSTRUCTION_HEADING =
  /^(?:(?:cooking|baking|prep(?:aration)?)\s+)?(?:instructions?|directions?|method|steps?|preparation|procedure|how\s+to\s+(?:make|prepare)(?:\s+it)?)\s*[:：\-–—]?\s*(.*)$/i;

const NUTRITION_HEADING =
  /^(?:nutrition(?:\s+(?:facts?|info(?:rmation)?|values?|per\s+serving))?|macros?)\s*[:：\-–—]?\s*(.*)$/i;

const STOP_HEADING =
  /^(?:(?:recipe\s+|chef(?:'|’)?s\s+|cook(?:'|’)?s\s+)?notes?|tips?|variations?|storage|make\s+ahead|reviews?|ratings?|comments?|related(?:\s+recipes?)?|you\s+may\s+also\s+like|more\s+from|faq|frequently\s+asked|equipment|tools?\s+needed)\s*[:：\-–—]?\s*$/i;

const CHROME_LINE =
  /^(?:jump\s+to\s+recipe|print(?:\s+recipe)?|save(?:\s+recipe)?|pin(?:\s+recipe)?|share|rate\s+this\s+recipe|leave\s+a\s+review|add\s+to\s+(?:shopping\s+list|meal\s+plan)|deselect\s+all|select\s+all|cook\s+mode|prevent\s+your\s+screen|us\s+customary|metric|1x\s*2x\s*3x|\d+(?:\.\d+)?\s*(?:stars?|from\s+\d+\s+(?:votes?|reviews?)))$/i;

const META_LINE =
  /^(?:(?:prep|cook|bake|total|active)\s+time\b|(?:prep|cook|bake|total|active)\s*[:：\-–—]\s*\S|ready\s+in\s*[:：\-–—]?\s*\d|(?:serves?|servings?|yields?)\s*[:：\-–—]?\s*\d|(?:course|cuisine|category|author|source|calories|diet|keywords?|difficulty|level|equipment)\s*[:：\-–—])/i;

const BULLET_PREFIX = /^[\s•●◦▪▫▸►‣⁃▢☐☑✓✔□■*+\-–—]+/;
const STEP_MARKER_ONLY = /^(?:step\s*#?\s*\d{1,2}|\(?\d{1,2}\)?[.)：:])\s*$/i;
const STEP_MARKER_PREFIX = /^(?:step\s*#?\s*\d{1,2}\s*[:.)\-–—]?\s*|\(?\d{1,2}\)?\s*[.)：:]\s+)/i;

const FRAC_CHARS = '½¼¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚';
const QTY_PATTERN = String.raw`(?:\d+\s+\d+\s*\/\s*\d+|\d+(?:\.\d+)?(?:\s*[-–—to]+\s*\d+(?:\.\d+)?)?|\d+\s*\/\s*\d+|(?:\d+\s*)?[${FRAC_CHARS}])`;
const UNIT_WORDS =
  'oz|ounces?|lbs?|pounds?|g|grams?|kg|kilograms?|ml|milliliters?|l|liters?|cups?|c\\.|tbsp|tbs|tablespoons?|tsp|teaspoons?|cloves?|cans?|bunches?|heads?|packages?|pkgs?|slices?|sprigs?|pinch(?:es)?|dash(?:es)?|sticks?|quarts?|qts?|pints?|pts?|stalks?|ears?|fillets?|breasts?|thighs?|strips?|sheets?|leaves?|handfuls?|jars?|bottles?|bags?|boxes?|cartons?|blocks?|ribs?|inch(?:es)?|cm|x|×';

const QTY_ONLY_LINE = new RegExp(String.raw`^${QTY_PATTERN}(?:\s*(?:${UNIT_WORDS})\.?)?$`, 'i');
const LEADING_QTY_LINE = new RegExp(String.raw`^${QTY_PATTERN}(?:\s*(?:${UNIT_WORDS})\.?)?\s+\S`, 'i');
const UNIT_WORD_RE = new RegExp(String.raw`\b(?:${UNIT_WORDS})\b`, 'i');

const IMPERATIVE_START =
  /^(?:preheat|heat|warm|cook|bake|roast|broil|grill|fry|saut[eé]|simmer|boil|poach|steam|braise|stir|mix|whisk|combine|beat|fold|blend|puree|pur[eé]e|chop|slice|dice|mince|grate|shred|peel|core|trim|drain|rinse|wash|pat|pour|add|place|put|set|let|allow|remove|transfer|serve|garnish|season|sprinkle|drizzle|brush|spread|cover|uncover|refrigerate|chill|freeze|melt|brown|sear|toss|coat|bring|reduce|turn|flip|cut|divide|arrange|layer|top|press|roll|shape|cool|rest|line|grease|lightly|meanwhile|next|finally|lastly|once|when|after|while|in\s+a|using\s+a|into\s+a|on\s+a|to\s+(?:make|prepare|assemble|serve))\b/i;

/** Common culinary abbreviations ending in "." that do NOT end a sentence. */
const ABBREV_END = /\b(?:tbsp|tbs|tsp|oz|lb|lbs|pt|qt|approx|min|mins|hr|hrs|deg|no|vs|e\.g|i\.e|etc)\.$/i;

type SectionKind = 'preamble' | 'ingredients' | 'instructions' | 'nutrition' | 'stop';

type RawSection = {
  kind: SectionKind;
  lines: string[];
};

export function parsePastedRecipeText(rawText: string): PastedRecipeParseResult | null {
  const normalized = rawText
    .replace(/\u200B|\uFEFF/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!normalized) return null;

  const rawLines = normalized.split('\n');
  const sections = splitByHeadings(rawLines);
  const hasExplicitIngredients = sections.some((s) => s.kind === 'ingredients');
  const hasExplicitInstructions = sections.some((s) => s.kind === 'instructions');

  let title: string | null = null;
  let ingredientRaw: string[] = [];
  let instructionRaw: string[] = [];

  if (hasExplicitIngredients || hasExplicitInstructions) {
    const preamble = sections.filter((s) => s.kind === 'preamble').flatMap((s) => s.lines);
    title = guessTitleFromPreamble(preamble);
    ingredientRaw = sections.filter((s) => s.kind === 'ingredients').flatMap((s) => s.lines);
    instructionRaw = sections.filter((s) => s.kind === 'instructions').flatMap((s) => s.lines);

    // If only one heading existed and the preamble actually held the other
    // section (e.g. ingredients pasted above an "Instructions" heading), recover it.
    if (!hasExplicitIngredients && preamble.length > 0) {
      const recovered = extractHeadinglessIngredients(preamble, title);
      if (recovered.length > 0) ingredientRaw = recovered;
    }
    if (!hasExplicitInstructions && !hasExplicitIngredients) {
      // Unreachable here, handled below.
    }
  } else {
    const inferred = splitHeadinglessText(rawLines);
    title = inferred.title;
    ingredientRaw = inferred.ingredients;
    instructionRaw = inferred.instructions;
  }

  const ingredients = formatIngredientLines(ingredientRaw);
  const steps = formatInstructionSteps(instructionRaw);
  if (ingredients.length === 0 && steps.length === 0) return null;

  const servings = guessServings(normalized);
  const nutrition = extractNutrition(normalized);
  const brand = detectMealKitBrand(normalized);

  const draft: RecipeCardImportDraft = {
    name: title || '',
    brand,
    makesServings: servings,
    servingLabel: nutrition.servingLabel ?? '1 serving',
    nutrients: nutrition.nutrients,
    ingredients: ingredients.map((line) => ({ name: line, servings: 1 })),
    instructions: steps.join('\n'),
  };

  return {
    draft,
    ingredientCount: ingredients.length,
    stepCount: steps.length,
    summary: buildSummary(ingredients.length, steps.length, nutrition.hasValues),
  };
}

function cleanHeadingCandidate(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*{1,2}|_{1,2}/g, '')
    .replace(/\*{1,2}$|_{1,2}$/g, '')
    .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]+/u, '')
    .trim();
}

function matchHeading(line: string): { kind: SectionKind; rest: string } | null {
  const cleaned = cleanHeadingCandidate(line);
  if (!cleaned || cleaned.length > 160) return null;

  const ing = cleaned.match(INGREDIENT_HEADING);
  if (ing) {
    const rest = (ing[1] ?? '').trim();
    // Avoid matching a full sentence like "Ingredients are combined in a bowl."
    if (!rest || /[:：\-–—]\s*$/.test(cleaned.slice(0, cleaned.length - rest.length)) || LEADING_QTY_LINE.test(rest)) {
      return { kind: 'ingredients', rest };
    }
  }

  const ins = cleaned.match(INSTRUCTION_HEADING);
  if (ins) {
    const rest = (ins[1] ?? '').trim();
    const prefix = cleaned.slice(0, cleaned.length - rest.length);
    if (!rest || /[:：\-–—]\s*$/.test(prefix) || STEP_MARKER_PREFIX.test(rest) || IMPERATIVE_START.test(rest)) {
      return { kind: 'instructions', rest };
    }
  }

  const nut = cleaned.match(NUTRITION_HEADING);
  if (nut) {
    const rest = (nut[1] ?? '').trim();
    const prefix = cleaned.slice(0, cleaned.length - rest.length);
    if (!rest || /[:：\-–—]\s*$/.test(prefix) || /\b(?:kcal|calories|protein|carbs?|fat)\b/i.test(rest)) {
      return { kind: 'nutrition', rest };
    }
  }

  if (STOP_HEADING.test(cleaned)) {
    return { kind: 'stop', rest: '' };
  }

  return null;
}

function splitByHeadings(rawLines: string[]): RawSection[] {
  const sections: RawSection[] = [];
  let current: RawSection = { kind: 'preamble', lines: [] };

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      // Preserve blank lines inside sections so paragraph boundaries survive.
      if (current.lines.length > 0) current.lines.push('');
      continue;
    }

    const heading = matchHeading(trimmed);
    if (heading) {
      if (current.lines.length > 0 || current.kind !== 'preamble') {
        sections.push(current);
      }
      current = { kind: heading.kind, lines: [] };
      if (heading.rest) {
        if (heading.kind === 'ingredients') {
          for (const part of splitInlineIngredients(heading.rest)) {
            current.lines.push(part);
          }
        } else {
          current.lines.push(heading.rest);
        }
      }
      continue;
    }

    current.lines.push(raw);
  }
  sections.push(current);
  return sections;
}

function splitInlineIngredients(text: string): string[] {
  const bySemi = text.split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean);
  if (bySemi.length >= 2) return bySemi;
  const byComma = text.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
  if (byComma.length >= 2 && byComma.filter((item) => LEADING_QTY_LINE.test(item)).length >= 2) {
    return byComma;
  }
  return [text];
}

function splitHeadinglessText(rawLines: string[]): {
  title: string | null;
  ingredients: string[];
  instructions: string[];
} {
  // Group into non-empty blocks separated by blank lines.
  const blocks: string[][] = [];
  let current: string[] = [];
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      continue;
    }
    if (CHROME_LINE.test(trimmed)) continue;
    current.push(raw);
  }
  if (current.length > 0) blocks.push(current);

  if (blocks.length === 0) return { title: null, ingredients: [], instructions: [] };

  let title: string | null = null;
  let startIndex = 0;

  // Check if the opening single line (or first line of a block) is a title.
  const firstBlock = blocks[0]!;
  if (firstBlock.length === 1 && looksLikeTitleLine(firstBlock[0]!.trim()) && blocks.length >= 2) {
    title = cleanTitle(firstBlock[0]!.trim());
    startIndex = 1;
  } else if (firstBlock.length >= 3 && looksLikeTitleLine(firstBlock[0]!.trim())) {
    const restAreIngredients = firstBlock.slice(1).some((line) => isLikelyIngredientLine(line.trim()));
    if (restAreIngredients) {
      title = cleanTitle(firstBlock[0]!.trim());
      blocks[0] = firstBlock.slice(1);
    }
  }

  const remaining = blocks.slice(startIndex);
  const ingredients: string[] = [];
  const instructions: string[] = [];

  if (remaining.length >= 2) {
    // Classify each block as ingredients vs instructions, allowing mixed blocks to split.
    let seenInstructions = false;
    for (const block of remaining) {
      const cleanedLines = block.map((line) => line.trim()).filter((line) => !META_LINE.test(line));
      if (cleanedLines.length === 0) continue;
      if (!seenInstructions && blockLooksLikeIngredients(cleanedLines)) {
        ingredients.push(...cleanedLines);
      } else if (!seenInstructions && blockContainsTransition(cleanedLines)) {
        const split = splitLinesAtTransition(cleanedLines);
        ingredients.push(...split.ingredients);
        instructions.push(...split.instructions);
        if (split.instructions.length > 0) seenInstructions = true;
      } else {
        seenInstructions = true;
        instructions.push(...block, '');
      }
    }
    return { title, ingredients, instructions };
  }

  // Single continuous block: detect transition between ingredients and instructions.
  const singleLines = (remaining[0] ?? []).map((line) => line.trim()).filter((line) => !META_LINE.test(line));
  const split = splitLinesAtTransition(singleLines);
  return { title, ingredients: split.ingredients, instructions: split.instructions };
}

function blockLooksLikeIngredients(lines: string[]): boolean {
  if (lines.length === 0) return false;
  let ingredientScore = 0;
  let instructionScore = 0;
  for (const line of lines) {
    if (STEP_MARKER_ONLY.test(line) || STEP_MARKER_PREFIX.test(line)) {
      instructionScore += 2;
      continue;
    }
    if (isLikelyInstructionLine(line)) instructionScore += 2;
    else if (isLikelyIngredientLine(line)) ingredientScore += 2;
    else if (line.length <= 50 && !/[.!?]$/.test(line)) ingredientScore += 1;
    else instructionScore += 1;
  }
  return ingredientScore > instructionScore;
}

function blockContainsTransition(lines: string[]): boolean {
  if (lines.length < 2) return false;
  const firstIsIng = isLikelyIngredientLine(lines[0]!) || QTY_ONLY_LINE.test(lines[0]!);
  const laterHasIns = lines.slice(1).some((line) => isLikelyInstructionLine(line) || STEP_MARKER_PREFIX.test(line));
  return firstIsIng && laterHasIns;
}

function splitLinesAtTransition(lines: string[]): { ingredients: string[]; instructions: string[] } {
  const nonEmpty = lines.filter(Boolean);
  if (nonEmpty.length === 0) return { ingredients: [], instructions: [] };

  // Find the first index that clearly begins instructions.
  let transition = -1;
  for (let i = 0; i < nonEmpty.length; i += 1) {
    const line = nonEmpty[i]!;
    if (STEP_MARKER_ONLY.test(line) || STEP_MARKER_PREFIX.test(line) || isLikelyInstructionLine(line)) {
      transition = i;
      break;
    }
  }

  if (transition === -1) {
    // No clear instruction lines: treat short/quantified lines as ingredients, prose as instructions.
    const ingCount = nonEmpty.filter((line) => isLikelyIngredientLine(line) || QTY_ONLY_LINE.test(line)).length;
    if (ingCount > 0 || nonEmpty.every((line) => line.length <= 65 && !/[.!?]$/.test(line))) {
      return { ingredients: nonEmpty, instructions: [] };
    }
    return { ingredients: [], instructions: nonEmpty };
  }

  if (transition === 0) {
    return { ingredients: [], instructions: nonEmpty };
  }

  return {
    ingredients: nonEmpty.slice(0, transition),
    instructions: nonEmpty.slice(transition),
  };
}

function extractHeadinglessIngredients(preamble: string[], title: string | null): string[] {
  const candidates = preamble
    .map((line) => line.trim())
    .filter((line) => line && line !== title && !CHROME_LINE.test(line) && !META_LINE.test(line));
  const likely = candidates.filter((line) => isLikelyIngredientLine(line) || QTY_ONLY_LINE.test(line));
  if (likely.length >= 2 || (likely.length === 1 && candidates.length <= 2)) {
    return candidates.filter((line) => !isLikelyInstructionLine(line));
  }
  return [];
}

function isLikelyIngredientLine(line: string): boolean {
  const stripped = line.replace(BULLET_PREFIX, '').trim();
  if (!stripped || stripped.length > 130) return false;
  if (STEP_MARKER_ONLY.test(stripped) || STEP_MARKER_PREFIX.test(stripped)) return false;
  if (IMPERATIVE_START.test(stripped) && stripped.length > 35) return false;
  if (LEADING_QTY_LINE.test(stripped)) return true;
  if (BULLET_PREFIX.test(line) && stripped.length <= 85 && !/[.!?]\s+[A-Z]/.test(stripped)) return true;
  if (UNIT_WORD_RE.test(stripped) && stripped.length <= 80 && !/[.!?]$/.test(stripped)) return true;
  if (/\b(?:to\s+taste|as\s+needed|for\s+(?:serving|garnish|frying))\b/i.test(stripped) && stripped.length <= 75) {
    return true;
  }
  return false;
}

function isLikelyInstructionLine(line: string): boolean {
  const stripped = line.replace(BULLET_PREFIX, '').trim();
  if (!stripped) return false;
  if (STEP_MARKER_ONLY.test(stripped) || STEP_MARKER_PREFIX.test(stripped)) return true;
  if (LEADING_QTY_LINE.test(stripped) && stripped.length <= 90) return false;
  if (IMPERATIVE_START.test(stripped) && (stripped.length >= 22 || /[.!?]$/.test(stripped))) return true;
  // Multi-sentence or long prose ending with sentence punctuation.
  if (/[.!?]\s+[A-Z]/.test(stripped)) return true;
  if (stripped.length >= 65 && /[.!?]$/.test(stripped) && !ABBREV_END.test(stripped)) return true;
  return false;
}

function looksLikeTitleLine(line: string): boolean {
  const cleaned = cleanTitle(line);
  if (cleaned.length < 3 || cleaned.length > 90) return false;
  if (!/[a-z]/i.test(cleaned)) return false;
  if (CHROME_LINE.test(cleaned) || META_LINE.test(cleaned)) return false;
  if (LEADING_QTY_LINE.test(cleaned) || QTY_ONLY_LINE.test(cleaned)) return false;
  if (STEP_MARKER_ONLY.test(cleaned) || STEP_MARKER_PREFIX.test(cleaned)) return false;
  if (IMPERATIVE_START.test(cleaned) && cleaned.length > 30) return false;
  if (/[.!?]$/.test(cleaned)) return false;
  return true;
}

function cleanTitle(line: string): string {
  return line
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*{1,2}|_{1,2}/g, '')
    .replace(/\*{1,2}$|_{1,2}$/g, '')
    .replace(/^recipe\s*[:：\-–—]\s*/i, '')
    .trim();
}

function guessTitleFromPreamble(preamble: string[]): string | null {
  const cleaned = preamble.map((line) => line.trim()).filter(Boolean);
  for (const line of cleaned) {
    if (looksLikeTitleLine(line)) return cleanTitle(line);
  }
  return null;
}

function isIngredientSubheading(line: string): boolean {
  const cleaned = cleanHeadingCandidate(line);
  if (!cleaned) return true;
  if (/^for\s+the\s+[\w\s'-]{2,40}[:：]?$/i.test(cleaned) && !/\d/.test(cleaned)) return true;
  if (/^[\w\s&'-]{2,35}[:：]$/.test(cleaned) && !/\d/.test(cleaned) && !UNIT_WORD_RE.test(cleaned)) return true;
  return false;
}

function formatIngredientLines(rawLines: string[]): string[] {
  const cleaned: string[] = [];
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (CHROME_LINE.test(trimmed) || META_LINE.test(trimmed)) continue;
    const stripped = trimmed.replace(BULLET_PREFIX, '').replace(/\s+/g, ' ').trim();
    if (!stripped || stripped.length > 180) continue;
    if (/^\d+\s*$/.test(stripped) && cleaned.length > 0 && !QTY_ONLY_LINE.test(stripped)) continue;
    if (isIngredientSubheading(stripped)) continue;
    cleaned.push(stripped);
  }

  // Merge split lines where a quantity(+unit) sits alone on its own line
  // right before the ingredient name (common when copying modern recipe cards).
  const merged: string[] = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const line = cleaned[i]!;
    const next = cleaned[i + 1];
    if (
      next
      && QTY_ONLY_LINE.test(line)
      && !QTY_ONLY_LINE.test(next)
      && !LEADING_QTY_LINE.test(next)
    ) {
      merged.push(`${line} ${next}`.replace(/\s+/g, ' ').trim());
      i += 1;
      continue;
    }
    if (line.length >= 2) merged.push(line);
  }

  return merged;
}

function formatInstructionSteps(rawLines: string[]): string[] {
  const trimmedLines = rawLines.map((line) => line.trim());
  const nonEmpty = trimmedLines.filter((line) => line && !CHROME_LINE.test(line) && !META_LINE.test(line));
  if (nonEmpty.length === 0) return [];

  const hasExplicitNumbers = nonEmpty.some((line) => STEP_MARKER_ONLY.test(line) || STEP_MARKER_PREFIX.test(line));
  const steps: string[] = [];
  let pendingHeading: string | null = null;
  let expectingStepText = false;

  for (const raw of trimmedLines) {
    const line = raw.trim();
    if (!line) {
      // Blank line ends wrapped continuation when steps aren't explicitly numbered.
      continue;
    }
    if (CHROME_LINE.test(line) || META_LINE.test(line)) continue;

    // Standalone "Step 1" or "1." on its own line → next line starts the step.
    if (STEP_MARKER_ONLY.test(line)) {
      expectingStepText = true;
      continue;
    }

    // Sub-heading like "For the sauce:" → prepend to the next step so nothing is lost.
    if (/^[\w\s&'-]{2,40}[:：]$/.test(cleanHeadingCandidate(line)) && !STEP_MARKER_PREFIX.test(line)) {
      pendingHeading = cleanHeadingCandidate(line);
      continue;
    }

    const isNumbered = STEP_MARKER_PREFIX.test(line);
    const isBulleted = BULLET_PREFIX.test(line);
    const text = line
      .replace(STEP_MARKER_PREFIX, '')
      .replace(BULLET_PREFIX, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;

    const withHeading = pendingHeading ? `${pendingHeading} ${text}` : text;
    pendingHeading = null;

    if (expectingStepText || isNumbered || isBulleted) {
      steps.push(withHeading);
      expectingStepText = false;
      continue;
    }

    // If the instruction block uses explicit step numbers, unnumbered lines
    // following a step are wrapped continuation lines of that step.
    if (hasExplicitNumbers && steps.length > 0) {
      steps[steps.length - 1] = `${steps[steps.length - 1]} ${withHeading}`;
      continue;
    }

    steps.push(withHeading);
  }

  // If the entire instructions block was one long multi-sentence paragraph,
  // break it into individual steps on safe sentence boundaries.
  if (steps.length === 1 && steps[0]!.length > 90) {
    const split = splitIntoSentences(steps[0]!);
    if (split.length > 1) return split;
  }

  return steps;
}

function splitIntoSentences(text: string): string[] {
  const results: string[] = [];
  let start = 0;
  const matcher = /([.!?])\s+(?=[A-Z0-9("'])/g;
  let match: RegExpExecArray | null;
  while ((match = matcher.exec(text)) !== null) {
    const candidate = text.slice(start, match.index + 1).trim();
    if (ABBREV_END.test(candidate)) continue;
    if (candidate) results.push(candidate);
    start = match.index + match[0].length;
  }
  const tail = text.slice(start).trim();
  if (tail) results.push(tail);
  return results;
}

function guessServings(text: string): number {
  const patterns = [
    /\bservings?\s*[:：\-–—]?\s*(\d{1,2})\b/i,
    /\bserves?\s*[:：\-–—]?\s*(\d{1,2})\b/i,
    /\byields?\s*[:：\-–—]?\s*(\d{1,2})\b/i,
    /\bmakes?\s+(\d{1,2})\s+servings?\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return Math.max(1, Number(match[1]));
  }
  return 1;
}

function extractNutrition(text: string): {
  servingLabel: string | null;
  nutrients: RecipeCardImportDraft['nutrients'];
  hasValues: boolean;
} {
  // Replace inline pipe/bullet delimiters with newlines so parseNutritionLabel
  // can read compact blog nutrition lines like "Calories: 320 kcal | Protein: 24g | Fat: 12g".
  const normalized = text.replace(/\s*[|·•]\s*/g, '\n');
  const parsed = parseNutritionLabel(normalized);
  const n = parsed.nutrients;
  const hasValues = n.calories > 0 || n.protein > 0 || n.fat > 0 || n.carbs > 0 || n.fiber > 0 || n.sodium > 0;
  return {
    servingLabel: parsed.servingLabel,
    nutrients: n,
    hasValues,
  };
}

function buildSummary(ingredientCount: number, stepCount: number, hasNutrition: boolean): string {
  const parts: string[] = [];
  if (ingredientCount > 0) parts.push(`${ingredientCount} ingredient${ingredientCount === 1 ? '' : 's'}`);
  if (stepCount > 0) parts.push(`${stepCount} instruction step${stepCount === 1 ? '' : 's'}`);
  if (hasNutrition) parts.push('nutrition');
  return `Formatted ${parts.join(', ')} from pasted text. Review below, then save.`;
}
