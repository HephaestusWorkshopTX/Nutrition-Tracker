import type { AppDatabase } from './database.js';

/** Admin-editable server settings stored in SQLite; env vars remain the fallback/bootstrap. */
export function listServerSettings(db: AppDatabase): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM server_settings').all() as Array<{ key: string; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

/** Upsert entries; an empty-string value deletes the override so the env/default applies again. */
export function setServerSettings(db: AppDatabase, entries: Record<string, string>): void {
  const upsert = db.prepare(
    'INSERT INTO server_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );
  const remove = db.prepare('DELETE FROM server_settings WHERE key = ?');
  const apply = db.transaction((items: Array<[string, string]>) => {
    for (const [key, value] of items) {
      if (value === '') remove.run(key);
      else upsert.run(key, value);
    }
  });
  apply(Object.entries(entries));
}
