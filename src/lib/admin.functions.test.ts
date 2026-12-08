import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), createUser: vi.fn(), deleteUser: vi.fn(), listUsers: vi.fn(), from: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ middleware() { return this; }, inputValidator() { return this; }, handler(handler: unknown) { return handler; } }),
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from, auth: { admin: { createUser: mocks.createUser, deleteUser: mocks.deleteUser, listUsers: mocks.listUsers } } } }));

import { createMemberAccount, checkMemberImportEmails } from "./admin.functions";

type Input = { email: string; fullName: string; chapterId: string; industryId: string; newIndustryName?: string; businessName?: string; phone?: string };
const run = createMemberAccount as unknown as (input: { data: Input; context: { userId: string; supabase: { rpc: typeof mocks.rpc } } }) => Promise<unknown>;
const input: Input = { email: "member@example.com", fullName: "Member", chapterId: "harlingen", industryId: "banking" };
const context = { userId: "admin", supabase: { rpc: mocks.rpc } };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.createUser.mockResolvedValue({ data: { user: { id: "new-member" } }, error: null });
  mocks.deleteUser.mockResolvedValue({ error: null });
  mocks.from.mockReturnValue({ update: mocks.update });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockResolvedValue({ error: null });
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "has_role" ? true : name === "resolve_member_industry" ? "banking" : null, error: null }));
});

describe("member creation seat protections", () => {
  it("requires the new industry name", async () => {
    await expect(run({ data: { ...input, industryId: "", newIndustryName: "   " }, context })).rejects.toThrow("New industry name is required");
    expect(mocks.createUser).not.toHaveBeenCalled();
  });
  it("does not allow a chapter leader to add an industry", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    await expect(run({ data: { ...input, newIndustryName: "Banking" }, context })).rejects.toThrow("EPN Administrator access required to add an industry");
    expect(mocks.createUser).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalledWith("resolve_member_industry", expect.anything());
  });
  it.each(["occupied", "reserved"])("does not create an account when the resolved seat is %s", async (status) => {
    mocks.rpc.mockImplementation(async (name: string) => name === "resolve_member_industry" ? { data: null, error: { message: `That industry seat is ${status}` } } : { data: true, error: null });
    await expect(run({ data: { ...input, newIndustryName: "  BANKING  " }, context })).rejects.toThrow(`That industry seat is ${status}`);
    expect(mocks.createUser).not.toHaveBeenCalled();
  });
  it("assigns the existing industry returned by normalized name resolution", async () => {
    await run({ data: { ...input, industryId: "", newIndustryName: "  Business   Banking  " }, context });
    expect(mocks.rpc).toHaveBeenCalledWith("resolve_member_industry", { _chapter: "harlingen", _name: "Business Banking" });
    expect(mocks.rpc).toHaveBeenCalledWith("admin_assign_open_member", { _user: "new-member", _chapter: "harlingen", _industry: "banking" });
  });
  it("removes the new account if the seat becomes unavailable before assignment", async () => {
    mocks.rpc.mockImplementation(async (name: string) => name === "admin_assign_open_member" ? { error: { message: "Seat no longer open" } } : { data: name === "has_role" ? true : "banking", error: null });
    await expect(run({ data: input, context })).rejects.toThrow("Seat no longer open");
    expect(mocks.deleteUser).toHaveBeenCalledWith("new-member");
  });
  it("stores only supplied optional profile fields and sends no email", async () => {
    await expect(run({ data: { ...input, businessName: " Acme ", phone: " 555-0100 " }, context })).resolves.toMatchObject({ emailSent: false });
    expect(mocks.update).toHaveBeenCalledWith({ business_name: "Acme", phone: "555-0100" });
    expect(mocks.eq).toHaveBeenCalledWith("id", "new-member");
  });
  it("does not change profile fields when not supplied", async () => {
    await run({ data: input, context });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("removes a new account if optional profile fields fail to save", async () => {
    mocks.eq.mockResolvedValue({ error: { message: "Profile update failed" } });
    await expect(run({ data: { ...input, phone: "555" }, context })).rejects.toThrow("Profile update failed");
    expect(mocks.deleteUser).toHaveBeenCalledWith("new-member");
    expect(mocks.rpc).not.toHaveBeenCalledWith("admin_assign_open_member", expect.anything());
  });
});

const checkEmails = checkMemberImportEmails as unknown as (input: { data: { emails: string[]; chapterIds: string[] }; context: typeof context }) => Promise<string[]>;
describe("import account existence privacy", () => {
  it("returns only matching submitted emails", async () => {
    mocks.listUsers.mockResolvedValue({ data: { users: [{ email: "MEMBER@example.com" }, { email: "private@example.com" }] }, error: null });
    await expect(checkEmails({ data: { emails: ["member@example.com"], chapterIds: ["harlingen"] }, context })).resolves.toEqual(["member@example.com"]);
  });
  it("denies non-managers before reading any accounts", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    await expect(checkEmails({ data: { emails: ["member@example.com"], chapterIds: ["harlingen"] }, context })).rejects.toThrow("You do not manage this chapter");
    expect(mocks.listUsers).not.toHaveBeenCalled();
  });
  it("allows a chapter leader only after checking every requested chapter", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "is_chapter_leader", error: null }));
    const not = vi.fn().mockResolvedValue({ data: [{ email: "Member@example.com" }], error: null });
    const leaderContext = { ...context, supabase: { rpc: mocks.rpc, from: vi.fn(() => ({ select: () => ({ not }) })) } } as unknown as typeof context;
    await expect(checkEmails({ data: { emails: ["member@example.com", "stranger@example.com"], chapterIds: ["harlingen", "mcallen"] }, context: leaderContext })).resolves.toEqual(["member@example.com"]);
    expect(mocks.rpc).toHaveBeenCalledWith("is_chapter_leader", { _uid: "admin", _chapter: "harlingen" });
    expect(mocks.rpc).toHaveBeenCalledWith("is_chapter_leader", { _uid: "admin", _chapter: "mcallen" });
    expect(mocks.listUsers).not.toHaveBeenCalled();
  });
  it("checks accounts beyond the first page", async () => {
    mocks.listUsers.mockResolvedValueOnce({ data: { users: Array.from({ length: 1000 }, () => ({ email: "other@example.com" })) }, error: null }).mockResolvedValueOnce({ data: { users: [{ email: "member@example.com" }] }, error: null });
    await expect(checkEmails({ data: { emails: ["member@example.com"], chapterIds: ["harlingen"] }, context })).resolves.toEqual(["member@example.com"]);
    expect(mocks.listUsers).toHaveBeenLastCalledWith({ page: 2, perPage: 1000 });
  });
});