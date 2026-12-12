import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_TARGETS } from '../../domain/nutrients.js';
import { shiftLocalDate } from '../../domain/time.js';
import { api, withTestServer } from '../helpers.js';

async function householdToday(port: number, cookie: string): Promise<string> {
  const dashboard = await api<{ today: string }>(port, '/api/dashboard', { cookie });
  return dashboard.body.today;
}

test('health, setup, dashboard, family privacy, and trends', async () => {
  await withTestServer(async ({ port }) => {
    const health = await api<{ ok: boolean; setupRequired: boolean; build: { commit: string } }>(port, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.setupRequired, true);
    assert.equal(typeof health.body.build.commit, 'string');

    const healthTrailingSlash = await api<{ ok: boolean; setupRequired: boolean }>(port, '/api/health/');
    assert.equal(healthTrailingSlash.status, 200);
    assert.equal(healthTrailingSlash.body.ok, true);

    const setup = await api<{ user: { name: string } }>(port, '/api/setup', {
      method: 'POST',
      body: { name: 'Morgan', password: 'password1', householdName: 'Home' },
    });
    assert.equal(setup.status, 200);
    assert.equal(setup.body.user.name, 'Morgan');

    const ready = await api<{ setupRequired: boolean }>(port, '/api/health', { cookie: setup.cookie });
    assert.equal(ready.body.setupRequired, false);

    await api(port, '/api/targets', {
      method: 'PUT',
      cookie: setup.cookie,
      body: { ...DEFAULT_TARGETS, units: 'imperial', protein: 120 },
    });

    const food = await api<{ food: { id: string } }>(port, '/api/foods', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        name: 'Greek yogurt',
        brand: null,
        kind: 'packaged',
        servingLabel: '1 cup',
        nutrients: { calories: 150, protein: 15, fiber: 0, fat: 4, carbs: 12, sodium: 80, extras: [] },
        isFavorite: false,
        isDrink: false,
        drinkMl: null,
        source: 'manual',
      },
    });
    assert.equal(food.status, 201);

    const day = await householdToday(port, setup.cookie);
    const eatenAt = `${day}T12:00`;
    const log = await api(port, '/api/logs', {
      method: 'POST',
      cookie: setup.cookie,
      body: { foodId: food.body.food.id, slot: 'meal', servings: 1, eatenAt, drinkMl: null },
    });
    assert.equal(log.status, 201);

    const dashboard = await api<{
      totals: { calories: number; protein: number };
      targets: { units: string; protein: number };
      trends: { points: Array<{ calories: number }> };
    }>(port, `/api/dashboard?days=7&date=${day}`, { cookie: setup.cookie });
    assert.equal(dashboard.status, 200);
    assert.equal(dashboard.body.totals.calories, 150);
    assert.equal(dashboard.body.totals.protein, 15);
    assert.equal(dashboard.body.targets.units, 'imperial');
    assert.equal(dashboard.body.targets.protein, 120);
    assert.equal(dashboard.body.trends.points.length, 7);
    assert.equal(dashboard.body.trends.points.at(-1)?.calories, 150);

    const family = await api<{ members: Array<{ user: { name: string } }> }>(port, '/api/family', { cookie: setup.cookie });
    assert.equal(family.status, 200);
    assert.equal(family.body.members[0]?.user.name, 'Morgan');
    assert.equal(JSON.stringify(family.body).toLowerCase().includes('weight'), false);
  });
});

