import { mkdirSync } from 'node:fs';
import path from 'node:path';

export type VapidConfig = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

export type SmtpConfig = {
  host: string | null;
  port: number;
  user: string | null;
  pass: string | null;
  from: string | null;
};

export type AppConfig = {
  port: number;
  dataDir: string;
  databasePath: string;
  uploadDir: string;
  tessdataDir: string;
  easyocrModelDir: string;
  easyocrEnabled: boolean;
  publicDir: string;
  usdaApiKey: string | null;
  /** Open Food Facts packaged search (`OPEN_FOOD_FACTS_ENABLED=0` disables; tests run offline). */
  openFoodFactsEnabled: boolean;
  timezone: string;
  /** Tailscale server URL (`TAILSCALE_SERVER_URL` or legacy `PUBLIC_URL`). */
  publicUrl: string | null;
  /** Host port on the tailnet for HTTP access (`NUTRITION_PORT`, default 3010). */
  publishedPort: number;
  /** Full origin for kiosk links (Tailscale URL + port when needed). */
  publicOrigin: string | null;
  glassMl: number;
  vapid: VapidConfig | null;
  /** When '1', the unauthenticated /api/auth/reset-* password-recovery endpoints are available. */
  passwordResetEnabled: boolean;
  /** Required X-Reset-Secret header for /api/auth/reset-request. Must be set when reset is enabled. */
  passwordResetSecret: string | null;
  /** SMTP config for email-based password recovery (all optional). */
  smtp: SmtpConfig;
  /** When '1', email-based password reset is available (requires SMTP configured). */
  emailResetEnabled: boolean;
  /** Scheduled maintenance intervals (admin-editable via server settings). */
  walCheckpointMinutes: number;
  autoBackupHours: number;
  backupKeepCount: number;
  backupDir: string | null;
};

export function loadConfig(): AppConfig {
  const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
  const uploadDir = path.join(dataDir, 'uploads');
  const tessdataDir = path.join(dataDir, 'tessdata');
  const easyocrModelDir = path.join(dataDir, 'easyocr-models');
  mkdirSync(uploadDir, { recursive: true });
  mkdirSync(tessdataDir, { recursive: true });
  mkdirSync(easyocrModelDir, { recursive: true });
  const easyocrEnabled = process.env.EASYOCR_ENABLED !== '0' && process.env.EASYOCR_ENABLED !== 'false';
  const publicUrl =
    blankToNull(process.env.TAILSCALE_SERVER_URL) ?? blankToNull(process.env.PUBLIC_URL);
  const publishedPort = readPort(process.env.NUTRITION_PORT ?? process.env.PUBLIC_PORT);
  return {
    port: readPort(process.env.PORT),
    dataDir,
    databasePath: path.join(dataDir, 'nutrition.sqlite'),
    uploadDir,
    tessdataDir,
    easyocrModelDir,
    easyocrEnabled,
    publicDir: process.env.PUBLIC_DIR ?? path.join(process.cwd(), 'public'),
    usdaApiKey: blankToNull(process.env.USDA_API_KEY),
    openFoodFactsEnabled:
      process.env.OPEN_FOOD_FACTS_ENABLED !== '0' && process.env.OPEN_FOOD_FACTS_ENABLED !== 'false',
    timezone: process.env.TZ?.trim() || 'America/Chicago',
    publicUrl,
    publishedPort,
    publicOrigin: resolvePublicOrigin(publicUrl, publishedPort),
    glassMl: 250,
    vapid: loadVapid(),
    passwordResetEnabled: process.env.PASSWORD_RESET_ENABLED === '1',
    passwordResetSecret: blankToNull(process.env.PASSWORD_RESET_SECRET),
    smtp: {
      host: blankToNull(process.env.SMTP_HOST),
      port: readPort(process.env.SMTP_PORT) || 587,
      user: blankToNull(process.env.SMTP_USER),
      pass: blankToNull(process.env.SMTP_PASS),
      from: blankToNull(process.env.SMTP_FROM),
    },
    emailResetEnabled: process.env.EMAIL_RESET_ENABLED === '1',
    walCheckpointMinutes: readIntervalHours(process.env.DATA_WAL_CHECKPOINT_MINUTES, 5),
    autoBackupHours: readIntervalHours(process.env.DATA_AUTO_BACKUP_HOURS, 24),
    backupKeepCount: readKeepCount(process.env.DATA_BACKUP_KEEP_COUNT),
    backupDir: blankToNull(process.env.DATA_BACKUP_DIR),
  };
}

