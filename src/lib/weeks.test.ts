import { describe, expect, it } from "vitest";
import { currentWeekStart, mondayOf, quarterOf, upcomingQuarters, dateInZone } from "./weeks";

describe("weeks and quarters", () => {
  it("finds Monday", () => {
    expect(mondayOf("2026-12-10")).toBe("2026-12-07");
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
  });
  it("uses the chapter time zone near midnight", () => {
    // 03:00 UTC Monday is still Sunday evening in Chicago
    expect(dateInZone(new Date("2026-12-14T03:00:00Z"))).toBe("2026-12-13");
    expect(currentWeekStart(new Date("2026-12-14T03:00:00Z"))).toBe("2026-12-07");
  });
  it("labels quarters and rolls over the year", () => {
    expect(quarterOf("2026-12-10")).toBe("2026-Q4");
    expect(quarterOf("2027-01-01")).toBe("2027-Q1");
    expect(upcomingQuarters("2026-Q4", 3)).toEqual(["2026-Q4", "2027-Q1", "2027-Q2"]);
  });
});
