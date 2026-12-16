import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePastedRecipeText } from '../../../domain/parseRecipeText.js';

test('parsePastedRecipeText formats standard headed recipe with bullets, web chrome, and nutrition', () => {
  const input = `
Lemon Herb Skillet Chicken
4.9 stars
Jump to Recipe
Print Recipe
Prep Time: 10 mins
Cook Time: 20 mins
Servings: 4

Ingredients:
▢ 4 boneless chicken breasts
▢ 2 tbsp olive oil
▢ 3 cloves garlic, minced
▢ 1/2 cup chicken broth
▢ Salt and pepper to taste

Instructions:
1. Pat chicken dry and season with salt and pepper.
2. Heat olive oil in a skillet over medium-high heat and sear chicken 5 minutes per side.
3. Add garlic and broth, then simmer until cooked through.

Nutrition Facts
Calories: 310 kcal | Protein: 38g | Fat: 14g | Carbohydrates: 4g | Fiber: 1g | Sodium: 420mg
`;

  const result = parsePastedRecipeText(input);
  assert.ok(result);
  assert.equal(result.draft.name, 'Lemon Herb Skillet Chicken');
  assert.equal(result.draft.makesServings, 4);
  assert.deepEqual(
    result.draft.ingredients.map((item) => item.name),
    [
      '4 boneless chicken breasts',
      '2 tbsp olive oil',
      '3 cloves garlic, minced',
      '1/2 cup chicken broth',
      'Salt and pepper to taste',
    ],
  );
  assert.deepEqual(result.draft.instructions.split('\n'), [
    'Pat chicken dry and season with salt and pepper.',
    'Heat olive oil in a skillet over medium-high heat and sear chicken 5 minutes per side.',
    'Add garlic and broth, then simmer until cooked through.',
  ]);
  assert.equal(result.draft.nutrients.calories, 310);
  assert.equal(result.draft.nutrients.protein, 38);
  assert.equal(result.draft.nutrients.fat, 14);
  assert.equal(result.draft.nutrients.carbs, 4);
  assert.equal(result.draft.nutrients.fiber, 1);
  assert.equal(result.draft.nutrients.sodium, 420);
});

test('parsePastedRecipeText handles headingless pasted blocks separated by blank lines', () => {
  const input = `
Roasted Broccoli Bowl

1 lb broccoli florets
2 tbsp olive oil
1/2 tsp garlic powder
1 cup cooked quinoa

Preheat oven to 425°F.
Toss broccoli with olive oil and garlic powder on a baking sheet.
Roast for 18 minutes until crisp at the edges.
Serve warm over quinoa.
`;

  const result = parsePastedRecipeText(input);
  assert.ok(result);
  assert.equal(result.draft.name, 'Roasted Broccoli Bowl');
  assert.equal(result.ingredientCount, 4);
  assert.equal(result.stepCount, 4);
  assert.equal(result.draft.ingredients[0]!.name, '1 lb broccoli florets');
  assert.equal(result.draft.instructions.split('\n')[0], 'Preheat oven to 425°F.');
});

test('parsePastedRecipeText splits a continuous headingless block at the ingredient-to-step transition', () => {
  const input = `
2 eggs
1/2 cup milk
1 cup flour
1 tbsp melted butter
Whisk eggs and milk in a bowl until smooth.
Fold in flour and butter to form a light batter.
Cook on a hot griddle until golden on both sides.
`;

  const result = parsePastedRecipeText(input);
  assert.ok(result);
  assert.equal(result.ingredientCount, 4);
  assert.equal(result.stepCount, 3);
  assert.equal(result.draft.ingredients[3]!.name, '1 tbsp melted butter');
  assert.match(result.draft.instructions.split('\n')[0]!, /^Whisk eggs/);
});

