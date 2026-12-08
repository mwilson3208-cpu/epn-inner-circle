import { describe, expect, it } from "vitest";
import { normalizeIndustryName, openChapterIndustries } from "./member-industries";

const industries = [
  { id: "banking", name: "Banking" },
  { id: "accounting", name: "Accounting" },
  { id: "duplicate", name: " Banking " },
  { id: "reserved", name: "Construction" },
  { id: "occupied", name: "Plumbing" },
];
const seats = [
  { chapter_id: "harlingen", industry_id: "banking", status: "open" },
  { chapter_id: "harlingen", industry_id: "accounting", status: "open" },
  { chapter_id: "harlingen", industry_id: "duplicate", status: "open" },
  { chapter_id: "harlingen", industry_id: "reserved", status: "reserved" },
  { chapter_id: "harlingen", industry_id: "occupied", status: "occupied" },
  { chapter_id: "mcallen", industry_id: "occupied", status: "open" },
];

describe("member industry choices", () => {
  it("offers no industries until a chapter is chosen", () => {
    expect(openChapterIndustries("", seats, industries)).toEqual([]);
  });
  it("offers each open industry once in alphabetical order within the chosen chapter", () => {
    expect(openChapterIndustries("harlingen", seats, industries).map((industry) => normalizeIndustryName(industry.name))).toEqual(["Accounting", "Banking"]);
  });
  it("excludes reserved and occupied seats", () => {
    expect(openChapterIndustries("harlingen", seats, industries).map((industry) => industry.id)).not.toContain("reserved");
    expect(openChapterIndustries("harlingen", seats, industries).map((industry) => industry.id)).not.toContain("occupied");
  });
  it("uses the new chapter's seats rather than seats from other chapters", () => {
    expect(openChapterIndustries("mcallen", seats, industries)).toEqual([{ id: "occupied", name: "Plumbing" }]);
  });
  it("normalizes extra surrounding and internal spaces", () => {
    expect(normalizeIndustryName("  Business   Banking  ")).toBe("Business Banking");
  });
});