test('ad-hoc log updates dashboard without library food', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await api<{ user: { name: string } }>(port, '/api/setup', {
      method: 'POST',
      body: { name: 'Sam', password: 'password1', householdName: 'Home' },
    });
    await api(port, '/api/targets', {
      method: 'PUT',
      cookie: setup.cookie,
      body: { ...DEFAULT_TARGETS, calories: 2000 },
    });
    const day = await householdToday(port, setup.cookie);
    const eatenAt = `${day}T18:00`;
    const log = await api(port, '/api/logs', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        adHoc: true,
        name: 'Office pizza slice',
        slot: 'meal',
        servings: 2,
        eatenAt,
        nutrients: { calories: 250, protein: 10, fiber: 1, fat: 12, carbs: 28, sodium: 400, extras: [] },
      },
    });
    assert.equal(log.status, 201);
    const dashboard = await api<{ totals: { calories: number }; logs: Array<{ name: string }> }>(
      port,
      `/api/dashboard?date=${day}`,
      { cookie: setup.cookie },
    );
    assert.equal(dashboard.body.totals.calories, 500);
    assert.equal(dashboard.body.logs.some((row) => row.name === 'Office pizza slice'), true);
    const library = await api<{ foods: Array<{ name: string }> }>(port, '/api/foods', { cookie: setup.cookie });
    assert.equal(library.body.foods.some((row) => row.name === 'Office pizza slice'), false);
  });
});

test('meal log clientMutationId is idempotent', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await api<{ user: { name: string } }>(port, '/api/setup', {
      method: 'POST',
      body: { name: 'Sam', password: 'password1', householdName: 'Home' },
    });
    await api(port, '/api/targets', {
      method: 'PUT',
      cookie: setup.cookie,
      body: { ...DEFAULT_TARGETS, calories: 2000 },
    });
    const day = await householdToday(port, setup.cookie);
    const mutationId = '11111111-1111-4111-8111-111111111111';
    const payload = {
      adHoc: true,
      clientMutationId: mutationId,
      name: 'Trail mix',
      slot: 'snack',
      servings: 1,
      eatenAt: `${day}T15:00`,
      nutrients: { calories: 200, protein: 5, fiber: 3, fat: 10, carbs: 22, sodium: 50, extras: [] },
    };
    const first = await api<{ id: string }>(port, '/api/logs', { method: 'POST', cookie: setup.cookie, body: payload });
    const second = await api<{ id: string }>(port, '/api/logs', { method: 'POST', cookie: setup.cookie, body: payload });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(first.body.id, second.body.id);
    const dashboard = await api<{ totals: { calories: number } }>(
      port,
      `/api/dashboard?date=${day}`,
      { cookie: setup.cookie },
    );
    assert.equal(dashboard.body.totals.calories, 200);
  });
});

async function setupTwoMembers(port: number): Promise<{
  sam: { id: string; cookie: string };
  riley: { id: string; cookie: string };
  day: string;
}> {
  const setup = await api<{ user: { id: string } }>(port, '/api/setup', {
    method: 'POST',
    body: { name: 'Sam', password: 'password1', householdName: 'Home' },
  });
  const member = await api<{ user: { id: string } }>(port, '/api/users', {
    method: 'POST',
    cookie: setup.cookie,
    body: { name: 'Riley', password: 'password1', role: 'member' },
  });
  assert.equal(member.status, 201);
  const login = await api(port, '/api/auth/login', { method: 'POST', body: { name: 'Riley', password: 'password1' } });
  assert.equal(login.status, 200);
  const day = await householdToday(port, setup.cookie);
  return {
    sam: { id: setup.body.user.id, cookie: setup.cookie },
    riley: { id: member.body.user.id, cookie: login.cookie },
    day,
  };
}

function snack(day: string, name: string): Record<string, unknown> {
  return {
    adHoc: true,
    name,
    slot: 'snack',
    servings: 1,
    eatenAt: `${day}T10:00`,
    nutrients: { calories: 105, protein: 1, fiber: 3, fat: 0, carbs: 27, sodium: 1, extras: [] },
  };
}

async function dayLogNames(port: number, cookie: string, day: string): Promise<string[]> {
  const dashboard = await api<{ logs: Array<{ name: string }> }>(port, `/api/dashboard?date=${day}`, { cookie });
  return dashboard.body.logs.map((row) => row.name).sort();
}

