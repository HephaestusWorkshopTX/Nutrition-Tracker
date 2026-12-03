import { assertPassword, hashPassword, hashToken, newToken, verifyPassword } from '../auth/passwords.js';
import { DEFAULT_TARGETS } from '../domain/nutrients.js';
import { assertTimeZone } from '../domain/time.js';
import { isRecord, optionalText, requiredText } from '../domain/guards.js';
import { createSession, deleteSession, deleteSessionsForUser } from '../db/sessions.js';
import { countFoods } from '../db/foods.js';
import { readLastBackupMeta } from '../db/backup.js';
import { readHouseholdMarker, syncHouseholdMarker } from '../db/householdState.js';
import {
  countAdmins,
  countUsers,
  deleteUser,
  findUserByEmail,
  findUserById,
  findUserByName,
  getHousehold,
  getTargets,
  insertUser,
  listUsers,
  saveHousehold,
  saveKioskHash,
  saveMultiLabelImportDefault,
  saveTargets,
  type MultiLabelImportDefault,
  updatePassword,
  updateUserEmail,
  markEmailVerified,
} from '../db/users.js';
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  deletePasswordResetTokensForUser,
  PASSWORD_RESET_TTL_MS,
} from '../db/passwordResets.js';
import {
  consumeEmailToken,
  createEmailToken,
  deleteEmailTokensForUserAndPurpose,
  EMAIL_TOKEN_TTL_MS,
} from '../db/emailVerification.js';
import type { AppDatabase } from '../db/database.js';
import { createSmtpTransport, sendEmail } from '../integrations/email.js';
import { readBuildInfo } from '../config.js';
import { HttpError } from '../http/errors.js';
import { clearSessionCookie, readCookie, sessionCookie, SESSION_COOKIE } from '../http/cookies.js';
import { requireAdmin, requireUser } from '../http/access.js';
import { readJson, sendJson } from '../http/respond.js';
import { route, type Route } from '../http/router.js';
import { applyDietPreset, dietPresetById, listDietPresetsPublic } from '../domain/dietPresets.js';
import { readTargets } from '../domain/nutrients.js';

export function authRoutes(): Route[] {
  return [
    route('GET', '/api/health', async (ctx) => {
      const userCount = countUsers(ctx.db);
      const setupRequired = userCount === 0;
      const marker = readHouseholdMarker(ctx.config.dataDir);
      sendJson(ctx.res, 200, {
        ok: true,
        setupRequired,
        stats: { userCount, foodCount: countFoods(ctx.db) },
        householdEstablishedOnDisk: marker !== null,
        dataUnexpectedlyEmpty: marker !== null && setupRequired,
        lastBackup: readLastBackupMeta(ctx.config.dataDir),
        build: readBuildInfo(),
      });
    }),
    route('GET', '/api/session', async (ctx) => {
      const household = getHousehold(ctx.db);
      sendJson(ctx.res, 200, {
        setupRequired: countUsers(ctx.db) === 0,
        mode: ctx.auth.kind,
        user: ctx.auth.kind === 'user' ? { id: ctx.auth.user.id, name: ctx.auth.user.name, role: ctx.auth.user.role } : null,
        household: publicHousehold(household),
      });
    }),
    route('POST', '/api/setup', setup),
    route('POST', '/api/auth/login', login),
    route('POST', '/api/auth/logout', logout),
    route('GET', '/api/users', async (ctx) => {
      requireUser(ctx.auth);
      const users = listUsers(ctx.db).map((user) => ({
        ...user,
        nutrientFields: (getTargets(ctx.db, user.id) ?? DEFAULT_TARGETS).extras.map(({ key, label, unit }) => ({ key, label, unit })),
      }));
      sendJson(ctx.res, 200, { users });
    }),
    route('POST', '/api/users', createMember),
    route('DELETE', '/api/users/:id', removeMember),
    route('GET', '/api/targets', async (ctx) => {
      const user = requireUser(ctx.auth);
      sendJson(ctx.res, 200, { targets: getTargets(ctx.db, user.id) ?? DEFAULT_TARGETS });
    }),
    route('PUT', '/api/targets', saveUserTargets),
    route('GET', '/api/diet-presets', async (ctx) => {
      requireUser(ctx.auth);
      sendJson(ctx.res, 200, { presets: listDietPresetsPublic() });
    }),
    route('POST', '/api/targets/apply-preset', applyTargetsPreset),
    route('PUT', '/api/household', saveHouseholdSettings),
    route('PUT', '/api/household/multi-label-import-default', saveMultiLabelImportDefaultRoute),
    route('POST', '/api/household/kiosk', createKioskLink),
    route('POST', '/api/auth/reset-request', resetRequest),
    route('POST', '/api/auth/reset-password', resetPassword),
    route('GET', '/api/auth/reset-validate/:token', resetValidate),
    route('PUT', '/api/auth/email', setEmail),
    route('POST', '/api/auth/email/verify', verifyEmail),
    route('DELETE', '/api/auth/email', removeEmail),
    route('POST', '/api/auth/reset-request-by-email', resetRequestByEmail),
    route('GET', '/api/auth/reset-validate-by-email/:token', resetValidateByEmail),
  ];
}

