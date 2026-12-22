// "Edit member" on the admin Members page: change a member's details, industry seat, and links.
import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/lib/actions.functions";
import { getMemberProfile, saveMemberProfile } from "@/lib/profile.functions";
import { ADMIN_SEAT, ADMIN_SEAT_LABEL } from "@/lib/member-industries";
import { selectClass } from "@/components/epn/Admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function EditMemberButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <Button variant={open ? "outline" : "default"} size="sm" onClick={onToggle} aria-expanded={open}>
      {open ? <X aria-hidden /> : <Pencil aria-hidden />}
      {open ? "Close editing" : "Edit member"}
    </Button>
  );
}

export function EditMemberPanel({
  memberId,
  membershipId,
  currentIndustryId,
  currentIndustryName,
  isAdminPerson,
  canUseAdminSeat,
  openIndustries,
  proxyFor,
  proxyTargets,
  isAdmin,
  onDone,
}: {
  memberId: string;
  membershipId: string;
  currentIndustryId: string | null;
  currentIndustryName: string | null;
  /** This person is an administrator, so having no industry seat means they use the Admin seat. */
  isAdminPerson: boolean;
  canUseAdminSeat: boolean;
  openIndustries: { id: string; name: string }[];
  proxyFor: string | null;
  proxyTargets: { id: string; name: string }[];
  isAdmin: boolean;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const { data: p, isLoading, error } = useQuery({
    queryKey: ["admin", "member-profile", memberId],
    queryFn: () => getMemberProfile({ data: { memberId } }),
  });
  const [saving, setSaving] = useState(false);
  const [isProxy, setIsProxy] = useState(!!proxyFor);

  if (isLoading) return <p className="mt-4 text-sm text-muted-foreground">Loading member details…</p>;
  if (error || !p) return <p className="mt-4 text-sm text-destructive">{error instanceof Error ? error.message : "Could not load this member."}</p>;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setSaving(true);
    try {
      const industry = text("industry");
      const newProxyFor = isProxy ? text("proxy_for") : "";
      if (isProxy && !newProxyFor) throw new Error("Choose the member this proxy stands in for.");
      if (newProxyFor !== (proxyFor ?? "")) {
        const { error: proxyError } = await rpc("admin_set_member_proxy", { _membership: membershipId, _proxy_for: newProxyFor || null, _industry: newProxyFor ? null : industry || null });
        if (proxyError) throw new Error(proxyError.message);
      } else if (!isProxy && industry && industry !== currentIndustryId) {
        const { error: seatError } = await rpc("admin_change_member_industry", { _membership: membershipId, _industry: industry });
        if (seatError) throw new Error(seatError.message);
      }
      await saveMemberProfile({
        data: {
          memberId,
          ...(isAdmin ? { email: text("email") } : {}),
          full_name: text("full_name"),
          title: text("title"),
          business_name: text("business_name"),
          phone: text("phone"),
          service_area: text("service_area"),
          business_description: text("business_description"),
          ideal_referral: text("ideal_referral"),
          website: text("website"),
          linkedin_url: text("linkedin_url"),
          facebook_url: text("facebook_url"),
          instagram_url: text("instagram_url"),
        },
      });
      toast.success("Member updated.");
      await qc.invalidateQueries({ queryKey: ["admin"] });
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save this member.");
    } finally {
      setSaving(false);
    }
  }

  const industryOptions = [
    ...(currentIndustryId && currentIndustryName ? [{ id: currentIndustryId, name: `${currentIndustryName} (current)` }] : []),
    ...openIndustries.filter((i) => i.id !== currentIndustryId),
  ];

  return (
    <form onSubmit={save} className="mt-4 grid gap-4 rounded-lg border border-primary/40 p-4 md:grid-cols-2">
      <F id={`em-name-${memberId}`} label="Full name"><Input id={`em-name-${memberId}`} name="full_name" defaultValue={p.full_name ?? ""} required /></F>
      <F id={`em-email-${memberId}`} label="Email (also their sign-in)" hint={isAdmin ? "Changing this changes the email they sign in with." : "Only an EPN Administrator can change this."}>
        <Input id={`em-email-${memberId}`} name="email" type="email" defaultValue={p.email ?? ""} disabled={!isAdmin} required />
      </F>
      {isProxy ? <F id={`em-proxy-for-${memberId}`} label="Proxy to" hint="A proxy stands in for this member and holds no industry seat.">
        <select id={`em-proxy-for-${memberId}`} name="proxy_for" className={selectClass} defaultValue={proxyFor ?? ""} required>
          <option value="">Choose member</option>
          {proxyTargets.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </F> :
      <F id={`em-industry-${memberId}`} label="Industry seat" hint={proxyFor ? "Choose an open seat to make this person a full member." : "Only open seats in this chapter are listed."}>
        <select id={`em-industry-${memberId}`} name="industry" className={selectClass} defaultValue={currentIndustryId ?? ""}>
          {!currentIndustryId && <option value="">{proxyFor ? "Choose seat" : isAdminPerson ? "Admin (current)" : "No seat"}</option>}
          {canUseAdminSeat && (currentIndustryId || proxyFor) && <option value={ADMIN_SEAT}>{ADMIN_SEAT_LABEL}</option>}
          {industryOptions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </F>}
      <F id={`em-phone-${memberId}`} label="Phone"><Input id={`em-phone-${memberId}`} name="phone" type="tel" defaultValue={p.phone ?? ""} /></F>
      <F id={`em-business-${memberId}`} label="Business name"><Input id={`em-business-${memberId}`} name="business_name" defaultValue={p.business_name ?? ""} /></F>
      <F id={`em-title-${memberId}`} label="Title"><Input id={`em-title-${memberId}`} name="title" defaultValue={p.title ?? ""} /></F>
      <F id={`em-area-${memberId}`} label="Area served"><Input id={`em-area-${memberId}`} name="service_area" defaultValue={p.service_area ?? ""} /></F>
      <F id={`em-web-${memberId}`} label="Website"><Input id={`em-web-${memberId}`} name="website" defaultValue={p.website ?? ""} /></F>
      <F id={`em-li-${memberId}`} label="LinkedIn"><Input id={`em-li-${memberId}`} name="linkedin_url" defaultValue={p.linkedin_url ?? ""} /></F>
      <F id={`em-fb-${memberId}`} label="Facebook"><Input id={`em-fb-${memberId}`} name="facebook_url" defaultValue={p.facebook_url ?? ""} /></F>
      <F id={`em-ig-${memberId}`} label="Instagram"><Input id={`em-ig-${memberId}`} name="instagram_url" defaultValue={p.instagram_url ?? ""} /></F>
      <div />
      <F id={`em-desc-${memberId}`} label="What their business does" wide><Textarea id={`em-desc-${memberId}`} name="business_description" rows={3} defaultValue={p.business_description ?? ""} /></F>
      <F id={`em-ref-${memberId}`} label="What a great referral looks like for them" wide><Textarea id={`em-ref-${memberId}`} name="ideal_referral" rows={3} defaultValue={p.ideal_referral ?? ""} /></F>
      <p className="text-xs text-muted-foreground md:col-span-2">
        Members can fill in the rest (photo, social links, referral details) themselves under My profile. Roles are changed on the Roles page.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-4 md:col-span-2">
        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>{saving ? "Saving" : "Save changes"}</Button>
          <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        </div>
        <label htmlFor={`em-proxy-${memberId}`} className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <input id={`em-proxy-${memberId}`} type="checkbox" className="h-4 w-4 accent-primary" checked={isProxy} onChange={(e) => setIsProxy(e.target.checked)} />
          Proxy
        </label>
      </div>
      {isProxy && !proxyFor && <p className="text-xs text-destructive md:col-span-2">Saving will release this person's industry seat.</p>}
    </form>
  );
}

function F({ id, label, hint, wide, children }: { id: string; label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`space-y-2 ${wide ? "md:col-span-2" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