test('log for another member: quick entries land on the chosen member only', async () => {
  await withTestServer(async ({ port }) => {
    const { sam, riley, day } = await setupTwoMembers(port);
    const forSam = await api(port, '/api/logs', { method: 'POST', cookie: riley.cookie, body: { ...snack(day, 'Banana'), userId: sam.id } });
    assert.equal(forSam.status, 201);
    const forRiley = await api(port, '/api/logs', { method: 'POST', cookie: sam.cookie, body: { ...snack(day, 'Apple'), userId: riley.id } });
    assert.equal(forRiley.status, 201);
    const self = await api(port, '/api/logs', { method: 'POST', cookie: sam.cookie, body: { ...snack(day, 'Pear'), userId: sam.id } });
    assert.equal(self.status, 201);
    const omitted = await api(port, '/api/logs', { method: 'POST', cookie: riley.cookie, body: snack(day, 'Plum') });
    assert.equal(omitted.status, 201);

    assert.deepEqual(await dayLogNames(port, sam.cookie, day), ['Banana', 'Pear']);
    assert.deepEqual(await dayLogNames(port, riley.cookie, day), ['Apple', 'Plum']);

    const family = await api<{ members: Array<{ user: { id: string }; logs: Array<{ name: string }> }> }>(
      port,
      `/api/family?date=${day}`,
      { cookie: sam.cookie },
    );
    const familyNames = (id: string) => family.body.members.find((row) => row.user.id === id)?.logs.map((row) => row.name).sort();
    assert.deepEqual(familyNames(sam.id), ['Banana', 'Pear']);
    assert.deepEqual(familyNames(riley.id), ['Apple', 'Plum']);
  });
});

test('log for another member: library food uses the chosen member and their goal alerts', async () => {
  await withTestServer(async ({ port }) => {
    const { sam, riley, day } = await setupTwoMembers(port);
    await api(port, '/api/targets', { method: 'PUT', cookie: riley.cookie, body: { ...DEFAULT_TARGETS, calories: 2000 } });
    const food = await api<{ food: { id: string } }>(port, '/api/foods', {
      method: 'POST',
      cookie: sam.cookie,
      body: {
        name: 'Lasagna tray',
        brand: null,
        kind: 'packaged',
        servingLabel: '1 tray',
        nutrients: { calories: 950, protein: 40, fiber: 6, fat: 45, carbs: 90, sodium: 1800, extras: [] },
        isFavorite: false,
        isDrink: false,
        drinkMl: null,
        source: 'manual',
      },
    });
    assert.equal(food.status, 201);
    const log = await api(port, '/api/logs', {
      method: 'POST',
      cookie: sam.cookie,
      body: { foodId: food.body.food.id, slot: 'meal', servings: 2, eatenAt: `${day}T19:00`, drinkMl: null, userId: riley.id },
    });
    assert.equal(log.status, 201);

    const rileyDay = await api<{ totals: { calories: number }; alerts: Array<{ id: string }> }>(
      port,
      `/api/dashboard?date=${day}`,
      { cookie: riley.cookie },
    );
    assert.equal(rileyDay.body.totals.calories, 1900);
    assert.ok(rileyDay.body.alerts.some((alert) => alert.id === 'calories-soft'));
    const samDay = await api<{ totals: { calories: number } }>(port, `/api/dashboard?date=${day}`, { cookie: sam.cookie });
    assert.equal(samDay.body.totals.calories, 0);
  });
});

test('log for another member: offline replay with the same clientMutationId stays idempotent', async () => {
  await withTestServer(async ({ port }) => {
    const { sam, riley, day } = await setupTwoMembers(port);
    const body = { ...snack(day, 'Granola bar'), userId: riley.id, clientMutationId: '22222222-2222-4222-8222-222222222222' };
    const first = await api<{ id: string }>(port, '/api/logs', { method: 'POST', cookie: sam.cookie, body });
    const second = await api<{ id: string }>(port, '/api/logs', { method: 'POST', cookie: sam.cookie, body });
    assert.equal(first.status, 201);
    assert.equal(second.body.id, first.body.id);
    assert.deepEqual(await dayLogNames(port, riley.cookie, day), ['Granola bar']);
    assert.deepEqual(await dayLogNames(port, sam.cookie, day), []);
  });
});