async function setup(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  if (countUsers(ctx.db) > 0) throw new HttpError(409, 'This server already has an account');
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected setup details');
  const name = requiredText(body.name, 'Name');
  const password = assertPassword(requiredText(body.password, 'Password'));
  const householdName = optionalText(body.householdName) ?? 'Household';
  assertTimeZone(ctx.config.timezone);
  const user = ctx.db.transaction(() => {
    const created = insertUser(ctx.db, name, hashPassword(password), 'admin');
    saveHousehold(ctx.db, householdName, ctx.config.timezone);
    saveTargets(ctx.db, created.id, DEFAULT_TARGETS);
    return created;
  })();
  syncHouseholdMarker(ctx.config.dataDir, ctx.db);
  sendSession(ctx, user.id);
}

async function login(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected a name and password');
  const user = findUserByName(ctx.db, requiredText(body.name, 'Name'));
  const password = typeof body.password === 'string' ? body.password : '';
  if (!user || !verifyPassword(password, user.passwordHash)) throw new HttpError(401, 'Name or password is wrong');
  sendSession(ctx, user.id);
}

async function logout(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const sessionId = readCookie(ctx.req, SESSION_COOKIE);
  if (sessionId) deleteSession(ctx.db, sessionId);
  ctx.res.setHeader('Set-Cookie', clearSessionCookie());
  sendJson(ctx.res, 200, { ok: true });
}

async function resetRequest(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  if (!ctx.config.passwordResetEnabled) {
    throw new HttpError(403, 'Password reset is not enabled on this server');
  }
  const secret = ctx.req.headers['x-reset-secret'];
  if (!secret || secret !== ctx.config.passwordResetSecret) {
    throw new HttpError(401, 'A server reset secret is required');
  }
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected a name');
  const name = requiredText(body.name, 'Name');
  const user = findUserByName(ctx.db, name);
  if (!user) throw new HttpError(404, 'Person not found');

  // Only one valid reset token per account at a time.
  deletePasswordResetTokensForUser(ctx.db, user.id);
  const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS).toISOString();
  const { token } = createPasswordResetToken(ctx.db, user.id, expiresAt);
  sendJson(ctx.res, 200, { token, expiresAt });
}

async function resetPassword(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  if (!ctx.config.passwordResetEnabled) {
    throw new HttpError(403, 'Password reset is not enabled on this server');
  }
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected a token and password');
  const token = requiredText(body.token, 'Token');
  const password = assertPassword(requiredText(body.password, 'Password'));

  // Try server-admin reset token first, then email-based reset token.
  let userId = consumePasswordResetToken(ctx.db, token);
  if (!userId && ctx.config.emailResetEnabled) {
    userId = consumeEmailToken(ctx.db, token, 'reset');
  }
  if (!userId) throw new HttpError(400, 'Token is invalid, already used, or has expired');
  updatePassword(ctx.db, userId, hashPassword(password));
  deleteSessionsForUser(ctx.db, userId);
  sendJson(ctx.res, 200, { ok: true });
}

async function resetValidate(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  if (!ctx.config.passwordResetEnabled) {
    throw new HttpError(403, 'Password reset is not enabled on this server');
  }
  const token = requiredText(ctx.params.token, 'Token');
  const row = lookupResetToken(ctx.db, token);
  const now = new Date().toISOString();
  const user =
    row && row.usedAt === null && row.expiresAt > now
      ? findUserById(ctx.db, row.userId)
      : null;
  const userName = user?.name ?? null;
  const valid = userName !== null;
  sendJson(ctx.res, 200, { valid, userName });
}


function lookupResetToken(
  db: AppDatabase,
  token: string,
): { userId: string; usedAt: string | null; expiresAt: string } | null {
  const tokenHash = hashToken(token);
  const row = db.prepare(
    'SELECT user_id, used_at, expires_at FROM password_reset_tokens WHERE token_hash = ?',
  ).get(tokenHash) as
    | { user_id: string; used_at: string | null; expires_at: string }
    | undefined;
  if (!row) return null;
  return { userId: row.user_id, usedAt: row.used_at, expiresAt: row.expires_at };
}

