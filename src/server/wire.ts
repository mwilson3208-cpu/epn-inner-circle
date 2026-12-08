// Results sent to the browser use ISO date strings, the same shape the screens got from Supabase.
export function toWire<T>(value: T): T {
  if (value instanceof Date) return value.toISOString() as unknown as T;
  if (Array.isArray(value)) return value.map((v) => toWire(v)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // Never send hidden auth columns.
      if (k === "password_hash" || k === "open_user_key") continue;
      out[k] = toWire(v);
    }
    return out as T;
  }
  return value;
}
