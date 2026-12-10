import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Upload } from "lucide-react";
import { createMemberAccount, checkMemberImportEmails } from "@/lib/admin.functions";
import { downloadMemberCsv, matchCsvName, memberCsvText, parseMemberCsv, previewMembers, type CsvChapter, type CsvIndustry, type CsvSeat, type MemberPreview } from "@/lib/member-csv";
import { Card } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ImportResult = { added: number; failures: MemberPreview[] };

export function MemberCsvImport({ chapters, industries, seats, canAddIndustries }: { chapters: readonly CsvChapter[]; industries: readonly CsvIndustry[]; seats: readonly CsvSeat[]; canAddIndustries: boolean }) {
  const qc = useQueryClient();
  const [preview, setPreview] = useState<MemberPreview[]>([]);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const selection = useRef(0);
  const ready = preview.filter((row) => row.status !== "Error");

  async function chooseFile(file: File | undefined) {
    const version = ++selection.current;
    setPreview([]); setResult(null); setError(""); setProgress(0);
    if (!file) return;
    setChecking(true);
    try {
      const rows = parseMemberCsv(await file.text());
      if (!rows.length) throw new Error("This file has column headers but no member rows under them. Add one row per member below the headers, save as CSV, and choose the file again.");
      const chapterIds = [...new Set(rows.flatMap((row) => {
        const chapter = chapters.find((item) => matchCsvName(item.name) === matchCsvName(row.chapter));
        return chapter ? [chapter.id] : [];
      }))];
      const existingEmails = chapterIds.length ? await checkMemberImportEmails({ data: { emails: rows.map((row) => row.email), chapterIds } }) : [];
      if (selection.current === version) setPreview(previewMembers(rows, chapters, industries, seats, existingEmails, canAddIndustries));
    } catch (failure) {
      if (selection.current === version) setError(failure instanceof Error ? failure.message : "Could not read or check this file. Choose it again to retry.");
    } finally { if (selection.current === version) setChecking(false); }
  }

  async function importMembers() {
    if (importing || checking || result || !ready.length) return;
    setImporting(true);
    const failures = preview.filter((row) => row.status === "Error");
    let added = 0;
    for (const [index, row] of ready.entries()) {
      try {
        await createMemberAccount({ data: {
          fullName: row.full_name, email: row.email, chapterId: row.chapterId, industryId: row.industryId,
          ...(!row.industryId ? { newIndustryName: row.industry } : {}),
          ...(row.business_name ? { businessName: row.business_name } : {}),
          ...(row.phone ? { phone: row.phone } : {}),
        } });
        added += 1;
      } catch (failure) {
        failures.push({ ...row, status: "Error", reason: failure instanceof Error ? failure.message : "Member could not be added." });
      }
      setProgress(index + 1);
    }
    setResult({ added, failures: failures.sort((a, b) => a.row - b.row) });
    setImporting(false);
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  return <Card title="Import members from CSV">
    <div className="mb-4">
      <Button variant="link" className="h-auto max-w-full justify-start p-0 whitespace-normal text-left" asChild>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(memberCsvText([]))}`} download="epn-members-template.csv"><Download aria-hidden />Download CSV template</a>
      </Button>
    </div>
    <div className="space-y-2">
      <Label htmlFor="member-csv">CSV file (up to 500 members)</Label>
      <Input id="member-csv" type="file" accept=".csv,text/csv" disabled={importing} className="min-w-0 max-w-full" onChange={(event) => void chooseFile(event.target.files?.[0])} />
    </div>
    {checking && <p className="mt-4 text-sm text-muted-foreground" role="status">Checking member rows and existing accounts…</p>}
    {error && <p className="mt-4 break-words text-sm text-destructive" role="alert">{error}</p>}
    {preview.length > 0 && !result && <>
      <div className="mt-5 max-h-96 overflow-auto" tabIndex={0} aria-label="CSV member preview">
        <table className="w-full text-left text-sm"><thead><tr className="border-b border-border">{["Row", "Full name", "Email", "Chapter", "Industry", "Business name", "Phone", "Status"].map((column) => <th key={column} className="px-3 py-2 font-medium whitespace-nowrap">{column}</th>)}</tr></thead>
          <tbody>{preview.map((row) => <tr key={row.row} className="border-b border-border"><td className="px-3 py-3">{row.row}</td>{[row.full_name, row.email, row.chapter, row.industry, row.business_name, row.phone].map((value, index) => <td key={index} className="max-w-60 min-w-32 break-words px-3 py-3">{value || "—"}</td>)}<td className={`min-w-56 px-3 py-3 ${row.status === "Error" ? "text-destructive" : "text-primary"}`}>{row.status}{row.reason && <p className="mt-1 text-muted-foreground">{row.reason}</p>}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => void importMembers()} disabled={importing || checking || !ready.length}><Upload aria-hidden />{importing ? `Importing ${progress} of ${ready.length}` : `Import ${ready.length} members`}</Button>
        <p className="text-sm text-muted-foreground">{preview.length - ready.length} error rows</p>
      </div>
    </>}
    {result && <div className="mt-5 space-y-3" role="status">
      <p>{result.added} {result.added === 1 ? "member" : "members"} added. {result.failures.length} {result.failures.length === 1 ? "row" : "rows"} not imported. No email was sent.</p>
      {result.failures.length > 0 && <>
        <Button size="sm" variant="outline" onClick={() => downloadMemberCsv("epn-member-import-errors.csv", memberCsvText(result.failures, true))}><Download aria-hidden />Download error rows</Button>
        <ul className="max-h-72 space-y-3 overflow-auto text-sm">{result.failures.map((row) => <li key={row.row} className="break-words"><span className="font-medium">Row {row.row}: {row.full_name || row.email || "Unnamed member"}</span><p className="text-destructive">{row.reason}</p></li>)}</ul>
      </>}
    </div>}
  </Card>;
}