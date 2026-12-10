// The signed-in member's own profile. Members can only ever read or change their own row.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/middleware";

const optionalText = z.string().max(5000).nullable().optional();

const profileUpdate = z.object({
  full_name: optionalText,
  phone: optionalText,
  business_name: optionalText,
  title: optionalText,
  service_area: optionalText,
  preferred_contact: optionalText,
  business_description: optionalText,
  about_me: optionalText,
  ideal_referral: optionalText,
  referral_partners: optionalText,
  can_help_with: optionalText,
  need_help_with: optionalText,
  current_goals: optionalText,
  website: optionalText,
  linkedin_url: optionalText,
  facebook_url: optionalText,
  instagram_url: optionalText,
  x_url: optionalText,
  youtube_url: optionalText,
  tiktok_url: optionalText,
  other_url: optionalText,
  expertise: z.array(z.string().max(200)).max(50).optional(),
  hide_phone: z.boolean().optional(),
  hide_email: z.boolean().optional(),
});

/** Turn our own validation errors into plain messages; hide anything unexpected. */
async function friendly<T>(fn: () => Promise<T>): Promise<T> {
  const { ProfileError } = await import("@/server/profile");
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ProfileError) throw new Error(err.message);
    throw err;
  }
}

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { getOwnProfile } = await import("@/server/profile");
    const { toWire } = await import("@/server/wire");
    return toWire(await friendly(() => getOwnProfile(context.db, context.user.id))) as unknown as MyProfile;
  });

export const saveMyProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(profileUpdate)
  .handler(async ({ data, context }) => {
    const { updateOwnProfile } = await import("@/server/profile");
    const { toWire } = await import("@/server/wire");
    const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
    return toWire(await friendly(() => updateOwnProfile(context.db, context.user.id, clean))) as unknown as MyProfile;
  });

export const getMemberProfile = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator(z.object({ memberId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getMemberForEdit } = await import("@/server/profile");
    const { toWire } = await import("@/server/wire");
    return toWire(await friendly(() => getMemberForEdit(context.db, context.user.id, data.memberId))) as unknown as MyProfile;
  });

export const saveMemberProfile = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(profileUpdate.extend({ memberId: z.string().uuid(), email: z.string().max(320).optional() }))
  .handler(async ({ data, context }) => {
    const { updateMember } = await import("@/server/profile");
    const { toWire } = await import("@/server/wire");
    const { memberId, ...rest } = data;
    const clean = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    return toWire(await friendly(() => updateMember(context.db, context.user.id, memberId, clean))) as unknown as MyProfile;
  });

export const uploadMyPhoto = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ dataUrl: z.string().max(2_100_000) }))
  .handler(async ({ data, context }) => {
    const { saveOwnPhoto } = await import("@/server/profile");
    const version = await friendly(() => saveOwnPhoto(context.db, context.user.id, data.dataUrl));
    return { version };
  });

export const removeMyPhoto = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { removeOwnPhoto } = await import("@/server/profile");
    await removeOwnPhoto(context.db, context.user.id);
    return { ok: true };
  });

export interface MyProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  hide_phone: boolean;
  hide_email: boolean;
  business_name: string | null;
  title: string | null;
  industry_id: string | null;
  industry_name: string | null;
  service_area: string | null;
  preferred_contact: string | null;
  business_description: string | null;
  about_me: string | null;
  ideal_referral: string | null;
  referral_partners: string | null;
  can_help_with: string | null;
  need_help_with: string | null;
  current_goals: string | null;
  expertise: string[];
  website: string | null;
  linkedin_url: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  x_url: string | null;
  youtube_url: string | null;
  tiktok_url: string | null;
  other_url: string | null;
  photo_version: number | null;
}

/** Address of a member's photo; the version makes browsers fetch the new one after a change. */
export function photoUrl(userId: string, version: number | null | undefined) {
  return version ? `/api/avatar/${userId}?v=${version}` : null;
}