/** Combine Tailscale server URL with `NUTRITION_PORT` when the base has no port (legacy URLs with `:port` still work). */
export function resolvePublicOrigin(publicUrl: string | null, publishedPort: number): string | null {
  if (!publicUrl) return null;
  const trimmed = publicUrl.trim().replace(/\/$/, '');
  if (!trimmed) return null;
  try {
    const withScheme = trimmed.includes('://')
      ? trimmed
      : /\.ts\.net$/i.test(trimmed)
        ? `https://${trimmed}`
        : `http://${trimmed}`;
    const parsed = new URL(withScheme);
    // HTTPS uses Tailscale serve on 443 — not Caddy's host port (3010).
    if (parsed.protocol === 'https:') {
      const hostPort = parsed.port;
      if (hostPort && hostPort !== '443' && (hostPort === '3010' || hostPort === String(publishedPort))) {
        parsed.port = '';
      }
      return parsed.origin;
    }
    if (parsed.port) return parsed.origin;
    const port = publishedPort > 0 ? publishedPort : 80;
    if (port === 80) return parsed.origin;
    parsed.port = String(port);
    return parsed.origin;
  } catch {
    return trimmed;
  }
}

function loadVapid(): VapidConfig | null {
  const publicKey = blankToNull(process.env.VAPID_PUBLIC_KEY);
  const privateKey = blankToNull(process.env.VAPID_PRIVATE_KEY);
  if (!publicKey || !privateKey) return null;
  const subject = blankToNull(process.env.VAPID_SUBJECT) ?? 'mailto:nutrition@localhost';
  return { publicKey, privateKey, subject };
}

/** Keys an admin may override via /api/settings/server (stored in server_settings). */
export const SERVER_SETTING_KEYS = [
  'TZ',
  'TAILSCALE_SERVER_URL',
  'PUBLIC_URL',
  'NUTRITION_PORT',
  'USDA_API_KEY',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
  'EASYOCR_ENABLED',
  'OPEN_FOOD_FACTS_ENABLED',
  'PASSWORD_RESET_ENABLED',
  'PASSWORD_RESET_SECRET',
  'EMAIL_RESET_ENABLED',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_FROM',
  'DATA_WAL_CHECKPOINT_MINUTES',
  'DATA_AUTO_BACKUP_HOURS',
  'DATA_BACKUP_KEEP_COUNT',
  'DATA_BACKUP_DIR',
] as const;

export type ServerSettingKey = (typeof SERVER_SETTING_KEYS)[number];

/** Secrets: stored in the DB but never returned by the API; blank on PUT keeps the stored value. */
export const SECRET_SERVER_SETTING_KEYS: ReadonlySet<string> = new Set([
  'USDA_API_KEY',
  'VAPID_PRIVATE_KEY',
  'PASSWORD_RESET_SECRET',
  'SMTP_PASS',
]);

/** Interval/backup-dir overrides apply to schedulers at next boot, not live. */
export const RESTART_SERVER_SETTING_KEYS: ReadonlySet<string> = new Set([
  'DATA_WAL_CHECKPOINT_MINUTES',
  'DATA_AUTO_BACKUP_HOURS',
  'DATA_BACKUP_KEEP_COUNT',
  'DATA_BACKUP_DIR',
]);

const SETTING_KEY_SET: ReadonlySet<string> = new Set(SERVER_SETTING_KEYS);

