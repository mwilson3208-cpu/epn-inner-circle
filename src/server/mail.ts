// Outgoing email through the Hostinger mailbox (SMTP). Settings come from environment variables.
import nodemailer from "nodemailer";

let transport: ReturnType<typeof nodemailer.createTransport> | undefined;

export function mailConfigured(): boolean {
  return !!(process.env["SMTP_HOST"] && process.env["SMTP_USER"] && process.env["SMTP_PASS"]);
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (!mailConfigured()) {
    // Development fallback: no mailbox configured, so log instead of sending.
    console.warn(`[mail] SMTP not configured. Would send to ${to}: ${subject}\n${text}`);
    return;
  }
  transport ??= nodemailer.createTransport({
    host: process.env["SMTP_HOST"],
    port: Number(process.env["SMTP_PORT"] ?? 465),
    secure: Number(process.env["SMTP_PORT"] ?? 465) === 465,
    auth: { user: process.env["SMTP_USER"], pass: process.env["SMTP_PASS"] },
  });
  await transport.sendMail({
    from: process.env["MAIL_FROM"] ?? process.env["SMTP_USER"],
    to,
    subject,
    text,
  });
}

export function appUrl(path = "/"): string {
  const base = (process.env["APP_URL"] ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}