test('parsePastedRecipeText merges split quantity-only ingredient lines and standalone Step markers', () => {
  const input = `
## Pantry Pasta

**Ingredients**
8 oz
spaghetti
2 tbsp
olive oil
3 cloves
garlic, thinly sliced

**Directions**
Step 1
Bring a large pot of salted water to a boil and cook spaghetti until al dente.

Step 2
Warm olive oil in a pan and
gently cook garlic until fragrant.

Step 3
Toss pasta with the garlic oil and serve.
`;

  const result = parsePastedRecipeText(input);
  assert.ok(result);
  assert.equal(result.draft.name, 'Pantry Pasta');
  assert.deepEqual(
    result.draft.ingredients.map((item) => item.name),
    ['8 oz spaghetti', '2 tbsp olive oil', '3 cloves garlic, thinly sliced'],
  );
  assert.deepEqual(result.draft.instructions.split('\n'), [
    'Bring a large pot of salted water to a boil and cook spaghetti until al dente.',
    'Warm olive oil in a pan and gently cook garlic until fragrant.',
    'Toss pasta with the garlic oil and serve.',
  ]);
});

test('parsePastedRecipeText filters ingredient sub-headings and preserves instruction sub-headings', () => {
  const input = `
Ingredients
For the salad:
4 cups mixed greens
1 cup cherry tomatoes
For the dressing:
3 tbsp olive oil
1 tbsp lemon juice

Method
For the dressing:
1. Whisk olive oil and lemon juice together.
For the salad:
2. Toss greens and tomatoes with the dressing.
`;

  const result = parsePastedRecipeText(input);
  assert.ok(result);
  assert.deepEqual(
    result.draft.ingredients.map((item) => item.name),
    ['4 cups mixed greens', '1 cup cherry tomatoes', '3 tbsp olive oil', '1 tbsp lemon juice'],
  );
  assert.deepEqual(result.draft.instructions.split('\n'), [
    'For the dressing: Whisk olive oil and lemon juice together.',
    'For the salad: Toss greens and tomatoes with the dressing.',
  ]);
});

test('parsePastedRecipeText handles inline headings and single-paragraph instruction prose', () => {
  const input = `
Ingredients: 1 cup rolled oats, 2 cups water, 1 pinch salt
Instructions: Bring water and salt to a boil in a saucepan. Stir in 1 tbsp. butter and the oats, then lower heat. Simmer for 5 minutes until thickened.
`;

  const result = parsePastedRecipeText(input);
  assert.ok(result);
  assert.deepEqual(
    result.draft.ingredients.map((item) => item.name),
    ['1 cup rolled oats', '2 cups water', '1 pinch salt'],
  );
  assert.deepEqual(result.draft.instructions.split('\n'), [
    'Bring water and salt to a boil in a saucepan.',
    'Stir in 1 tbsp. butter and the oats, then lower heat.',
    'Simmer for 5 minutes until thickened.',
  ]);
});

test('parsePastedRecipeText handles reversed sections (instructions before ingredients)', () => {
  const input = `
Directions:
1. Combine all ingredients in a blender.
2. Blend on high for 45 seconds until smooth.

Ingredients:
1 cup frozen berries
1 banana
1 cup almond milk
`;

  const result = parsePastedRecipeText(input);
  assert.ok(result);
  assert.equal(result.ingredientCount, 3);
  assert.equal(result.stepCount, 2);
});

test('parsePastedRecipeText supports single-section pastes (ingredients only or instructions only)', () => {
  const ingredientsOnly = parsePastedRecipeText(`
2 cups flour
1 tsp baking powder
1/2 cup milk
`);
  assert.ok(ingredientsOnly);
  assert.equal(ingredientsOnly.ingredientCount, 3);
  assert.equal(ingredientsOnly.stepCount, 0);

  const stepsOnly = parsePastedRecipeText(`
1. Preheat oven to 375°F.
2. Bake for 25 minutes until golden brown.
`);
  assert.ok(stepsOnly);
  assert.equal(stepsOnly.ingredientCount, 0);
  assert.equal(stepsOnly.stepCount, 2);
});

test('parsePastedRecipeText returns null for empty or whitespace input', () => {
  assert.equal(parsePastedRecipeText('   \n\t  '), null);
});
