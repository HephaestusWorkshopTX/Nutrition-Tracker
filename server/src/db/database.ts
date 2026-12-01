import BetterSqlite from 'better-sqlite3';

export type AppDatabase = BetterSqlite.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
  email TEXT UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('user', 'kiosk')),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS household (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  timezone TEXT NOT NULL,
  kiosk_token_hash TEXT
);

CREATE TABLE IF NOT EXISTS targets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  calories REAL NOT NULL,
  protein REAL NOT NULL,
  fiber REAL NOT NULL,
  fat REAL NOT NULL,
  carbs REAL NOT NULL,
  sodium REAL,
  hydration_ml REAL NOT NULL,
  units TEXT NOT NULL DEFAULT 'imperial' CHECK (units IN ('metric', 'imperial')),
  extras_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS foods (
  id TEXT PRIMARY KEY,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  brand TEXT,
  kind TEXT NOT NULL,
  serving_label TEXT NOT NULL,
  calories REAL NOT NULL,
  protein REAL NOT NULL,
  fiber REAL NOT NULL,
  fat REAL NOT NULL,
  carbs REAL NOT NULL,
  sodium REAL NOT NULL,
  extras_json TEXT NOT NULL,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  is_drink INTEGER NOT NULL DEFAULT 0,
  drink_ml REAL,
  makes_servings REAL NOT NULL DEFAULT 1,
  servings_per_container REAL,
  nutrient_units_json TEXT NOT NULL DEFAULT '{}',
  protein_tags_json TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL,
  source_ref TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS food_ingredients (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  servings REAL NOT NULL,
  source_ref TEXT,
  child_food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
  component_role TEXT
);

CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  extracted_text TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meal_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('meal', 'side', 'snack', 'dessert', 'drink')),
  eaten_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  servings REAL NOT NULL,
  calories REAL NOT NULL,
  protein REAL NOT NULL,
  fiber REAL NOT NULL,
  fat REAL NOT NULL,
  carbs REAL NOT NULL,
  sodium REAL NOT NULL,
  extras_json TEXT NOT NULL,
  drink_ml REAL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hydration_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  logged_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  amount_ml REAL NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('water', 'drink')),
  meal_log_id TEXT REFERENCES meal_logs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS meal_logs_user_date ON meal_logs(user_id, local_date);
CREATE INDEX IF NOT EXISTS hydration_user_date ON hydration_logs(user_id, local_date);

-- Weight is personal. Family and kiosk queries must not read these tables.
CREATE TABLE IF NOT EXISTS weight_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0,
  weekday INTEGER NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'lb' CHECK (unit IN ('lb', 'kg'))
);

CREATE TABLE IF NOT EXISTS weight_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  weight REAL NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('lb', 'kg')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weight_dismissals (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_key TEXT NOT NULL,
  PRIMARY KEY (user_id, week_key)
);

CREATE INDEX IF NOT EXISTS weight_entries_user_date ON weight_entries(user_id, local_date);

CREATE TABLE IF NOT EXISTS meal_plan_entries (
  id TEXT PRIMARY KEY,
  week_start TEXT NOT NULL,
  local_date TEXT NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('meal', 'side', 'snack', 'dessert', 'drink')),
  food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  servings REAL NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS meal_plan_week ON meal_plan_entries(week_start);

CREATE TABLE IF NOT EXISTS grocery_lists (
  week_start TEXT PRIMARY KEY,
  items TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS password_reset_tokens_expires ON password_reset_tokens(expires_at);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'reset')),
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE INDEX IF NOT EXISTS email_verification_tokens_user ON email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS email_verification_tokens_expires ON email_verification_tokens(expires_at);

