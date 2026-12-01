import nodemailer from 'nodemailer';

export type SmtpConfig = {
  host: string | null;
  port: number;
  user: string | null;
  pass: string | null;
  from: string | null;
};

let cachedTransport: { key: string; transporter: nodemailer.Transporter } | null = null;

/**
 * Build (or reuse) a nodemailer SMTP transporter from the server config.
 * The cache is keyed on the SMTP settings so admin-saved changes take
 * effect without a restart. Returns null when SMTP is not configured.
 */
export function createSmtpTransport(config: SmtpConfig): nodemailer.Transporter | null {
  if (!config.host || !config.from) {
    cachedTransport = null;
    return null;
  }
  const key = JSON.stringify([config.host, config.port, config.user, config.pass, config.from]);
  if (cachedTransport?.key === key) return cachedTransport.transporter;
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: config.user && config.pass ? { user: config.user, pass: config.pass } : undefined,
  });
  cachedTransport = { key, transporter };
  return transporter;
}

/**
 * Send an email. Returns true when the message was accepted for delivery,
 * false when SMTP is not configured (caller should treat email as unavailable).
 */
export async function sendEmail(
  config: SmtpConfig,
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<boolean> {
  const transport = createSmtpTransport(config);
  if (!transport) return false;
  await transport.sendMail({ from: config.from!, to, subject, html, text });
  return true;
}
