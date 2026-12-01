import { randomUUID } from 'node:crypto';
import { hashToken } from '../auth/passwords.js';
import type { AppDatabase } from './database.js';

export type EmailTokenRow = {
  id: string;
  userId: string;
  tokenHash: string;
  purpose: 'verify' | 'reset';
  expiresAt: string;
  usedAt: string | null;
};

/** Default lifetime of an email verification/reset token: 1 hour. */
export const EMAIL_TOKEN_TTL_MS = 1000 * 60 * 60;

export function createEmailToken(
  db: AppDatabase,
  userId: string,
  purpose: EmailTokenRow['purpose'],
  expiresAt: string,
): { token: string; expiresAt: string } {
  const token = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
  const tokenHash = hashToken(token);
  const id = randomUUID();
  db.prepare(
    `INSERT INTO email_verification_tokens (id, user_id, token_hash, purpose, expires_at, used_at)
     VALUES (@id, @userId, @tokenHash, @purpose, @expiresAt, NULL)`,
  ).run({ id, userId, tokenHash, purpose, expiresAt });
  return { token, expiresAt };
}

/**
 * Invalidate every unredeemed token of a given purpose for a user
 * (call before issuing a new one so at most one token per purpose is valid).
 */
export function deleteEmailTokensForUserAndPurpose(
  db: AppDatabase,
  userId: string,
  purpose: EmailTokenRow['purpose'],
): void {
  db.prepare(
    'DELETE FROM email_verification_tokens WHERE user_id = ? AND purpose = ?',
  ).run(userId, purpose);
}

/**
 * Validate a one-time email token and consume it. Returns the owning user id,
 * or null when the token is unknown, already used, expired, or wrong purpose.
 */
export function consumeEmailToken(
  db: AppDatabase,
  token: string,
  purpose: EmailTokenRow['purpose'],
): string | null {
  const tokenHash = hashToken(token);
  const now = new Date().toISOString();
  const row = db.prepare(
    'SELECT id, user_id, purpose, expires_at, used_at FROM email_verification_tokens WHERE token_hash = ? AND purpose = ?',
  ).get(tokenHash, purpose) as EmailTokenRow | undefined;
  if (!row) return null;
  if (row.usedAt !== null) return null;
  if (row.expiresAt <= now) return null;
  db.prepare('DELETE FROM email_verification_tokens WHERE id = ?').run(row.id);
  return row.userId;
}


