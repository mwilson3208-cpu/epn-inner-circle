import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemberCsvImport } from "./MemberCsvImport";

const mocks = vi.hoisted(() => ({ create: vi.fn(), check: vi.fn(), invalidate: vi.fn() }));
vi.mock("@/lib/admin.functions", () => ({ createMemberAccount: mocks.create, checkMemberImportEmails: mocks.check }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: mocks.invalidate }) }));

beforeEach(() => { cleanup(); vi.resetAllMocks(); mocks.check.mockResolvedValue([]); mocks.create.mockResolvedValue({ userId: "new", emailSent: false }); });
function setup() {
  render(<MemberCsvImport chapters={[{ id: "harlingen", name: "Harlingen" }]} industries={[{ id: "banking", name: "Banking", merged_into: null }, { id: "plumbing", name: "Plumbing", merged_into: null }]} seats={[{ chapter_id: "harlingen", industry_id: "banking", status: "open" }, { chapter_id: "harlingen", industry_id: "plumbing", status: "open" }]} canAddIndustries />);
}
function upload(text: string) {
  const file = new File([text], "members.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", { value: async () => text });
  fireEvent.change(screen.getByLabelText("CSV file (up to 500 members)"), { target: { files: [file] } });
}

describe("CSV import actions", () => {
  it("previews without saving and imports only eligible rows with optional fields", async () => {
    setup();
    upload("full_name,email,chapter,industry,business_name,phone\nJane,jane@example.com,Harlingen,Banking,Acme,555-0100\nMissing email,,Harlingen,Other,,\nJohn,john@example.com,Harlingen,New Industry,,");
    await screen.findByRole("button", { name: "Import 2 members" });
    expect(mocks.create).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Import 2 members" }));
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalledWith({ queryKey: ["admin"] }));
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.create).toHaveBeenNthCalledWith(1, { data: { fullName: "Jane", email: "jane@example.com", chapterId: "harlingen", industryId: "banking", businessName: "Acme", phone: "555-0100" } });
    expect(mocks.create).toHaveBeenNthCalledWith(2, { data: { fullName: "John", email: "john@example.com", chapterId: "harlingen", industryId: "", newIndustryName: "New Industry" } });
  });
  it("continues after a failed row, refreshes, and does not offer to reimport successes", async () => {
    mocks.create.mockRejectedValueOnce(new Error("Seat no longer open")).mockResolvedValueOnce({ userId: "second", emailSent: false });
    setup();
    upload("full_name,email,chapter,industry\nJane,jane@example.com,Harlingen,Banking\nJohn,john@example.com,Harlingen,Plumbing");
    fireEvent.click(await screen.findByRole("button", { name: "Import 2 members" }));
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalled());
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.create).toHaveBeenLastCalledWith({ data: { fullName: "John", email: "john@example.com", chapterId: "harlingen", industryId: "plumbing" } });
    expect(screen.queryByRole("button", { name: "Import 2 members" })).toBeNull();
  });
  it("does not import when account checking fails", async () => {
    mocks.check.mockRejectedValue(new Error("Account check failed"));
    setup(); upload("full_name,email,chapter,industry\nJane,jane@example.com,Harlingen,Banking");
    await screen.findByRole("alert");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Import 1 members" })).toBeNull();
  });
});