test('log for another member: /api/users lists each member\'s custom nutrient fields without goal amounts', async () => {
  await withTestServer(async ({ port }) => {
    const { sam, riley } = await setupTwoMembers(port);
    const saved = await api(port, '/api/targets', {
      method: 'PUT',
      cookie: riley.cookie,
      body: { ...DEFAULT_TARGETS, extras: [{ key: 'caffeine', label: 'Caffeine', amount: 200, unit: 'mg' }] },
    });
    assert.equal(saved.status, 200);
    const users = await api<{ users: Array<{ id: string; nutrientFields: unknown[] }> }>(port, '/api/users', { cookie: sam.cookie });
    const fieldsFor = (id: string) => users.body.users.find((row) => row.id === id)?.nutrientFields;
    assert.deepEqual(fieldsFor(riley.id), [{ key: 'caffeine', label: 'Caffeine', unit: 'mg' }]);
    assert.deepEqual(fieldsFor(sam.id), DEFAULT_TARGETS.extras.map(({ key, label, unit }) => ({ key, label, unit })));
  });
});

test('log for another member: rejects unknown members and requires sign-in', async () => {
  await withTestServer(async ({ port }) => {
    const { sam, day } = await setupTwoMembers(port);
    const unknown = await api(port, '/api/logs', { method: 'POST', cookie: sam.cookie, body: { ...snack(day, 'Ghost'), userId: 'nobody' } });
    assert.equal(unknown.status, 404);
    const wrongType = await api(port, '/api/logs', { method: 'POST', cookie: sam.cookie, body: { ...snack(day, 'Ghost'), userId: 42 } });
    assert.equal(wrongType.status, 404);
    const anonymous = await api(port, '/api/logs', { method: 'POST', body: { ...snack(day, 'Ghost'), userId: sam.id } });
    assert.equal(anonymous.status, 401);
    assert.deepEqual(await dayLogNames(port, sam.cookie, day), []);
  });
});

test('dashboard goal alerts and dismissals', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await api<{ user: { name: string } }>(port, '/api/setup', {
      method: 'POST',
      body: { name: 'Sam', password: 'password1', householdName: 'Home' },
    });
    await api(port, '/api/targets', {
      method: 'PUT',
      cookie: setup.cookie,
      body: { ...DEFAULT_TARGETS, calories: 2000 },
    });
    const day = await householdToday(port, setup.cookie);
    const eatenAt = `${day}T12:00`;
    await api(port, '/api/logs', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        adHoc: true,
        name: 'Big lunch',
        slot: 'meal',
        servings: 1,
        eatenAt,
        entryTotals: true,
        nutrients: { calories: 1900, protein: 50, fiber: 5, fat: 40, carbs: 100, sodium: 1000, extras: [] },
      },
    });
    const dashboard = await api<{ alerts: Array<{ id: string }> }>(port, `/api/dashboard?date=${day}`, { cookie: setup.cookie });
    assert.ok(dashboard.body.alerts.some((alert) => alert.id === 'calories-soft'));
    await api(port, '/api/alerts/dismiss', {
      method: 'POST',
      cookie: setup.cookie,
      body: { alertKey: 'calories-soft', localDate: day },
    });
    const after = await api<{ alerts: Array<{ id: string }> }>(port, `/api/dashboard?date=${day}`, { cookie: setup.cookie });
    assert.equal(after.body.alerts.some((alert) => alert.id === 'calories-soft'), false);
  });
});

