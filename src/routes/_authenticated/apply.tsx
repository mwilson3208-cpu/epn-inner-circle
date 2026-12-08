import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { meQuery } from "@/lib/session";
import { Logo } from "@/components/epn/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { selectClass } from "@/components/epn/Admin";
import { throwIfError } from "@/lib/admin";

const applyOptionsQuery = queryOptions({
  queryKey: ["apply", "options"],
  queryFn: async () => {
    const [chapters, industries] = await Promise.all([
      supabase.rpc("application_chapter_options"),
      supabase.from("industries").select("id,name").eq("is_active", true).order("name"),
    ]);
    throwIfError(chapters.error);
    throwIfError(industries.error);
    return { chapters: chapters.data ?? [], industries: industries.data ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/apply")({
  head: () => ({
    meta: [
      { title: "Apply | EPN Inner Circle" },
      { name: "description", content: "Apply to join an EPN Inner Circle chapter and request your industry seat." },
      { property: "og:title", content: "Apply | EPN Inner Circle" },
      { property: "og:description", content: "Apply to join an EPN Inner Circle chapter and request your industry seat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(applyOptionsQuery),
  pendingComponent: () => <main className="mx-auto max-w-3xl p-6"><Skeleton className="h-80 w-full" /></main>,
  errorComponent: ({ error }) => <main className="mx-auto max-w-xl p-6" role="alert"><h1 className="text-2xl">The application could not load</h1><p className="mt-3 text-muted-foreground">{error instanceof Error ? error.message : "Something went wrong."}</p><Button className="mt-5" variant="outline" asChild><Link to="/status">Back to application status</Link></Button></main>,
  component: ApplyPage,
});

function ApplyPage() {
  const { data: options } = useSuspenseQuery(applyOptionsQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const navigate = useNavigate();
  const [industry, setIndustry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const other = String(form.get("industry_other") ?? "").trim();
    const years = Number(form.get("years_in_business"));
    const confirmations = ["owns_business", "confirm_active_owner", "confirm_not_mlm", "confirm_confidential", "confirm_standards"];
    if (industry === "other" && !other) {
      setError("Enter your industry.");
      setBusy(false);
      return;
    }
    if (confirmations.some((name) => form.get(name) !== "on")) {
      setError("Confirm all five statements before submitting.");
      setBusy(false);
      return;
    }
    const { error: insertError } = await supabase.from("applications").insert({
      user_id: me!.userId,
      full_name: String(form.get("full_name") ?? "").trim(),
      email: String(form.get("email") ?? "").trim(),
      phone: String(form.get("phone") ?? "").trim(),
      business_name: String(form.get("business_name") ?? "").trim(),
      website: String(form.get("website") ?? "").trim() || null,
      industry_id: industry === "other" ? null : industry,
      industry_other: industry === "other" ? other : null,
      city: String(form.get("city") ?? "").trim(),
      years_in_business: Number.isFinite(years) ? years : null,
      owns_business: true,
      chapter_id: String(form.get("chapter_id") ?? ""),
      wants: String(form.get("wants") ?? "").trim(),
      contributes: String(form.get("contributes") ?? "").trim(),
      referred_by: String(form.get("referred_by") ?? "").trim() || null,
      confirm_active_owner: true,
      confirm_not_mlm: true,
      confirm_confidential: true,
      confirm_standards: true,
    });
    setBusy(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    await navigate({ to: "/status" });
  }

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <div className="mx-auto max-w-3xl">
        <Logo width={280} />
        <div className="gold-rule my-6" />
        <p className="eyebrow">Membership application</p>
        <h1 className="mt-2 text-3xl">Apply to the Inner Circle</h1>
        <p className="mt-3 text-muted-foreground">Membership is by application. Each chapter holds one seat per industry.</p>

        {options.chapters.length === 0 ? (
          <section className="mt-8 rounded-xl border border-border bg-card p-6">
            <h2 className="text-xl">No chapters are accepting applications</h2>
            <p className="mt-2 text-muted-foreground">Return to your application status and check again later.</p>
            <Button className="mt-5" variant="outline" asChild><Link to="/status">Application status</Link></Button>
          </section>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-8" noValidate>
            <section className="grid gap-5 rounded-xl border border-border bg-card p-5 md:grid-cols-2">
              <h2 className="text-xl md:col-span-2">You and your business</h2>
              <div className="space-y-2"><Label htmlFor="full_name">Full name</Label><Input id="full_name" name="full_name" defaultValue={me?.fullName} autoComplete="name" required /></div>
              <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" defaultValue={me?.email} autoComplete="email" required /></div>
              <div className="space-y-2"><Label htmlFor="phone">Mobile phone</Label><Input id="phone" name="phone" type="tel" autoComplete="tel" required /></div>
              <div className="space-y-2"><Label htmlFor="business_name">Business name</Label><Input id="business_name" name="business_name" autoComplete="organization" required /></div>
              <div className="space-y-2"><Label htmlFor="website">Website</Label><Input id="website" name="website" type="url" placeholder="https://" /></div>
              <div className="space-y-2"><Label htmlFor="city">City</Label><Input id="city" name="city" autoComplete="address-level2" required /></div>
              <div className="space-y-2"><Label htmlFor="years_in_business">Years in business</Label><Input id="years_in_business" name="years_in_business" type="number" min="0" max="100" required /></div>
              <div className="space-y-2"><Label htmlFor="chapter_id">Chapter of interest</Label><select id="chapter_id" name="chapter_id" className={selectClass} required>{options.chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.name}{chapter.area_served ? ` — ${chapter.area_served}` : ""}</option>)}</select></div>
              <div className="space-y-2"><Label htmlFor="industry_id">Industry</Label><select id="industry_id" name="industry_id" className={selectClass} value={industry} onChange={(event) => setIndustry(event.target.value)} required><option value="" disabled>Select your industry</option>{options.industries.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}<option value="other">Other</option></select></div>
              {industry === "other" && <div className="space-y-2 md:col-span-2"><Label htmlFor="industry_other">Your industry</Label><Input id="industry_other" name="industry_other" required /></div>}
            </section>

            <section className="space-y-5 rounded-xl border border-border bg-card p-5">
              <h2 className="text-xl">What you bring to the table</h2>
              <div className="space-y-2"><Label htmlFor="wants">What do you want from the Inner Circle?</Label><Textarea id="wants" name="wants" rows={4} required /></div>
              <div className="space-y-2"><Label htmlFor="contributes">What can you contribute as an advisor to other owners?</Label><Textarea id="contributes" name="contributes" rows={4} required /></div>
              <div className="space-y-2"><Label htmlFor="referred_by">Who referred you?</Label><Input id="referred_by" name="referred_by" /></div>
            </section>

            <section className="space-y-4 rounded-xl border border-border bg-card p-5">
              <h2 className="text-xl">Confirm your application</h2>
              {[
                ["owns_business", "I own this business."],
                ["confirm_active_owner", "I am an active business owner."],
                ["confirm_not_mlm", "My business is not a multi-level marketing company."],
                ["confirm_confidential", "I will keep member discussions confidential."],
                ["confirm_standards", "I agree to the community standards."],
              ].map(([name, label]) => <label key={name} className="tap flex items-start gap-3 rounded-lg border border-border p-3"><input type="checkbox" name={name} className="mt-1 size-5 accent-primary" required /><span>{label}</span></label>)}
            </section>

            {error && <p role="alert" className="rounded-lg border border-destructive p-4 text-destructive">{error}</p>}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
              <Button type="button" variant="quiet" asChild><Link to="/status">Back to status</Link></Button>
              <Button type="submit" disabled={busy}>{busy ? "Submitting application" : "Submit application"}</Button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