/** Apply admin-stored overrides on top of the env-derived config. Unknown keys are ignored. */
export function resolveRuntimeConfig(base: AppConfig, overrides: Record<string, string>): AppConfig {
  const pick = (key: ServerSettingKey): string | undefined => (key in overrides ? overrides[key] : undefined);
  const text = (key: ServerSettingKey): string | null | undefined => {
    const raw = pick(key);
    return raw === undefined ? undefined : blankToNull(raw);
  };
  const bool = (key: ServerSettingKey, current: boolean): boolean => {
    const raw = pick(key);
    if (raw === undefined) return current;
    return raw === '1' || raw === 'true';
  };
  const num = (key: ServerSettingKey, current: number): number => {
    const raw = pick(key);
    if (raw === undefined) return current;
    const value = Number(raw);
    return Number.isFinite(value) ? value : current;
  };

  const next: AppConfig = { ...base };
  const usda = text('USDA_API_KEY');
  if (usda !== undefined) next.usdaApiKey = usda;
  const easy = pick('EASYOCR_ENABLED');
  if (easy !== undefined) next.easyocrEnabled = easy === '1' || easy === 'true';
  const off = pick('OPEN_FOOD_FACTS_ENABLED');
  if (off !== undefined) next.openFoodFactsEnabled = off === '1' || off === 'true';
  const tz = text('TZ');
  if (tz !== undefined) next.timezone = tz ?? 'America/Chicago';

  const tsUrl = text('TAILSCALE_SERVER_URL');
  const pubUrl = text('PUBLIC_URL');
  const port = num('NUTRITION_PORT', base.publishedPort);
  const publicUrl = tsUrl !== undefined ? tsUrl : pubUrl !== undefined ? pubUrl : base.publicUrl;
  next.publicUrl = publicUrl;
  next.publishedPort = port;
  next.publicOrigin = resolvePublicOrigin(publicUrl, port);

  const vapidKeys = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;
  if (vapidKeys.some((key) => key in overrides)) {
    const publicKey = text('VAPID_PUBLIC_KEY') ?? base.vapid?.publicKey ?? null;
    const privateKey = text('VAPID_PRIVATE_KEY') ?? base.vapid?.privateKey ?? null;
    next.vapid = publicKey && privateKey
      ? { publicKey, privateKey, subject: text('VAPID_SUBJECT') ?? base.vapid?.subject ?? 'mailto:nutrition@localhost' }
      : null;
  }

  next.passwordResetEnabled = bool('PASSWORD_RESET_ENABLED', base.passwordResetEnabled);
  const resetSecret = text('PASSWORD_RESET_SECRET');
  if (resetSecret !== undefined) next.passwordResetSecret = resetSecret;
  next.emailResetEnabled = bool('EMAIL_RESET_ENABLED', base.emailResetEnabled);
  const smtpHost = text('SMTP_HOST');
  const smtpUser = text('SMTP_USER');
  const smtpPass = text('SMTP_PASS');
  const smtpFrom = text('SMTP_FROM');
  next.smtp = {
    host: smtpHost !== undefined ? smtpHost : base.smtp.host,
    port: num('SMTP_PORT', base.smtp.port),
    user: smtpUser !== undefined ? smtpUser : base.smtp.user,
    pass: smtpPass !== undefined ? smtpPass : base.smtp.pass,
    from: smtpFrom !== undefined ? smtpFrom : base.smtp.from,
  };

  next.walCheckpointMinutes = num('DATA_WAL_CHECKPOINT_MINUTES', base.walCheckpointMinutes);
  next.autoBackupHours = num('DATA_AUTO_BACKUP_HOURS', base.autoBackupHours);
  next.backupKeepCount = num('DATA_BACKUP_KEEP_COUNT', base.backupKeepCount);
  const backupDir = text('DATA_BACKUP_DIR');
  if (backupDir !== undefined) next.backupDir = backupDir;

  return next;
}

/** Flat env-style key map of an effective config, for the settings API response. */
export function configToSettingValues(config: AppConfig): Record<string, string> {
  return {
    TZ: config.timezone,
    TAILSCALE_SERVER_URL: config.publicUrl ?? '',
    PUBLIC_URL: '',
    NUTRITION_PORT: String(config.publishedPort),
    USDA_API_KEY: '',
    VAPID_PUBLIC_KEY: config.vapid?.publicKey ?? '',
    VAPID_PRIVATE_KEY: '',
    VAPID_SUBJECT: config.vapid?.subject ?? '',
    EASYOCR_ENABLED: config.easyocrEnabled ? '1' : '0',
    OPEN_FOOD_FACTS_ENABLED: config.openFoodFactsEnabled ? '1' : '0',
    PASSWORD_RESET_ENABLED: config.passwordResetEnabled ? '1' : '0',
    PASSWORD_RESET_SECRET: '',
    EMAIL_RESET_ENABLED: config.emailResetEnabled ? '1' : '0',
    SMTP_HOST: config.smtp.host ?? '',
    SMTP_PORT: String(config.smtp.port),
    SMTP_USER: config.smtp.user ?? '',
    SMTP_PASS: '',
    SMTP_FROM: config.smtp.from ?? '',
    DATA_WAL_CHECKPOINT_MINUTES: String(config.walCheckpointMinutes),
    DATA_AUTO_BACKUP_HOURS: String(config.autoBackupHours),
    DATA_BACKUP_KEEP_COUNT: String(config.backupKeepCount),
    DATA_BACKUP_DIR: config.backupDir ?? '',
  };
}

export function isServerSettingKey(key: string): key is ServerSettingKey {
  return SETTING_KEY_SET.has(key);
}

function readIntervalHours(value: string | undefined, fallback: number): number {
  const raw = value?.trim();
  if (raw === '' || raw === '0' || raw === 'off') return 0;
  const parsed = Number(raw ?? String(fallback));
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}

function readKeepCount(value: string | undefined): number {
  const parsed = Number(value ?? '14');
  if (!Number.isFinite(parsed) || parsed < 1) return 14;
  return Math.floor(parsed);
}

function readPort(value: string | undefined): number {
  const port = Number(value ?? 3010);
  if (!Number.isInteger(port) || port < 1) return 3010;
  return port;
}

function blankToNull(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed ? trimmed : null;
}

export type BuildInfo = { commit: string; committedAt: string | null };

/** Commit and time stamped into the image by deploy.sh (Docker build args). */
export function readBuildInfo(): BuildInfo {
  const commit = process.env.BUILD_COMMIT?.trim();
  const committedAt = process.env.BUILD_COMMIT_TIME?.trim();
  return { commit: commit || 'unknown', committedAt: committedAt || null };
}