async function setEmail(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const user = requireUser(ctx.auth);
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected an email address');
  const email = optionalText(body.email);
  if (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'That doesn\'t look like a valid email address');
  }
  if (email) {
    const existing = findUserByEmail(ctx.db, email);
    if (existing && existing.id !== user.id) {
      throw new HttpError(409, 'That email is already registered to another account');
    }
  }
  updateUserEmail(ctx.db, user.id, email ?? null);
  if (email) {
    deleteEmailTokensForUserAndPurpose(ctx.db, user.id, 'verify');
    const expiresAt = new Date(Date.now() + EMAIL_TOKEN_TTL_MS).toISOString();
    const { token } = createEmailToken(ctx.db, user.id, 'verify', expiresAt);
    const origin = resetLinkOrigin(ctx);
    await sendEmail(
      ctx.config.smtp,
      email,
      'Verify your email address',
      `<p>Hello ${user.name},</p><p>Click below to verify your email for Nutrition Tracker:</p><p><a href="${origin}/reset-password?email-token=${token}&action=verify">Verify email</a></p><p>This link expires in 1 hour.</p>`,
      `Hello ${user.name},\nVerify your email for Nutrition Tracker: ${origin}/reset-password?email-token=${token}&action=verify\nThis link expires in 1 hour.`,
    );
  }
  sendJson(ctx.res, 200, { ok: true, email: email ?? null, emailVerified: false });
}

async function verifyEmail(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const user = requireUser(ctx.auth);
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected a token');
  const token = requiredText(body.token, 'Token');
  const userId = consumeEmailToken(ctx.db, token, 'verify');
  if (!userId) throw new HttpError(400, 'Token is invalid, already used, or has expired');
  if (userId !== user.id) throw new HttpError(403, 'Token does not belong to your account');
  markEmailVerified(ctx.db, user.id);
  sendJson(ctx.res, 200, { ok: true, emailVerified: true });
}

async function removeEmail(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const user = requireUser(ctx.auth);
  updateUserEmail(ctx.db, user.id, null);
  deleteEmailTokensForUserAndPurpose(ctx.db, user.id, 'verify');
  deleteEmailTokensForUserAndPurpose(ctx.db, user.id, 'reset');
  sendJson(ctx.res, 200, { ok: true, email: null, emailVerified: false });
}

async function resetRequestByEmail(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  if (!ctx.config.emailResetEnabled) {
    throw new HttpError(403, 'Email password reset is not enabled on this server');
  }
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected an email address');
  const email = requiredText(body.email, 'Email');
  const user = findUserByEmail(ctx.db, email);
  if (!user || !user.emailVerified) {
    sendJson(ctx.res, 200, { ok: true });
    return;
  }
  deleteEmailTokensForUserAndPurpose(ctx.db, user.id, 'reset');
  const expiresAt = new Date(Date.now() + EMAIL_TOKEN_TTL_MS).toISOString();
  const { token } = createEmailToken(ctx.db, user.id, 'reset', expiresAt);
  const origin = resetLinkOrigin(ctx);
  await sendEmail(
    ctx.config.smtp,
    email,
    'Reset your Nutrition Tracker password',
    `<p>Hello ${user.name},</p><p>Click below to reset your password:</p><p><a href="${origin}/reset-password?email-token=${token}&action=reset">Reset password</a></p><p>This link expires in 1 hour.</p>`,
    `Hello ${user.name},\nReset your Nutrition Tracker password: ${origin}/reset-password?email-token=${token}&action=reset\nThis link expires in 1 hour.`,
  );
  sendJson(ctx.res, 200, { ok: true });
}

async function resetValidateByEmail(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  if (!ctx.config.emailResetEnabled) {
    throw new HttpError(403, 'Email password reset is not enabled on this server');
  }
  const token = requiredText(ctx.params.token, 'Token');
  const row = lookupEmailToken(ctx.db, token, 'reset');
  const now = new Date().toISOString();
  const user =
    row && row.usedAt === null && row.expiresAt > now
      ? findUserById(ctx.db, row.userId)
      : null;
  const userName = user?.name ?? null;
  const valid = userName !== null;
  sendJson(ctx.res, 200, { valid, userName });
}

function lookupEmailToken(
  db: AppDatabase,
  token: string,
  purpose: 'verify' | 'reset',
): { userId: string; usedAt: string | null; expiresAt: string } | null {
  const tokenHash = hashToken(token);
  const row = db.prepare(
    'SELECT user_id, used_at, expires_at FROM email_verification_tokens WHERE token_hash = ? AND purpose = ?',
  ).get(tokenHash, purpose) as
    | { user_id: string; used_at: string | null; expires_at: string }
    | undefined;
  if (!row) return null;
  return { userId: row.user_id, usedAt: row.used_at, expiresAt: row.expires_at };
}

