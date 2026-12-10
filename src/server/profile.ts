// A member's own profile: reading it, saving it, and the profile photo.
import { and, eq, ne } from "drizzle-orm";
import type { DB } from "./db";
import { industries, profilePhotos, profiles, users } from "./db/schema";
import { isAdmin, isApprovedMember, leadsMember } from "./permissions";
import { isValidEmail, normalizeEmail } from "./accounts";

export class ProfileError extends Error {}

const MAX_PHOTO_BYTES = 1_500_000;
const PHOTO_TYPES: Record<string, (b: Buffer) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP",
};

/** Text fields a member may edit on their own profile, with their maximum lengths. */
export const PROFILE_TEXT_FIELDS = {
  full_name: 255,
  phone: 64,
  business_name: 255,
  title: 255,
  service_area: 255,
  preferred_contact: 255,
  business_description: 2000,
  about_me: 1000,
  ideal_referral: 2000,
  referral_partners: 1000,
  can_help_with: 1000,
  need_help_with: 1000,
  current_goals: 1000,
} as const;

export const PROFILE_LINK_FIELDS = [
  "website",
  "linkedin_url",
  "facebook_url",
  "instagram_url",
  "x_url",
  "youtube_url",
  "tiktok_url",
  "other_url",
] as const;

type TextField = keyof typeof PROFILE_TEXT_FIELDS;
type LinkField = (typeof PROFILE_LINK_FIELDS)[number];

export type ProfileUpdate = Partial<Record<TextField | LinkField, string | null>> & {
  expertise?: string[];
  hide_phone?: boolean;
  hide_email?: boolean;
};

/** Accepts "example.com" or "https://example.com"; returns a clean https URL or null. */
export function normalizeLink(value: string | null | undefined, label: string): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new ProfileError(`${label} doesn't look like a web address.`);
  }
  if (!["http:", "https:"].includes(url.protocol) || !url.hostname.includes(".")) {
    throw new ProfileError(`${label} doesn't look like a web address.`);
  }
  if (url.href.length > 500) throw new ProfileError(`${label} is too long.`);
  return url.href;
}

const LINK_LABELS: Record<LinkField, string> = {
  website: "Website",
  linkedin_url: "LinkedIn",
  facebook_url: "Facebook",
  instagram_url: "Instagram",
  x_url: "X (Twitter)",
  youtube_url: "YouTube",
  tiktok_url: "TikTok",
  other_url: "Other link",
};

export async function getOwnProfile(db: DB, uid: string) {
  const [row] = await db
    .select({ profile: profiles, industry_name: industries.name })
    .from(profiles)
    .leftJoin(industries, eq(industries.id, profiles.industry_id))
    .where(eq(profiles.id, uid));
  if (!row) throw new ProfileError("Profile not found.");
  const [photo] = await db
    .select({ updated_at: profilePhotos.updated_at })
    .from(profilePhotos)
    .where(eq(profilePhotos.user_id, uid));
  return { ...row.profile, industry_name: row.industry_name, photo_version: photo ? photo.updated_at.getTime() : null };
}

export async function updateOwnProfile(db: DB, uid: string, data: ProfileUpdate) {
  const set: Record<string, unknown> = {};
  for (const [key, max] of Object.entries(PROFILE_TEXT_FIELDS) as [TextField, number][]) {
    if (!(key in data)) continue;
    const value = (data[key] ?? "").trim();
    if (value.length > max) throw new ProfileError(`Please shorten that field (${max} characters at most).`);
    set[key] = value || null;
  }
  if ("full_name" in data && !set["full_name"]) throw new ProfileError("Your name can't be empty.");
  for (const key of PROFILE_LINK_FIELDS) {
    if (key in data) set[key] = normalizeLink(data[key], LINK_LABELS[key]);
  }
  if (data.expertise) {
    const tags = [...new Set(data.expertise.map((t) => t.trim()).filter(Boolean))];
    if (tags.length > 15 || tags.some((t) => t.length > 60)) throw new ProfileError("Use up to 15 short specialties.");
    set["expertise"] = tags;
  }
  if (typeof data.hide_phone === "boolean") set["hide_phone"] = data.hide_phone;
  if (typeof data.hide_email === "boolean") set["hide_email"] = data.hide_email;
  if (Object.keys(set).length) await db.update(profiles).set(set).where(eq(profiles.id, uid));
  return getOwnProfile(db, uid);
}

export async function saveOwnPhoto(db: DB, uid: string, dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new ProfileError("Please choose a JPG, PNG, or WebP picture.");
  const mime = match[1]!;
  const bytes = Buffer.from(match[2]!, "base64");
  if (bytes.length > MAX_PHOTO_BYTES) throw new ProfileError("That picture is too large. Please choose a smaller one.");
  if (!PHOTO_TYPES[mime]?.(bytes)) throw new ProfileError("That file isn't a picture we can use.");
  const now = new Date();
  await db
    .insert(profilePhotos)
    .values({ user_id: uid, mime, data: bytes, updated_at: now })
    .onDuplicateKeyUpdate({ set: { mime, data: bytes, updated_at: now } });
  await db.update(profiles).set({ avatar_path: `db:${now.getTime()}` }).where(eq(profiles.id, uid));
  return now.getTime();
}

export async function removeOwnPhoto(db: DB, uid: string) {
  await db.delete(profilePhotos).where(eq(profilePhotos.user_id, uid));
  await db.update(profiles).set({ avatar_path: null }).where(eq(profiles.id, uid));
}

/** A photo is visible to its owner and to approved members (members, leaders, admins). */
export async function readPhoto(db: DB, viewer: string, owner: string) {
  if (viewer !== owner && !(await isApprovedMember(db, viewer))) return null;
  const [photo] = await db.select().from(profilePhotos).where(eq(profilePhotos.user_id, owner));
  return photo ?? null;
}

// ---------------------------------------------------------------- editing another member (admins, leaders)

async function assertCanEditMember(db: DB, uid: string, memberId: string) {
  if (!(await leadsMember(db, uid, memberId))) throw new ProfileError("You can only edit members of chapters you lead.");
}

export async function getMemberForEdit(db: DB, uid: string, memberId: string) {
  await assertCanEditMember(db, uid, memberId);
  return getOwnProfile(db, memberId);
}

export async function updateMember(db: DB, uid: string, memberId: string, data: ProfileUpdate & { email?: string }) {
  await assertCanEditMember(db, uid, memberId);
  if (data.email !== undefined) {
    const email = normalizeEmail(data.email);
    const [current] = await db.select({ email: users.email }).from(users).where(eq(users.id, memberId));
    if (current && current.email !== email) {
      // A changed sign-in email lets someone take over the account with a reset link, so only admins may do it.
      if (!(await isAdmin(db, uid))) throw new ProfileError("Only an EPN Administrator can change a member's sign-in email.");
      if (!isValidEmail(email)) throw new ProfileError("Enter a valid email address.");
      const [taken] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, email), ne(users.id, memberId)));
      if (taken) throw new ProfileError("Another account already uses that email.");
      await db.update(users).set({ email }).where(eq(users.id, memberId));
      await db.update(profiles).set({ email }).where(eq(profiles.id, memberId));
    }
  }
  const { email: _ignored, ...rest } = data;
  void _ignored;
  return updateOwnProfile(db, memberId, rest);
}
