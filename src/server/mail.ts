// Outgoing email through the Hostinger mailbox (SMTP). Settings come from environment variables.
import nodemailer from "nodemailer";
import { log, maskEmail } from "./log";

let transport: ReturnType<typeof nodemailer.createTransport> | undefined;

export function mailConfigured(): boolean {
  return !!(process.env["SMTP_HOST"] && process.env["SMTP_USER"] && process.env["SMTP_PASS"]);
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (!mailConfigured()) {
    // Development fallback: no mailbox configured, so log instead of sending.
    log("WARN", `[mail] SMTP not configured. Would send to ${maskEmail(to)}: ${subject}\n${text}`);
    return;
  }
  try {
    await getTransport().sendMail({
      from: process.env["MAIL_FROM"] ?? process.env["SMTP_USER"],
      to,
      subject,
      text,
    });
    log("INFO", `[mail] sent "${subject}" to ${maskEmail(to)}`);
  } catch (err) {
    log("ERROR", `[mail] sending "${subject}" to ${maskEmail(to)} failed: ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  }
}

function getTransport() {
  transport ??= nodemailer.createTransport({
    host: process.env["SMTP_HOST"],
    port: Number(process.env["SMTP_PORT"] ?? 465),
    secure: Number(process.env["SMTP_PORT"] ?? 465) === 465,
    auth: { user: process.env["SMTP_USER"], pass: process.env["SMTP_PASS"] },
  });
  return transport;
}

let checked = false;

/** Once per server start: log whether the mailbox login works, so a wrong password shows in the logs. */
export function checkMailOnce(): void {
  if (checked) return;
  checked = true;
  if (!mailConfigured()) {
    const missing = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"].filter((k) => !process.env[k]);
    log("WARN", `[mail] email is off. Missing settings: ${missing.join(", ")}`);
    return;
  }
  getTransport()
    .verify()
    .then(() => log("INFO", `[mail] mailbox login OK for ${maskEmail(process.env["SMTP_USER"] ?? "")}`))
    .catch((err: unknown) =>
      log("ERROR", `[mail] mailbox login FAILED for ${maskEmail(process.env["SMTP_USER"] ?? "")}: ${err instanceof Error ? err.message : String(err)}`),
    );
}

export function appUrl(path = "/"): string {
  const base = (process.env["APP_URL"] ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}
