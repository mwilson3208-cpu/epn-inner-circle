import Papa from "papaparse";
import { normalizeIndustryName } from "./member-industries";

export const CSV_MEMBER_LIMIT = 500;
export const MEMBER_CSV_COLUMNS = ["full_name", "email", "chapter", "industry", "business_name", "phone"] as const;
export type CsvMember = { row: number; full_name: string; email: string; chapter: string; industry: string; business_name: string; phone: string };
export type MemberPreview = CsvMember & { status: "Ready" | "New industry (will be created)" | "Error"; reason: string; chapterId: string; industryId: string };
export type CsvChapter = { id: string; name: string };
export type CsvIndustry = { id: string; name: string; merged_into: string | null };
export type CsvSeat = { chapter_id: string; industry_id: string; status: string };
export const matchCsvName = (value: string) => normalizeIndustryName(value).toLowerCase();
export const matchCsvHeader = (value: string) => value.trim().toLowerCase().replace(/[\s_]/g, "");

export function parseMemberCsv(text: string): CsvMember[] {
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
  if (parsed.errors.length) throw new Error(`CSV could not be read: ${parsed.errors[0]?.message ?? "Invalid CSV"}`);
  const [headers, ...values] = parsed.data;
  if (!headers) throw new Error("Choose a CSV with full_name, email, chapter, and industry columns.");
  const normalized = headers.map(matchCsvHeader);
  if (new Set(normalized).size !== normalized.length) throw new Error("CSV contains duplicate column headers.");
  for (const column of MEMBER_CSV_COLUMNS.slice(0, 4)) {
    if (!normalized.includes(matchCsvHeader(column))) throw new Error(`Missing required column: ${column}`);
  }
  if (values.length > CSV_MEMBER_LIMIT) throw new Error(`A CSV can contain at most ${CSV_MEMBER_LIMIT} member rows.`);
  return values.map((cells, index) => {
    if (cells.length !== headers.length) throw new Error(`Row ${index + 2} has a different number of values than the header.`);
    const field = (column: string) => cells[normalized.indexOf(matchCsvHeader(column))]?.trim() ?? "";
    return { row: index + 2, full_name: field("full_name"), email: field("email").toLowerCase(), chapter: field("chapter"), industry: field("industry"), business_name: field("business_name"), phone: field("phone") };
  });
}

export function previewMembers(rows: CsvMember[], chapters: readonly CsvChapter[], industries: readonly CsvIndustry[], seats: readonly CsvSeat[], existingEmails: readonly string[], canAddIndustries: boolean): MemberPreview[] {
  const emails = new Set(existingEmails.map((email) => email.toLowerCase()));
  const resolved = rows.map((row) => {
    const chapter = chapters.find((item) => matchCsvName(item.name) === matchCsvName(row.chapter));
    let industry = industries.find((item) => matchCsvName(item.name) === matchCsvName(row.industry));
    const visited = new Set<string>();
    while (industry?.merged_into && !visited.has(industry.id)) {
      visited.add(industry.id);
      industry = industries.find((item) => item.id === industry?.merged_into);
    }
    return { row, chapter, industry, seatKey: chapter ? `${chapter.id}:${industry?.id ?? matchCsvName(row.industry)}` : "" };
  });
  return resolved.map(({ row, chapter, industry, seatKey }) => {
    const reasons: string[] = [];
    if (!row.full_name) reasons.push("Full name is required");
    if (!row.email) reasons.push("Email is required");
    else if (!/^\S+@\S+\.\S+$/.test(row.email)) reasons.push("Invalid email");
    if (!chapter) reasons.push("Chapter does not match an existing chapter you manage");
    if (emails.has(row.email)) reasons.push("Email already has an account");
    if (row.email && rows.filter((item) => item.email.toLowerCase() === row.email.toLowerCase()).length > 1) reasons.push("Email appears more than once in the file");
    if (!row.industry) reasons.push("Industry is required");
    else if (!industry && !canAddIndustries) reasons.push("Only EPN Administrators can add a new industry");
    const seat = seats.find((item) => item.chapter_id === chapter?.id && item.industry_id === industry?.id);
    if (chapter && industry && seat?.status !== "open") reasons.push(seat ? `Industry seat is ${seat.status} in this chapter` : "Industry has no open seat in this chapter");
    if (seatKey && row.industry && resolved.filter((item) => item.seatKey === seatKey).length > 1) reasons.push("More than one row requests this industry seat in this chapter");
    return { ...row, chapterId: chapter?.id ?? "", industryId: industry?.id ?? "", status: reasons.length ? "Error" : industry ? "Ready" : "New industry (will be created)", reason: reasons.join("; ") };
  });
}

export function memberCsvText(rows: readonly (CsvMember & { reason?: string })[], errors = false) {
  const columns = [...MEMBER_CSV_COLUMNS, ...(errors ? ["error"] : [])];
  // Prevent spreadsheet formulas in exported, user-supplied cells.
  return Papa.unparse({ fields: columns, data: rows.map((row) => [...MEMBER_CSV_COLUMNS.map((column) => row[column]), ...(errors ? [row.reason ?? ""] : [])]) }, { escapeFormulae: true });
}

export function downloadMemberCsv(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}