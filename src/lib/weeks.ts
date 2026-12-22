// Week and quarter labels for goals and weekly check-ins, in the chapter's time zone.
import { DEFAULT_TIME_ZONE, safeTimeZone } from "./timezones";

/** The calendar date (YYYY-MM-DD) for an instant in a time zone. */
export function dateInZone(at: Date, timeZone = DEFAULT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: safeTimeZone(timeZone), year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Monday (YYYY-MM-DD) of the week that contains this date. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const currentWeekStart = (at = new Date(), timeZone?: string) => mondayOf(dateInZone(at, timeZone));

/** Quarter label such as "2026-Q4". */
export function quarterOf(date: string): string {
  const [year, month] = date.split("-").map(Number);
  return `${year}-Q${Math.floor(((month ?? 1) - 1) / 3) + 1}`;
}

export const currentQuarter = (at = new Date(), timeZone?: string) => quarterOf(dateInZone(at, timeZone));

/** The current quarter and the next three, for the goal form. */
export function upcomingQuarters(from: string, count = 4): string[] {
  const [y, q] = from.split("-Q").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const n = (q ?? 1) - 1 + i;
    return `${(y ?? 2026) + Math.floor(n / 4)}-Q${(n % 4) + 1}`;
  });
}

export function formatWeek(weekStart: string): string {
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `Week of ${fmt(weekStart)}`;
}

export function formatQuarter(q: string): string {
  const [y, n] = q.split("-Q");
  return `Q${n} ${y}`;
}
