export type Nutrients = {
  calories: number;
  protein: number;
  fiber: number;
  fat: number;
  carbs: number;
  sodium: number;
  extras: Array<{ key: string; label: string; amount: number; unit: string }>;
};

export type Units = 'metric' | 'imperial';

export type DateFormat = 'iso' | 'mdy' | 'mdy_long' | 'mdy_no_year' | 'dmy' | 'dmy_long' | 'dmy_no_year';

export type Targets = {
  calories: number;
  protein: number;
  fiber: number;
  fat: number;
  carbs: number;
  sodium: number | null;
  sodiumIsLimit: boolean;
  carbsIsLimit: boolean;
  hydrationMl: number;
  units: Units;
  dateFormat: DateFormat;
  extras: Nutrients['extras'];
};

export type DietPresetPublic = {
  id: string;
  name: string;
  summary: string;
  sourceLabel: string;
  sourceUrl: string;
};

export type User = {
  id: string;
  name: string;
  role: 'admin' | 'member';
  email: string | null;
  emailVerified: boolean;
};

export type MealSlot = 'meal' | 'side' | 'snack' | 'dessert' | 'drink';

export type MealLog = {
  id: string;
  name: string;
  slot: MealSlot;
  timeLabel: string;
  servings: number;
  nutrients: Nutrients;
  drinkMl: number | null;
};

export type HydrationEntry = {
  id: string;
  amountMl: number;
  source: 'water' | 'drink';
  timeLabel: string;
  mealLogId: string | null;
  label: string;
};

export const PROTEIN_TAGS = [
  'chicken',
  'turkey',
  'beef',
  'lamb',
  'pork',
  'fish',
  'shellfish',
  'tofu',
  'eggs',
  'dairy',
  'legumes',
] as const;

export type ProteinTag = (typeof PROTEIN_TAGS)[number];

export type IngredientMeasure = {
  quantity: string;
  unit: string;
};

export type IngredientLine = {
  name: string;
  servings: number;
  sourceRef: string | null;
  childFoodId: string | null;
  componentRole: 'main' | 'side' | null;
  shopEquivalentFoodId: string | null;
  shopEquivalentLabel: string | null;
  notes: string | null;
  altMeasurements: IngredientMeasure[];
};

export type CoreNutrientUnits = {
  calories: 'kcal';
  protein: 'g' | 'mg';
  fiber: 'g' | 'mg';
  fat: 'g' | 'mg';
  carbs: 'g' | 'mg';
  sodium: 'mg' | 'g';
};

export type Food = {
  id: string;
  name: string;
  brand: string | null;
  kind: string;
  servingLabel: string;
  servingsPerContainer: number | null;
  nutrients: Nutrients;
  nutrientUnits: CoreNutrientUnits;
  isFavorite: boolean;
  isDrink: boolean;
  drinkMl: number | null;
  makesServings: number;
  source: string;
  sourceRef: string | null;
  instructions: string | null;
  mealKitEcosystemId: string | null;
  proteinTags: string[];
  ingredients: IngredientLine[];
};

export type SearchHit = {
  name: string;
  brand: string | null;
  servingLabel: string;
  nutrients: Nutrients;
  source: 'library' | 'usda' | 'openfoodfacts';
  sourceRef: string | null;
  foodId: string | null;
};

export type DayTotals = Nutrients & {
  hydrationMl: number;
  shares: { protein: number; fat: number; carbs: number };
};

export type WeightStatus =
  | { enabled: false }
  | {
      enabled: true;
      weekday: number;
      unit: 'lb' | 'kg';
      reminderDue: boolean;
      entries: Array<{ id: string; localDate: string; weight: number; unit: 'lb' | 'kg' }>;
    };

export type GoalAlert = {
  id: string;
  tone: 'warn' | 'danger' | 'success';
  message: string;
  dismissible: boolean;
};

export type MultiLabelImportDefault = 'pick_one' | 'import_all';

export type Session = {
  setupRequired: boolean;
  mode: 'user' | 'kiosk' | 'none';
  user: User | null;
  household: {
    name: string;
    timezone: string;
    multiLabelImportDefault: MultiLabelImportDefault | null;
  } | null;
};

export const EMPTY_NUTRIENTS: Nutrients = {
  calories: 0, protein: 0, fiber: 0, fat: 0, carbs: 0, sodium: 0, extras: [],
};

export type ServerSettingsView = {
  settings: Record<string, string>;
  secretsSet: string[];
  restartKeys: string[];
};
