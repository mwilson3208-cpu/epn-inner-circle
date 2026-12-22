import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE, isValidTimeZone, safeTimeZone, TIME_ZONE_OPTIONS } from "./timezones";
import { dateInZone } from "./weeks";

describe("chapter time zones", () => {
  it("offers only time zones the system recognizes", () => {
    expect(TIME_ZONE_OPTIONS.filter((o) => !isValidTimeZone(o.value))).toEqual([]);
    expect(TIME_ZONE_OPTIONS.some((o) => o.value === DEFAULT_TIME_ZONE)).toBe(true);
  });
  it("falls back to Central for missing or unknown values", () => {
    expect(safeTimeZone("Central")).toBe("America/Chicago");
    expect(safeTimeZone("")).toBe("America/Chicago");
    expect(safeTimeZone(null)).toBe("America/Chicago");
    expect(safeTimeZone("America/Denver")).toBe("America/Denver");
  });
  it("still works out the date when a bad value was saved earlier", () => {
    expect(dateInZone(new Date("2026-12-14T03:00:00Z"), "Central")).toBe("2026-12-13");
  });
});
