import { describe, expect, it } from "vitest";
import { memberCsvText, parseMemberCsv, previewMembers, type CsvMember } from "./member-csv";

const chapters = [{ id: "harlingen", name: "Harlingen Inner Circle" }, { id: "mcallen", name: "McAllen" }];
const industries = [{ id: "banking", name: "Banking", merged_into: null }];
const seats = [{ chapter_id: "harlingen", industry_id: "banking", status: "open" }, { chapter_id: "mcallen", industry_id: "banking", status: "open" }];
const member: CsvMember = { row: 2, full_name: "Jane Doe", email: "jane@example.com", chapter: "Harlingen Inner Circle", industry: "Banking", business_name: "Jane's Business", phone: "555-0100" };
const preview = (rows = [member], canAdd = true, existing: string[] = [], customSeats = seats) => previewMembers(rows, chapters, industries, customSeats, existing, canAdd);

describe("CSV member parsing", () => {
  it("matches headers ignoring case, spaces and underscores and ignores blank rows", () => {
    expect(parseMemberCsv('FULL NAME,Email,Chap ter,INDU_STRY,Business Name,Phone\n\nJane Doe,jane@example.com,Harlingen Inner Circle,Banking,Acme,555\n,,,,,\n')).toEqual([{ ...member, business_name: "Acme", phone: "555" }]);
  });
  it("accepts only the required four columns", () => {
    expect(parseMemberCsv("full_name,email,chapter,industry\nJane,jane@example.com,McAllen,Banking")[0]).toMatchObject({ business_name: "", phone: "" });
  });
  it("parses quoted commas and multiline fields", () => {
    expect(parseMemberCsv('full_name,email,chapter,industry\n"Jane, Doe",jane@example.com,McAllen,"Business\nBanking"')[0]).toMatchObject({ full_name: "Jane, Doe", industry: "Business\nBanking" });
  });
  it("accepts 500 rows", () => {
    expect(parseMemberCsv(`full_name,email,chapter,industry\n${Array.from({ length: 500 }, (_, i) => `Jane,jane${i}@example.com,McAllen,Banking`).join("\n")}`)).toHaveLength(500);
  });
  it("rejects 501 rows", () => {
    expect(() => parseMemberCsv(`full_name,email,chapter,industry\n${"Jane,jane@example.com,McAllen,Banking\n".repeat(501)}`)).toThrow("at most 500");
  });
  it("requires each mandatory column", () => {
    expect(() => parseMemberCsv("full_name,email,chapter\nJane,jane@example.com,McAllen")).toThrow("industry");
  });
  it("handles a byte order mark, a title row, common header names and short rows", () => {
    const csv = '\uFEFFEPN Members,,,,\nFirst Name,Last Name,Email Address,Chapter Name,Industry,Company\nJane,Doe,Jane@Example.com,McAllen,Banking\n';
    expect(parseMemberCsv(csv)).toEqual([{ row: 3, full_name: "Jane Doe", email: "jane@example.com", chapter: "McAllen", industry: "Banking", business_name: "", phone: "" }]);
  });
  it("explains when no header row is found", () => {
    expect(() => parseMemberCsv("a,b,c\n1,2,3")).toThrow("Could not find the column headers");
  });
  it("exports error rows with optional fields and a reason", () => {
    const csv = memberCsvText([{ ...member, reason: "Seat occupied" }], true);
    expect(csv).toContain("full_name,email,chapter,industry,business_name,phone,error");
    expect(csv).toContain("Seat occupied");
    expect(parseMemberCsv(csv)[0]).toMatchObject(member);
  });
  it("neutralizes spreadsheet formulas in exports", () => {
    expect(memberCsvText([{ ...member, full_name: "=1+1" }])).toContain("'=1+1");
  });
});

describe("CSV member readiness", () => {
  it("matches chapter and industry ignoring case and extra spaces", () => {
    expect(preview([{ ...member, chapter: "  HARLINGEN   inner circle ", industry: " BANKING " }])[0]).toMatchObject({ status: "Ready", chapterId: "harlingen", industryId: "banking" });
  });
  it.each(["full_name", "email"] as const)("rejects a missing %s", (key) => {
    expect(preview([{ ...member, [key]: "" }])[0]?.status).toBe("Error");
  });
  it("rejects invalid email", () => { expect(preview([{ ...member, email: "not-an-email" }])[0]?.reason).toContain("Invalid email"); });
  it("rejects unknown chapter", () => { expect(preview([{ ...member, chapter: "Unknown" }])[0]?.reason).toContain("Chapter does not match"); });
  it("rejects an email with any existing account", () => { expect(preview([member], true, ["JANE@example.com"])[0]?.reason).toContain("already has an account"); });
  it("rejects both rows of duplicate emails ignoring case", () => {
    expect(preview([member, { ...member, row: 3, email: "JANE@example.com", chapter: "McAllen" }]).every((row) => row.reason.includes("Email appears more than once"))).toBe(true);
  });
  it.each(["occupied", "reserved"])("rejects %s seats", (status) => { expect(preview([member], true, [], [{ ...seats[0], chapter_id: "harlingen", industry_id: "banking", status }])[0]?.reason).toContain(`seat is ${status}`); });
  it("rejects both rows requesting the same normalized seat", () => {
    expect(preview([member, { ...member, row: 3, email: "other@example.com", industry: " BANKING " }]).every((row) => row.reason.includes("More than one row"))).toBe(true);
  });
  it("allows the same industry in different chapters", () => { expect(preview([member, { ...member, row: 3, email: "other@example.com", chapter: "McAllen" }]).every((row) => row.status === "Ready")).toBe(true); });
  it("marks new industries for administrators", () => { expect(preview([{ ...member, industry: "New profession" }])[0]?.status).toBe("New industry (will be created)"); });
  it("rejects new industries for chapter leaders", () => { expect(preview([{ ...member, industry: "New profession" }], false)[0]?.reason).toContain("Only EPN Administrators"); });
  it("rejects duplicate new industries within a chapter", () => {
    expect(preview([ { ...member, industry: "New profession" }, { ...member, row: 3, email: "other@example.com", industry: " NEW   PROFESSION " } ]).every((row) => row.status === "Error")).toBe(true);
  });
});