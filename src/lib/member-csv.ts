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

// Header names people commonly use for each column (compared after matchCsvHeader).
const HEADER_ALIASES: Record<(typeof MEMBER_CSV_COLUMNS)[number] | "first_name" | "last_name", string[]> = {
  full_name: ["fullname", "name", "membername", "member", "contactname", "fullnameofmember"],
  first_name: ["firstname", "first", "givenname"],
  last_name: ["lastname", "last", "surname", "familyname"],
  email: ["email", "emailaddress", "e-mail", "e-mailaddress", "memberemail", "workemail"],
  chapter: ["chapter", "chaptername", "epnchapter", "group", "city"],
  industry: ["industry", "industryseat", "seat", "category", "profession", "industryname"],
  business_name: ["businessname", "business", "company", "companyname", "organization"],
  phone: ["phone", "phonenumber", "mobile", "cell", "cellphone", "telephone", "mobilephone"],
};

function findColumns(headers: string[]) {
  const normalized = headers.map(matchCsvHeader);
  const columns = {} as Record<keyof typeof HEADER_ALIASES, number>;
  for (const [key, aliases] of Object.entries(HEADER_ALIASES) as [keyof typeof HEADER_ALIASES, string[]][]) {
    columns[key] = normalized.findIndex((header) => aliases.includes(header));
  }
  return columns;
}

const hasNameColumns = (c: ReturnType<typeof findColumns>) => c.full_name >= 0 || c.first_name >= 0;
const isHeaderRow = (cells: string[]) => {
  const c = findColumns(cells);
  return hasNameColumns(c) && c.email >= 0;
};

export function parseMemberCsv(text: string): CsvMember[] {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" });
  const data = parsed.data.filter((cells) => cells.some((cell) => cell?.trim()));
  if (!data.length) {
    throw new Error(parsed.errors[0] ? `CSV could not be read: ${parsed.errors[0].message}` : "This file is empty. Save your spreadsheet as a CSV with a header row and one row per member.");
  }
  // The header may sit below a title row or two, so look in the first 10 rows.
  const headerIndex = data.slice(0, 10).findIndex(isHeaderRow);
  if (headerIndex < 0) {
    throw new Error("Could not find the column headers. The first row should have these headers: full_name, email, chapter, industry (business_name and phone are optional).");
  }
  const columns = findColumns(data[headerIndex]!);
  if (columns.chapter < 0) throw new Error("Missing required column: chapter");
  if (columns.industry < 0) throw new Error("Missing required column: industry");
  const values = data.slice(headerIndex + 1);
  if (values.length > CSV_MEMBER_LIMIT) throw new Error(`A CSV can contain at most ${CSV_MEMBER_LIMIT} member rows.`);
  return values.map((cells, index) => {
    const field = (column: number) => (column >= 0 ? cells[column]?.trim() ?? "" : "");
    const fullName = field(columns.full_name) || [field(columns.first_name), field(columns.last_name)].filter(Boolean).join(" ");
    return { row: headerIndex + index + 2, full_name: fullName, email: field(columns.email).toLowerCase(), chapter: field(columns.chapter), industry: field(columns.industry), business_name: field(columns.business_name), phone: field(columns.phone) };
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