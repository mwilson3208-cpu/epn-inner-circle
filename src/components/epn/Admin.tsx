import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { PageHeader } from "./Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { Chapter } from "@/lib/admin";
import { formatLabel } from "@/lib/admin";

export const selectClass =
  "tap w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function AdminScreen({
  title,
  description,
  children,
  actions,
}: {
  title: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link to="/admin" className="tap inline-flex items-center gap-2 text-sm text-primary hover:text-primary-hover">
        <ArrowLeft className="size-4" aria-hidden /> Back to Admin
      </Link>
      <PageHeader eyebrow="Administration" title={title}>
        <p className="mt-2 max-w-3xl text-muted-foreground">{description}</p>
        {actions && <div className="mt-5 flex flex-wrap gap-3">{actions}</div>}
      </PageHeader>
      {children}
    </div>
  );
}

export function AdminLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-6" aria-label="Loading admin screen">
      <Skeleton className="h-11 w-40" />
      <div className="space-y-3"><Skeleton className="h-9 w-72" /><Skeleton className="h-5 w-full max-w-xl" /></div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  );
}

export function AdminError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-destructive bg-card p-6" role="alert">
      <p className="eyebrow text-destructive">Admin screen unavailable</p>
      <h1 className="mt-2 text-2xl">We could not load this screen</h1>
      <p className="mt-3 text-muted-foreground">{error instanceof Error ? error.message : "Something went wrong."}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
        <Button variant="outline" asChild><Link to="/admin">Back to Admin</Link></Button>
      </div>
    </div>
  );
}

export function AdminChapterFilter({ chapters, value, onChange }: { chapters: Chapter[]; value: string | undefined; onChange: (chapter: string) => void }) {
  return (
    <div className="w-full sm:max-w-xs">
      <Label htmlFor="chapter-filter">Chapter</Label>
      <select
        id="chapter-filter"
        className={`${selectClass} mt-2`}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All chapters</option>
        {chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}
      </select>
    </div>
  );
}

export function AdminSearchBox({ value, onSearch }: { value: string | undefined; onSearch: (query: string) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    onSearch(query);
  }
  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-2 sm:max-w-md sm:flex-row" role="search">
      <Label htmlFor="member-search" className="sr-only">Search members</Label>
      <Input id="member-search" name="q" defaultValue={value ?? ""} placeholder="Search name, business, or industry" />
      <Button type="submit" variant="outline">Search</Button>
    </form>
  );
}

export function StatusBadge({ value }: { value: string | null | undefined }) {
  const tone = value === "active" || value === "approved" || value === "present" || value === "resolved" || value === "open"
    ? "border-success text-success"
    : value === "past_due" || value === "waitlisted" || value === "more_info" || value === "reserved" || value === "reviewing" || value === "paused"
      ? "border-attention text-attention"
      : value === "declined" || value === "canceled" || value === "absent" || value === "ended" || value === "new"
        ? "border-destructive text-destructive"
        : "border-border text-muted-foreground";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${tone}`}>{formatLabel(value)}</span>;
}

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function AdminLinkCard({ to, title, description }: { to: string; title: string; description: string }) {
  return (
    <Link to={to} className="tap group flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary hover:bg-popover">
      <span><span className="block font-display font-semibold">{title}</span><span className="mt-1 block text-sm text-muted-foreground">{description}</span></span>
      <ChevronRight className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}
