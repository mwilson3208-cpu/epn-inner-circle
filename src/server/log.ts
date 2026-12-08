// One JSON line per entry, the format Hostinger's Node.js runtime log viewer reads.
type Level = "INFO" | "WARN" | "ERROR";

export function log(level: Level, message: string): void {
  const line = JSON.stringify({ timestamp: new Date().toISOString(), level, message });
  if (level === "ERROR") process.stderr.write(line + "\n");
  else process.stdout.write(line + "\n");
}

/** "jo***@example.com": enough to recognise an address in the logs without writing it out. */
export function maskEmail(email: string): string {
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 2)}***@${domain}`;
}