CREATE TABLE IF NOT EXISTS server_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export function openDatabase(file: string): AppDatabase {
  const db = new BetterSqlite(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

function migrate(db: AppDatabase): void {
  const columns = db.prepare('PRAGMA table_info(targets)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'units')) {
    db.exec(`ALTER TABLE targets ADD COLUMN units TEXT NOT NULL DEFAULT 'imperial' CHECK (units IN ('metric', 'imperial'))`);
  }
  const columnsAfter = db.prepare('PRAGMA table_info(targets)').all() as Array<{ name: string }>;
  if (!columnsAfter.some((column) => column.name === 'date_format')) {
    db.exec(`ALTER TABLE targets ADD COLUMN date_format TEXT NOT NULL DEFAULT 'mdy_long'`);
  }
  let columnsLimits = db.prepare('PRAGMA table_info(targets)').all() as Array<{ name: string }>;
  if (!columnsLimits.some((column) => column.name === 'sodium_is_limit')) {
    db.exec(`ALTER TABLE targets ADD COLUMN sodium_is_limit INTEGER NOT NULL DEFAULT 0`);
    columnsLimits = db.prepare('PRAGMA table_info(targets)').all() as Array<{ name: string }>;
  }
  if (!columnsLimits.some((column) => column.name === 'carbs_is_limit')) {
    db.exec(`ALTER TABLE targets ADD COLUMN carbs_is_limit INTEGER NOT NULL DEFAULT 0`);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS alert_dismissals (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      local_date TEXT NOT NULL,
      alert_key TEXT NOT NULL,
      PRIMARY KEY (user_id, local_date, alert_key)
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      enabled INTEGER NOT NULL DEFAULT 0
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS alert_push_sent (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      local_date TEXT NOT NULL,
      alert_key TEXT NOT NULL,
      PRIMARY KEY (user_id, local_date, alert_key)
    );
  `);
  const mealColumns = db.prepare('PRAGMA table_info(meal_logs)').all() as Array<{ name: string }>;
  if (!mealColumns.some((column) => column.name === 'client_mutation_id')) {
    db.exec(`ALTER TABLE meal_logs ADD COLUMN client_mutation_id TEXT`);
    db.exec(
      `CREATE UNIQUE INDEX IF NOT EXISTS meal_logs_client_mutation ON meal_logs(user_id, client_mutation_id) WHERE client_mutation_id IS NOT NULL`,
    );
  }
  const hydrationColumns = db.prepare('PRAGMA table_info(hydration_logs)').all() as Array<{ name: string }>;
  if (!hydrationColumns.some((column) => column.name === 'client_mutation_id')) {
    db.exec(`ALTER TABLE hydration_logs ADD COLUMN client_mutation_id TEXT`);
    db.exec(
      `CREATE UNIQUE INDEX IF NOT EXISTS hydration_logs_client_mutation ON hydration_logs(user_id, client_mutation_id) WHERE client_mutation_id IS NOT NULL`,
    );
  }
  let foodColumns = db.prepare('PRAGMA table_info(foods)').all() as Array<{ name: string }>;
  if (!foodColumns.some((column) => column.name === 'servings_per_container')) {
    db.exec(`ALTER TABLE foods ADD COLUMN servings_per_container REAL`);
    foodColumns = db.prepare('PRAGMA table_info(foods)').all() as Array<{ name: string }>;
  }
  if (!foodColumns.some((column) => column.name === 'nutrient_units_json')) {
    db.exec(`ALTER TABLE foods ADD COLUMN nutrient_units_json TEXT NOT NULL DEFAULT '{}'`);
    foodColumns = db.prepare('PRAGMA table_info(foods)').all() as Array<{ name: string }>;
  }
  if (!foodColumns.some((column) => column.name === 'instructions')) {
    db.exec(`ALTER TABLE foods ADD COLUMN instructions TEXT`);
  }
  const ingredientColumns = db.prepare('PRAGMA table_info(food_ingredients)').all() as Array<{ name: string }>;
  if (!ingredientColumns.some((column) => column.name === 'shop_equivalent_food_id')) {
    db.exec(`ALTER TABLE food_ingredients ADD COLUMN shop_equivalent_food_id TEXT REFERENCES foods(id) ON DELETE SET NULL`);
  }
  if (!ingredientColumns.some((column) => column.name === 'shop_equivalent_label')) {
    db.exec(`ALTER TABLE food_ingredients ADD COLUMN shop_equivalent_label TEXT`);
  }
  if (!ingredientColumns.some((column) => column.name === 'component_role')) {
    db.exec(`ALTER TABLE food_ingredients ADD COLUMN component_role TEXT`);
  }
  if (!ingredientColumns.some((column) => column.name === 'notes')) {
    db.exec(`ALTER TABLE food_ingredients ADD COLUMN notes TEXT`);
  }
  if (!ingredientColumns.some((column) => column.name === 'alt_measurements_json')) {
    db.exec(`ALTER TABLE food_ingredients ADD COLUMN alt_measurements_json TEXT NOT NULL DEFAULT '[]'`);
  }
  foodColumns = db.prepare('PRAGMA table_info(foods)').all() as Array<{ name: string }>;
  if (!foodColumns.some((column) => column.name === 'protein_tags_json')) {
    db.exec(`ALTER TABLE foods ADD COLUMN protein_tags_json TEXT NOT NULL DEFAULT '[]'`);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS meal_kit_ecosystems (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      created_at TEXT NOT NULL
    );
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS meal_kit_ingredient_maps (
      id TEXT PRIMARY KEY,
      ecosystem_id TEXT NOT NULL REFERENCES meal_kit_ecosystems(id) ON DELETE CASCADE,
      kit_line_name TEXT NOT NULL,
      name_key TEXT NOT NULL,
      shop_equivalent_food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
      shop_equivalent_label TEXT,
      nutrition_food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (ecosystem_id, name_key)
    );
  `);
  foodColumns = db.prepare('PRAGMA table_info(foods)').all() as Array<{ name: string }>;
  if (!foodColumns.some((column) => column.name === 'meal_kit_ecosystem_id')) {
    db.exec(`ALTER TABLE foods ADD COLUMN meal_kit_ecosystem_id TEXT REFERENCES meal_kit_ecosystems(id) ON DELETE SET NULL`);
  }
  const householdColumns = db.prepare('PRAGMA table_info(household)').all() as Array<{ name: string }>;
  if (!householdColumns.some((column) => column.name === 'multi_label_import_default')) {
    db.exec(`ALTER TABLE household ADD COLUMN multi_label_import_default TEXT CHECK (multi_label_import_default IN ('pick_one', 'import_all'))`);
  }
  const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userColumns.some((column) => column.name === 'email')) {
    // SQLite rejects ADD COLUMN ... UNIQUE — add the column plain, then a unique index.
    db.exec(`ALTER TABLE users ADD COLUMN email TEXT`);
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email)`);
  }
  if (!userColumns.some((column) => column.name === 'email_verified')) {
    db.exec(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0`);
  }
  rebuildSlotCheckTable(db, 'meal_plan_entries');
  rebuildSlotCheckTable(db, 'meal_logs');
}