test('weight history range and single entry delete', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await api<{ user: { id: string } }>(port, '/api/setup', {
      method: 'POST',
      body: { name: 'Alex', password: 'password1', householdName: 'Home' },
    });
    await api(port, '/api/weight/preference', {
      method: 'PUT',
      cookie: setup.cookie,
      body: { enabled: true, weekday: 1, unit: 'lb' },
    });
    const today = new Date().toISOString().slice(0, 10);
    const d1 = shiftLocalDate(today, -60);
    const d2 = shiftLocalDate(today, -5);
    await api(port, '/api/weight', {
      method: 'POST',
      cookie: setup.cookie,
      body: { weight: 180, unit: 'lb', localDate: d1 },
    });
    await api(port, '/api/weight', {
      method: 'POST',
      cookie: setup.cookie,
      body: { weight: 178, unit: 'lb', localDate: d2 },
    });
    const history = await api<{ weight: { entries: Array<{ id: string; localDate: string }> } }>(
      port,
      '/api/weight?historyDays=90',
      { cookie: setup.cookie },
    );
    assert.equal(history.body.weight.entries.length, 2);
    const removeId = history.body.weight.entries[0]?.id;
    assert.ok(removeId);
    await api(port, `/api/weight/${removeId}?historyDays=90`, { method: 'DELETE', cookie: setup.cookie });
    const after = await api<{ weight: { entries: unknown[] } }>(port, '/api/weight?historyDays=90', { cookie: setup.cookie });
    assert.equal(after.body.weight.entries.length, 1);
  });
});

