import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getMyProfile, photoUrl, removeMyPhoto, saveMyProfile, uploadMyPhoto, type MyProfile } from "@/lib/profile.functions";
import { PageHeader } from "@/components/epn/Section";
import { AdminError, AdminLoading } from "@/components/epn/Admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const myProfileQuery = queryOptions({ queryKey: ["my-profile"], queryFn: () => getMyProfile() });

export const Route = createFileRoute("/_authenticated/_member/profile")({
  loader: ({ context }) => context.queryClient.ensureQueryData(myProfileQuery),
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  head: () => ({
    meta: [
      { title: "My profile | EPN Inner Circle" },
      { name: "description", content: "Your business profile, seen only by Inner Circle members." },
      { property: "og:title", content: "My profile | EPN Inner Circle" },
      { property: "og:description", content: "Your business profile, seen only by Inner Circle members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

/** What counts toward "profile strength": the things that help other members refer you. */
const STRENGTH: { label: string; done: (p: MyProfile) => boolean }[] = [
  { label: "Profile photo", done: (p) => !!p.photo_version },
  { label: "Business name and title", done: (p) => !!p.business_name && !!p.title },
  { label: "What your business does", done: (p) => !!p.business_description },
  { label: "What a great referral looks like", done: (p) => !!p.ideal_referral },
  { label: "Who you want to meet", done: (p) => !!p.referral_partners },
  { label: "Website or a social link", done: (p) => !!(p.website || p.linkedin_url || p.facebook_url || p.instagram_url) },
  { label: "A little about you", done: (p) => !!p.about_me },
];

function ProfilePage() {
  const qc = useQueryClient();
  const { data: profile } = useSuspenseQuery(myProfileQuery);
  const [saving, setSaving] = useState(false);
  const [hidePhone, setHidePhone] = useState(profile.hide_phone);
  const [hideEmail, setHideEmail] = useState(profile.hide_email);
  const done = STRENGTH.filter((s) => s.done(profile));
  const percent = Math.round((done.length / STRENGTH.length) * 100);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setSaving(true);
    try {
      const updated = await saveMyProfile({
        data: {
          full_name: text("full_name"),
          title: text("title"),
          business_name: text("business_name"),
          service_area: text("service_area"),
          phone: text("phone"),
          preferred_contact: text("preferred_contact"),
          business_description: text("business_description"),
          expertise: text("expertise").split(","),
          about_me: text("about_me"),
          ideal_referral: text("ideal_referral"),
          referral_partners: text("referral_partners"),
          can_help_with: text("can_help_with"),
          need_help_with: text("need_help_with"),
          current_goals: text("current_goals"),
          website: text("website"),
          linkedin_url: text("linkedin_url"),
          facebook_url: text("facebook_url"),
          instagram_url: text("instagram_url"),
          x_url: text("x_url"),
          youtube_url: text("youtube_url"),
          tiktok_url: text("tiktok_url"),
          other_url: text("other_url"),
          hide_phone: hidePhone,
          hide_email: hideEmail,
        },
      });
      qc.setQueryData(myProfileQuery.queryKey, updated);
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success("Profile saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Account" title="My profile">
        <p className="mt-2 text-muted-foreground">
          This is how other Inner Circle members get to know you and send you business. Only signed-in members can see it.
        </p>
      </PageHeader>

      <div className="mb-6 grid gap-5 md:grid-cols-[auto_1fr]">
        <PhotoCard profile={profile} onChanged={async () => { await qc.invalidateQueries({ queryKey: ["my-profile"] }); await qc.invalidateQueries({ queryKey: ["me"] }); }} />
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="eyebrow">Profile strength</h2>
            <span className="text-sm font-semibold text-primary">{percent}%</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
          </div>
          <ul className="mt-4 grid gap-1 text-sm sm:grid-cols-2">
            {STRENGTH.map((s) => (
              <li key={s.label} className={s.done(profile) ? "text-foreground" : "text-muted-foreground"}>
                {s.done(profile) ? "✓" : "○"} {s.label}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <form onSubmit={save} className="space-y-6">
        <Section title="About you">
          <Field id="full_name" label="Full name"><Input id="full_name" name="full_name" defaultValue={profile.full_name ?? ""} required maxLength={255} /></Field>
          <Field id="title" label="Your title"><Input id="title" name="title" defaultValue={profile.title ?? ""} placeholder="Owner, Managing Partner, Broker" maxLength={255} /></Field>
          <Field id="business_name" label="Business name"><Input id="business_name" name="business_name" defaultValue={profile.business_name ?? ""} maxLength={255} /></Field>
          <Field id="industry" label="Industry seat" hint="Set by your chapter seat. Ask an EPN Administrator to change it.">
            <Input id="industry" value={profile.industry_name ?? "Not assigned yet"} disabled />
          </Field>
          <Field id="service_area" label="Area you serve"><Input id="service_area" name="service_area" defaultValue={profile.service_area ?? ""} placeholder="Rio Grande Valley, all of Texas, nationwide" maxLength={255} /></Field>
          <Field id="preferred_contact" label="Best way to reach you"><Input id="preferred_contact" name="preferred_contact" defaultValue={profile.preferred_contact ?? ""} placeholder="Text me first, or email" maxLength={255} /></Field>
          <Field id="phone" label="Phone">
            <Input id="phone" name="phone" type="tel" defaultValue={profile.phone ?? ""} maxLength={64} />
            <Toggle id="hide_phone" label="Hide my phone from other members" checked={hidePhone} onChange={setHidePhone} />
          </Field>
          <Field id="email" label="Email" hint="This is also your sign-in email.">
            <Input id="email" value={profile.email ?? ""} disabled />
            <Toggle id="hide_email" label="Hide my email from other members" checked={hideEmail} onChange={setHideEmail} />
          </Field>
        </Section>

        <Section title="Your business">
          <Field id="business_description" label="What your business does" wide hint="Two or three sentences in plain language. Who you serve and the problem you solve.">
            <Textarea id="business_description" name="business_description" rows={4} defaultValue={profile.business_description ?? ""} maxLength={2000} />
          </Field>
          <Field id="expertise" label="Specialties" wide hint="Separate with commas, for example: commercial lending, SBA loans, refinancing">
            <Input id="expertise" name="expertise" defaultValue={profile.expertise.join(", ")} />
          </Field>
          <Field id="about_me" label="A little about you" wide hint="Family, hobbies, causes you care about. This is what starts real relationships.">
            <Textarea id="about_me" name="about_me" rows={3} defaultValue={profile.about_me ?? ""} maxLength={1000} />
          </Field>
        </Section>

        <Section title="Referrals">
          <Field id="ideal_referral" label="What a great referral looks like for you" wide hint="Be specific so members can spot it. Example: a business owner with 10 to 50 employees who is unhappy with their payroll provider.">
            <Textarea id="ideal_referral" name="ideal_referral" rows={4} defaultValue={profile.ideal_referral ?? ""} maxLength={2000} />
          </Field>
          <Field id="referral_partners" label="Who you'd like to meet" wide hint="Specific people, companies, or types of professionals. Example: HR consultants, CPAs, the owner of ABC Logistics.">
            <Textarea id="referral_partners" name="referral_partners" rows={3} defaultValue={profile.referral_partners ?? ""} maxLength={1000} />
          </Field>
          <Field id="need_help_with" label="How members can help you right now">
            <Textarea id="need_help_with" name="need_help_with" rows={3} defaultValue={profile.need_help_with ?? ""} maxLength={1000} />
          </Field>
          <Field id="can_help_with" label="How you can help other members">
            <Textarea id="can_help_with" name="can_help_with" rows={3} defaultValue={profile.can_help_with ?? ""} maxLength={1000} />
          </Field>
          <Field id="current_goals" label="Your current business goals" wide>
            <Textarea id="current_goals" name="current_goals" rows={3} defaultValue={profile.current_goals ?? ""} maxLength={1000} />
          </Field>
        </Section>

        <Section title="Website and social media">
          <LinkField id="website" label="Website" value={profile.website} placeholder="yourbusiness.com" />
          <LinkField id="linkedin_url" label="LinkedIn" value={profile.linkedin_url} placeholder="linkedin.com/in/yourname" />
          <LinkField id="facebook_url" label="Facebook" value={profile.facebook_url} placeholder="facebook.com/yourbusiness" />
          <LinkField id="instagram_url" label="Instagram" value={profile.instagram_url} placeholder="instagram.com/yourbusiness" />
          <LinkField id="x_url" label="X (Twitter)" value={profile.x_url} placeholder="x.com/yourname" />
          <LinkField id="youtube_url" label="YouTube" value={profile.youtube_url} placeholder="youtube.com/@yourchannel" />
          <LinkField id="tiktok_url" label="TikTok" value={profile.tiktok_url} placeholder="tiktok.com/@yourname" />
          <LinkField id="other_url" label="Other link" value={profile.other_url} placeholder="Booking page, podcast, Google reviews" />
        </Section>

        <div className="sticky bottom-20 z-10 flex justify-end md:bottom-4">
          <Button type="submit" size="lg" disabled={saving} className="shadow-lg">
            {saving ? "Saving" : "Save profile"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="eyebrow mb-4">{title}</h2>
      <div className="grid gap-4 md:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({ id, label, hint, wide, children }: { id: string; label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`space-y-2 ${wide ? "md:col-span-2" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function LinkField({ id, label, value, placeholder }: { id: string; label: string; value: string | null; placeholder: string }) {
  return (
    <Field id={id} label={label}>
      <Input id={id} name={id} inputMode="url" defaultValue={value ?? ""} placeholder={placeholder} maxLength={500} />
    </Field>
  );
}

function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2 pt-1">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="text-sm font-normal text-muted-foreground">{label}</Label>
    </div>
  );
}

/** Center-crops and shrinks a picture to a 512px square JPEG in the browser before upload. */
async function resizeToSquare(file: File, size = 512): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("That file isn't a picture we can open."));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser couldn't prepare the picture.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function PhotoCard({ profile, onChanged }: { profile: MyProfile; onChanged: () => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const src = photoUrl(profile.id, profile.photo_version);
  const initials = (profile.full_name || profile.email || "?").split(/\s+/).filter(Boolean).map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a picture file (JPG, PNG, or similar).");
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await resizeToSquare(file);
      await uploadMyPhoto({ data: { dataUrl } });
      await onChanged();
      toast.success("Photo updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload that picture.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await removeMyPhoto();
      await onChanged();
      toast.success("Photo removed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-5 md:w-56">
      {src ? (
        <img src={src} alt="Your profile photo" className="size-32 rounded-full border-2 border-primary object-cover" />
      ) : (
        <span className="flex size-32 items-center justify-center rounded-full border-2 border-primary text-3xl font-semibold text-primary">{initials}</span>
      )}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={choose} aria-label="Choose a profile photo" />
      <Button type="button" size="sm" onClick={() => input.current?.click()} disabled={busy}>
        <Camera aria-hidden />
        {busy ? "Uploading" : src ? "Change photo" : "Add photo"}
      </Button>
      {src && (
        <Button type="button" size="sm" variant="ghost" onClick={remove} disabled={busy}>
          <Trash2 aria-hidden />
          Remove photo
        </Button>
      )}
    </section>
  );
}