/**
 * SQLite can't ALTER a CHECK constraint, so tables created before the 'side'
 * slot existed are rebuilt in place. Foreign keys are suspended while
 * meal_logs is dropped — hydration_logs references it — and the rename
 * restores the table name those FKs point at.
 */
function rebuildSlotCheckTable(db: AppDatabase, table: 'meal_logs' | 'meal_plan_entries'): void {
  const row = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`).get(table) as { sql: string } | undefined;
  if (!row || row.sql.includes("'side'")) return;
  const temp = `${table}__side_slot`;
  db.pragma('foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    db.exec(`DROP TABLE IF EXISTS ${temp}`);
    if (table === 'meal_logs') {
      db.exec(`
        CREATE TABLE ${temp} (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          food_id TEXT REFERENCES foods(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          slot TEXT NOT NULL CHECK (slot IN ('meal', 'side', 'snack', 'dessert', 'drink')),
          eaten_at TEXT NOT NULL,
          local_date TEXT NOT NULL,
          servings REAL NOT NULL,
          calories REAL NOT NULL,
          protein REAL NOT NULL,
          fiber REAL NOT NULL,
          fat REAL NOT NULL,
          carbs REAL NOT NULL,
          sodium REAL NOT NULL,
          extras_json TEXT NOT NULL,
          drink_ml REAL,
          created_at TEXT NOT NULL,
          client_mutation_id TEXT
        );
        INSERT INTO ${temp} (id, user_id, food_id, name, slot, eaten_at, local_date, servings, calories, protein, fiber, fat, carbs, sodium, extras_json, drink_ml, created_at, client_mutation_id)
        SELECT id, user_id, food_id, name, slot, eaten_at, local_date, servings, calories, protein, fiber, fat, carbs, sodium, extras_json, drink_ml, created_at, client_mutation_id FROM meal_logs;
        DROP TABLE meal_logs;
        ALTER TABLE ${temp} RENAME TO meal_logs;
        CREATE INDEX IF NOT EXISTS meal_logs_user_date ON meal_logs(user_id, local_date);
        CREATE UNIQUE INDEX IF NOT EXISTS meal_logs_client_mutation ON meal_logs(user_id, client_mutation_id) WHERE client_mutation_id IS NOT NULL;
      `);
    } else {
      db.exec(`
        CREATE TABLE ${temp} (
          id TEXT PRIMARY KEY,
          week_start TEXT NOT NULL,
          local_date TEXT NOT NULL,
          slot TEXT NOT NULL CHECK (slot IN ('meal', 'side', 'snack', 'dessert', 'drink')),
          food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
          servings REAL NOT NULL,
          sort_order INTEGER NOT NULL DEFAULT 0
        );
        INSERT INTO ${temp} (id, week_start, local_date, slot, food_id, servings, sort_order)
        SELECT id, week_start, local_date, slot, food_id, servings, sort_order FROM meal_plan_entries;
        DROP TABLE meal_plan_entries;
        ALTER TABLE ${temp} RENAME TO meal_plan_entries;
        CREATE INDEX IF NOT EXISTS meal_plan_week ON meal_plan_entries(week_start);
      `);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.pragma('foreign_keys = ON');
  }
}