test('custom recipes return ingredient lines for editing', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await api<{ user: { name: string } }>(port, '/api/setup', {
      method: 'POST',
      body: { name: 'Morgan', password: 'password1', householdName: 'Home' },
    });
    assert.equal(setup.status, 200);

    const yogurt = await api<{ food: { id: string } }>(port, '/api/foods', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        name: 'Greek yogurt',
        brand: null,
        kind: 'packaged',
        servingLabel: '1 cup',
        nutrients: { calories: 150, protein: 15, fiber: 0, fat: 4, carbs: 12, sodium: 80, extras: [] },
        isFavorite: false,
        isDrink: false,
        drinkMl: null,
        source: 'manual',
      },
    });
    assert.equal(yogurt.status, 201);

    const recipe = await api<{ food: { id: string } }>(port, '/api/foods/compose', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        name: 'Yogurt bowl',
        makesServings: 2,
        ingredients: [{ foodId: yogurt.body.food.id, servings: 1 }],
      },
    });
    assert.equal(recipe.status, 201);

    const loaded = await api<{
      food: { name: string; makesServings: number; ingredients: Array<{ name: string; servings: number; childFoodId: string | null }> };
    }>(port, `/api/foods/${recipe.body.food.id}`, { cookie: setup.cookie });
    assert.equal(loaded.status, 200);
    assert.equal(loaded.body.food.name, 'Yogurt bowl');
    assert.equal(loaded.body.food.makesServings, 2);
    assert.equal(loaded.body.food.ingredients.length, 1);
    assert.equal(loaded.body.food.ingredients[0]?.name, 'Greek yogurt');
    assert.equal(loaded.body.food.ingredients[0]?.childFoodId, yogurt.body.food.id);

    // Imported meal-kit card: unlinked text lines, nutrition from the card label.
    const kitRecipe = await api<{ food: { id: string; nutrients: { calories: number; protein: number } } }>(port, '/api/foods/compose', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        name: 'Moroccan Chicken Bowls',
        makesServings: 2,
        nutrients: { calories: 640, protein: 42, fiber: 8, fat: 22, carbs: 61, sodium: 980 },
        ingredients: [
          { name: 'Chicken breasts', servings: 2, foodId: null },
          { name: 'Quinoa', servings: 1, foodId: null },
        ],
      },
    });
    assert.equal(kitRecipe.status, 201);
    assert.equal(kitRecipe.body.food.nutrients.calories, 640);
    assert.equal(kitRecipe.body.food.nutrients.protein, 42);

    // Editing it (text-only lines, one now linked) keeps the card's label nutrition.
    const edited = await api<{ food: { name: string; nutrients: { calories: number; protein: number } } }>(port, `/api/foods/${kitRecipe.body.food.id}`, {
      method: 'PATCH',
      cookie: setup.cookie,
      body: {
        name: 'Moroccan Chicken Bowls (edited)',
        kind: 'custom',
        makesServings: 2,
        servingLabel: '1 serving',
        nutrients: { calories: 640, protein: 42, fiber: 8, fat: 22, carbs: 61, sodium: 980 },
        source: 'composed',
        isDrink: false,
        drinkMl: null,
        ingredients: [
          { name: 'Greek yogurt', servings: 1, foodId: yogurt.body.food.id },
          { name: 'Quinoa', servings: 1, foodId: null },
        ],
      },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.food.name, 'Moroccan Chicken Bowls (edited)');
    assert.equal(edited.body.food.nutrients.calories, 640);
    assert.equal(edited.body.food.nutrients.protein, 42);

    // PATCH must persist ingredient edits too — name text, amounts, and links.
    const reloaded = await api<{
      food: {
        ingredients: Array<{ name: string; servings: number; childFoodId: string | null; shopEquivalentLabel: string | null }>;
        instructions: string | null;
      };
    }>(port, `/api/foods/${kitRecipe.body.food.id}`, { cookie: setup.cookie });
    assert.equal(reloaded.status, 200);
    assert.equal(reloaded.body.food.ingredients.length, 2);
    assert.equal(reloaded.body.food.ingredients[0]?.name, 'Greek yogurt');
    assert.equal(reloaded.body.food.ingredients[0]?.childFoodId, yogurt.body.food.id);
    assert.equal(reloaded.body.food.ingredients[1]?.name, 'Quinoa');
    assert.equal(reloaded.body.food.ingredients[1]?.childFoodId, null);

    // Ingredient notes + alternate measures persist through compose and PATCH.
    const measured = await api<{ food: { id: string } }>(port, '/api/foods/compose', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        name: 'Pasta night',
        makesServings: 4,
        ingredients: [
          { name: '2 cups flour', servings: 1, foodId: null, notes: 'sifted', altMeasurements: [{ quantity: '250', unit: 'g' }] },
        ],
      },
    });
    assert.equal(measured.status, 201);
    const measuredLoaded = await api<{
      food: { ingredients: Array<{ name: string; notes: string | null; altMeasurements: Array<{ quantity: string; unit: string }> }> };
    }>(port, `/api/foods/${measured.body.food.id}`, { cookie: setup.cookie });
    assert.equal(measuredLoaded.status, 200);
    assert.equal(measuredLoaded.body.food.ingredients[0]?.name, '2 cups flour');
    assert.equal(measuredLoaded.body.food.ingredients[0]?.notes, 'sifted');
    assert.deepEqual(measuredLoaded.body.food.ingredients[0]?.altMeasurements, [{ quantity: '250', unit: 'g' }]);

    // A card label with only sodium still beats an all-zero total from text-only lines.
    const sodiumOnly = await api<{ food: { nutrients: { sodium: number } } }>(port, '/api/foods/compose', {
      method: 'POST',
      cookie: setup.cookie,
      body: {
        name: 'Broth',
        makesServings: 1,
        nutrients: { calories: 0, protein: 0, fiber: 0, fat: 0, carbs: 0, sodium: 700 },
        ingredients: [{ name: 'Stock', servings: 1, foodId: null }],
      },
    });
    assert.equal(sodiumOnly.status, 201);
    assert.equal(sodiumOnly.body.food.nutrients.sodium, 700);
  });
});

test('weight stays off the family board when check-ins are enabled', async () => {
  await withTestServer(async ({ port }) => {
    const setup = await api<{ user: { id: string } }>(port, '/api/setup', {
      method: 'POST',
      body: { name: 'Alex', password: 'password1', householdName: 'Home' },
    });
    await api(port, '/api/weight/preference', {
      method: 'PUT',
      cookie: setup.cookie,
      body: { enabled: true, weekday: 1, unit: 'lb' },
    });
    await api(port, '/api/weight', {
      method: 'POST',
      cookie: setup.cookie,
      body: { weight: 180, unit: 'lb', localDate: '2026-09-29' },
    });
    const family = await api<Record<string, unknown>>(port, '/api/family', { cookie: setup.cookie });
    assert.equal(JSON.stringify(family.body).toLowerCase().includes('weight'), false);
    const personal = await api<{ weight: { enabled: boolean; entries: unknown[] } }>(port, '/api/weight', { cookie: setup.cookie });
    assert.equal(personal.body.weight.enabled, true);
    assert.equal(personal.body.weight.entries.length, 1);
  });
});
