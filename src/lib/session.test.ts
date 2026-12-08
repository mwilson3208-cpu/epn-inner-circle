import { describe, expect, it } from "vitest";
import { isApproved, isLeaderOrAdmin, firstName } from "./session";

describe("role gates", () => {
  it("applicants are not approved members", () => {
    expect(isApproved(["applicant"])).toBe(false);
  });
  it("members, leaders, and admins are approved", () => {
    expect(isApproved(["member"])).toBe(true);
    expect(isApproved(["chapter_leader"])).toBe(true);
    expect(isApproved(["epn_admin"])).toBe(true);
  });
  it("only leaders and admins reach the admin area", () => {
    expect(isLeaderOrAdmin(["member"])).toBe(false);
    expect(isLeaderOrAdmin(["chapter_leader"])).toBe(true);
    expect(isLeaderOrAdmin(["epn_admin"])).toBe(true);
  });
  it("greets by first name", () => {
    expect(firstName("Michael Wilson")).toBe("Michael");
  });
});
