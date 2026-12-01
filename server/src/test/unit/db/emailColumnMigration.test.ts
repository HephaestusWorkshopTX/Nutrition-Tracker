import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import test from 'node:test';
import { openDatabase } from '../../../db/database.js';

/**
 * DBs created before email-based password reset have a users table without
 * email/email_verified. SQLite rejects ALTER TABLE ... ADD COLUMN ... UNIQUE,
 * so the migration must add the column plainly and enforce uniqueness via a
 * separate index — this seeds the old shape and verifies both columns land.
 */
test('users email migration adds columns and enforces uniqueness', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'nt-email-migration-'));
  const file = path.join(dir, 'nutrition.sqlite');
  const seed = new Database(file);
  seed.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
      created_at TEXT NOT NULL
    );
    INSERT INTO users (id, name, password_hash, role, created_at)
      VALUES ('u1', 'Legacy', 'x', 'admin', '2026-01-01T00:00:00.000Z');
  `);
  seed.close();

  const db = openDatabase(file);
  try {
    const columns = (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name);
    assert.ok(columns.includes('email'));
    assert.ok(columns.includes('email_verified'));

    db.prepare(
      `INSERT INTO users (id, name, password_hash, role, email, email_verified, created_at)
       VALUES ('u2', 'Second', 'x', 'member', 'a@example.com', 1, '2026-01-02T00:00:00.000Z')`,
    ).run();
    // Multiple NULL emails are allowed; duplicate non-null emails are not.
    db.prepare(
      `INSERT INTO users (id, name, password_hash, role, created_at)
       VALUES ('u3', 'Third', 'x', 'member', '2026-01-03T00:00:00.000Z')`,
    ).run();
    assert.throws(() =>
      db.prepare(
        `INSERT INTO users (id, name, password_hash, role, email, created_at)
         VALUES ('u4', 'Fourth', 'x', 'member', 'a@example.com', '2026-01-04T00:00:00.000Z')`,
      ).run(),
    );
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