function resetLinkOrigin(ctx: Parameters<Route['handler']>[0]): string {
  return (
    ctx.config.publicOrigin ??
    `http://${ctx.req.headers.host ?? `localhost:${ctx.config.port}`}`
  ).replace(/\/+$/, '');
}

async function createMember(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  requireAdmin(ctx.auth);
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected a new person');
  const role = body.role === 'admin' ? 'admin' : 'member';
  const user = insertUser(ctx.db, requiredText(body.name, 'Name'), hashPassword(assertPassword(requiredText(body.password, 'Password'))), role);
  saveTargets(ctx.db, user.id, DEFAULT_TARGETS);
  syncHouseholdMarker(ctx.config.dataDir, ctx.db);
  sendJson(ctx.res, 201, { user: { id: user.id, name: user.name, role: user.role } });
}

async function removeMember(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const admin = requireAdmin(ctx.auth);
  if (ctx.params.id === admin.id) throw new HttpError(400, 'You cannot remove your own account');
  const users = listUsers(ctx.db);
  const target = users.find((user) => user.id === ctx.params.id);
  if (!target) throw new HttpError(404, 'Person not found');
  if (target.role === 'admin' && countAdmins(ctx.db) <= 1) throw new HttpError(400, 'Keep at least one admin');
  deleteUser(ctx.db, target.id);
  sendJson(ctx.res, 200, { ok: true });
}

async function applyTargetsPreset(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const user = requireUser(ctx.auth);
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected a preset id');
  const preset = dietPresetById(requiredText(body.presetId, 'Preset'));
  if (!preset) throw new HttpError(404, 'Unknown diet preset');
  const current = getTargets(ctx.db, user.id) ?? DEFAULT_TARGETS;
  saveTargets(ctx.db, user.id, applyDietPreset(current, preset));
  sendJson(ctx.res, 200, { targets: getTargets(ctx.db, user.id) });
}

async function saveUserTargets(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  const user = requireUser(ctx.auth);
  saveTargets(ctx.db, user.id, readTargets(await readJson(ctx.req)));
  sendJson(ctx.res, 200, { targets: getTargets(ctx.db, user.id) });
}

async function saveHouseholdSettings(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  requireAdmin(ctx.auth);
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected household settings');
  const timezone = requiredText(body.timezone, 'Timezone');
  assertTimeZone(timezone);
  saveHousehold(ctx.db, requiredText(body.name, 'Household name'), timezone);
  sendJson(ctx.res, 200, { household: publicHousehold(getHousehold(ctx.db)) });
}

async function createKioskLink(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  requireAdmin(ctx.auth);
  const token = newToken();
  saveKioskHash(ctx.db, hashToken(token));
  const origin =
    ctx.config.publicOrigin ?? `http://${ctx.req.headers.host ?? `localhost:${ctx.config.port}`}`;
  sendJson(ctx.res, 200, { url: `${origin.replace(/\/$/, '')}/family?kiosk=${token}` });
}

function sendSession(ctx: Parameters<Route['handler']>[0], userId: string): void {
  const session = createSession(ctx.db, userId, 'user');
  ctx.res.setHeader('Set-Cookie', sessionCookie(session.id));
  const user = findUserById(ctx.db, userId);
  sendJson(ctx.res, 200, { user: user ? { id: user.id, name: user.name, role: user.role } : null });
}

async function saveMultiLabelImportDefaultRoute(ctx: Parameters<Route['handler']>[0]): Promise<void> {
  requireUser(ctx.auth);
  const body = await readJson(ctx.req);
  if (!isRecord(body)) throw new HttpError(400, 'Expected a default');
  const value = readMultiLabelImportDefault(body.default);
  saveMultiLabelImportDefault(ctx.db, value);
  sendJson(ctx.res, 200, { household: publicHousehold(getHousehold(ctx.db)) });
}

function readMultiLabelImportDefault(value: unknown): MultiLabelImportDefault | null {
  if (value === null || value === undefined || value === '') return null;
  if (value === 'pick_one' || value === 'import_all') return value;
  throw new HttpError(400, 'Default must be pick_one, import_all, or cleared');
}

function publicHousehold(household: ReturnType<typeof getHousehold>): {
  name: string;
  timezone: string;
  multiLabelImportDefault: MultiLabelImportDefault | null;
} | null {
  if (!household) return null;
  return {
    name: household.name,
    timezone: household.timezone,
    multiLabelImportDefault: household.multiLabelImportDefault,
  };
}
