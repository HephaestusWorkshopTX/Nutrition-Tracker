import nodemailer from 'nodemailer';

export type SmtpConfig = {
  host: string | null;
  port: number;
  user: string | null;
  pass: string | null;
  from: string | null;
};

let transporter: nodemailer.Transporter | null = null;

/**
 * Build (or reuse) a nodemailer SMTP transporter from the server config.
 * Returns null when SMTP is not configured (email features are silently off).
 */
export function createSmtpTransport(config: SmtpConfig): nodemailer.Transporter | null {
  if (!config.host || !config.from) return null;
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: config.user && config.pass ? { user: config.user, pass: config.pass } : undefined,
  });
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
