import {
  configToSettingValues,
  isServerSettingKey,
  resolveRuntimeConfig,
  RESTART_SERVER_SETTING_KEYS,
  SECRET_SERVER_SETTING_KEYS,
  type AppConfig,
} from '../config.js';
import { listServerSettings, setServerSettings } from '../db/serverSettings.js';
import { requireAdmin } from '../http/access.js';
import { HttpError } from '../http/errors.js';
import { readJson, sendJson } from '../http/respond.js';
import { route, type Ctx } from '../http/router.js';

const BOOLEAN_KEYS = new Set(['EASYOCR_ENABLED', 'OPEN_FOOD_FACTS_ENABLED', 'PASSWORD_RESET_ENABLED', 'EMAIL_RESET_ENABLED']);
const PORT_KEYS = new Set(['NUTRITION_PORT', 'SMTP_PORT']);
const NONNEGATIVE_NUMBER_KEYS = new Set(['DATA_WAL_CHECKPOINT_MINUTES', 'DATA_AUTO_BACKUP_HOURS']);
const KEEP_COUNT_KEYS = new Set(['DATA_BACKUP_KEEP_COUNT']);

export type ServerSettingsView = {
  settings: Record<string, string>;
  secretsSet: string[];
  restartKeys: string[];
};

function secretValue(config: AppConfig, key: string): string | null {
  switch (key) {
    case 'USDA_API_KEY':
      return config.usdaApiKey;
    case 'VAPID_PRIVATE_KEY':
      return config.vapid?.privateKey ?? null;
    case 'PASSWORD_RESET_SECRET':
      return config.passwordResetSecret;
    case 'SMTP_PASS':
      return config.smtp.pass;
    default:
      return null;
  }
}

function settingsView(ctx: Ctx): ServerSettingsView {
  // Resolve against envConfig — ctx.config is already override-merged and would double-apply.
  const config = resolveRuntimeConfig(ctx.envConfig, listServerSettings(ctx.db));
  const secretsSet = [...SECRET_SERVER_SETTING_KEYS].filter((key) => secretValue(config, key) !== null);
  return {
    settings: configToSettingValues(config),
    secretsSet,
    restartKeys: [...RESTART_SERVER_SETTING_KEYS],
  };
}

function normalizeSettingValue(key: string, raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') {
    throw new HttpError(400, `Invalid value for ${key}`);
  }
  const value = String(raw).trim();
  if (BOOLEAN_KEYS.has(key)) return value === '1' || value === 'true' ? '1' : '0';
  if (PORT_KEYS.has(key)) {
    const port = Number(value);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new HttpError(400, `${key} must be a port between 1 and 65535`);
    return String(port);
  }
  if (KEEP_COUNT_KEYS.has(key)) {
    const count = Number(value);
    if (!Number.isInteger(count) || count < 1) throw new HttpError(400, `${key} must be a whole number of at least 1`);
    return String(count);
  }
  if (NONNEGATIVE_NUMBER_KEYS.has(key)) {
    const hours = Number(value);
    if (!Number.isFinite(hours) || hours < 0) throw new HttpError(400, `${key} must be a number of 0 or more`);
    return String(hours);
  }
  return value;
}

export function settingsRoutes() {
  return [
    route('GET', '/api/settings/server', async (ctx) => {
      requireAdmin(ctx.auth);
      sendJson(ctx.res, 200, settingsView(ctx));
    }),
    route('PUT', '/api/settings/server', async (ctx) => {
      requireAdmin(ctx.auth);
      const body = await readJson(ctx.req) as { settings?: Record<string, unknown> } | null;
      const incoming = body?.settings;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        throw new HttpError(400, 'Expected { settings: { KEY: value } }');
      }
      const cleaned: Record<string, string> = {};
      for (const [key, raw] of Object.entries(incoming)) {
        if (!isServerSettingKey(key)) throw new HttpError(400, `Unknown setting: ${key}`);
        const value = normalizeSettingValue(key, raw);
        // Secrets are write-only: a blank field keeps the stored/env value rather than clearing it.
        if (SECRET_SERVER_SETTING_KEYS.has(key) && value === '') continue;
        cleaned[key] = value;
      }
      setServerSettings(ctx.db, cleaned);
      sendJson(ctx.res, 200, settingsView(ctx));
    }),
  ];
}
