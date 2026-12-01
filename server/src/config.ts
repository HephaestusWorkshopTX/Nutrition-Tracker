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
