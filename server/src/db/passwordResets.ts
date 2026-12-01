import { randomUUID } from 'node:crypto';
import { hashToken } from '../auth/passwords.js';
import type { AppDatabase } from './database.js';

export type PasswordResetTokenRow = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
};

/** Default lifetime of a password-reset token: 1 hour. */
export const PASSWORD_RESET_TTL_MS = 1000 * 60 * 60;

export function createPasswordResetToken(
  db: AppDatabase,
  userId: string,
  expiresAt: string,
): { token: string; expiresAt: string } {
  const token = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
  const tokenHash = hashToken(token);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at)
     VALUES (@id, @userId, @tokenHash, @expiresAt, NULL)`,
  ).run({ id, userId, tokenHash, expiresAt });
  return { token, expiresAt };
}

/**
 * Invalidate every unredeemed token for a user (call before issuing a new one
 * so at most one reset token is ever valid for an account).
 */
export function deletePasswordResetTokensForUser(db: AppDatabase, userId: string): void {
  db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userId);
}

/**
 * Validate a one-time token and consume it. Returns the owning user id, or
 * null when the token is unknown, already used, or expired.
 */
export function consumePasswordResetToken(db: AppDatabase, token: string): string | null {
  const tokenHash = hashToken(token);
  const now = new Date().toISOString();
  const row = db.prepare(
    'SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?',
  ).get(tokenHash) as
    | { id: string; user_id: string; expires_at: string; used_at: string | null }
    | undefined;
  if (!row) return null;
  if (row.used_at !== null) return null;
  if (row.expires_at <= now) return null;
  db.prepare('DELETE FROM password_reset_tokens WHERE id = ?').run(row.id);
  return row.user_id;
}
