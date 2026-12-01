#!/usr/bin/env node
/**
 * Nuclear password reset for Nutrition Tracker.
 *
 * Intended for whoever has filesystem access to the server (can edit config
 * and restart). It rewrites the password hash directly in SQLite, so it works
 * even when the API won't start or you cannot sign in to trigger a reset.
 *
 * No email or contact info is involved — the person at the server sets the new
 * password and tells the account holder out of band (in person, phone, etc.).
 *
 * Usage:
 *   DATA_DIR=/path/to/data NUTRITION_RESET_PASSWORD=newpw \
 *     node server/scripts/reset-password.mjs --user Morgan
 *
 *   # or type the password when prompted:
 *   node server/scripts/reset-password.mjs --user Morgan
 *
 * Prints nothing on success except a confirmation line. Exit code 0 = reset.
 */

import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import BetterSqlite from 'better-sqlite3';
import readline from 'node:readline';

const DATA_DIR = process.env.DATA_DIR ?? new URL('.', import.meta.url).pathname + '../../data';
const DB_PATH = process.env.NUTRITION_DB_PATH ?? `${DATA_DIR}/nutrition.sqlite`;
const ENV_PASSWORD = process.env.NUTRITION_RESET_PASSWORD;

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function readPasswordFromStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question('New password for account (hidden input is not supported in this shell; type it and press Enter): ', (answer) => {
      rl.close();
      resolve(answer ?? '');
    });
    rl.on('error', reject);
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let userName: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--user' && args[i + 1] !== undefined) userName = args[i + 1];
  }
  if (!userName) {
    console.error('Usage: node server/scripts/reset-password.mjs --user <name>');
    process.exit(2);
  }

  const password = ENV_PASSWORD ?? (await readPasswordFromStdin());
  if (!password || password.length < 8) {
    console.error('Password must be at least 8 characters (set NUTRITION_RESET_PASSWORD or type it).');
    process.exit(2);
  }

  let db: BetterSqlite.Database;
  try {
    db = new BetterSqlite(DB_PATH);
  } catch (error) {
    console.error(`Could not open database at ${DB_PATH}:`, error instanceof Error ? error.message : error);
    process.exit(1);
  }

  try {
    const row = db.prepare('SELECT id, name, password_hash FROM users WHERE name = ?').get(userName) as
      | { id: string; name: string; password_hash: string }
      | undefined;
    if (!row) {
      console.error(`No account named "${userName}" found.`);
      process.exit(1);
    }

    const newHash = hashPassword(password);
    const info = db.prepare('UPDATE users SET password_hash = @hash WHERE id = @id').run({ hash: newHash, id: row.id });
    if (info.changes !== 1) {
      console.error('Failed to update password hash.');
      process.exit(1);
    }

    // Invalidate every session so any cookie issued under the old password dies.
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);

    console.log(`Password reset for "${row.name}" (id ${row.id}). All sessions for that account were signed out.`);
    console.log('Tell the account holder the new password out of band — this server has no email or SMS.');
  } finally {
    db.close();
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
