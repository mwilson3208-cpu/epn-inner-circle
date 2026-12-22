// Read-side server functions for each screen. Each one applies the same visibility rules the
// Lovable database enforced with row-level security:
//   - EPN Administrators see every chapter.
//   - Chapter Leaders see only the chapters they lead.
//   - Members see only their own records.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/middleware";
import type { Database } from "@/lib/db-types";

type Tables = Database["public"]["Tables"];
type Row<T extends keyof Tables> = Tables[T]["Row"];

const chapterFilter = z.object({ chapter: z.string().uuid().optional() }).default({});

async function helpers() {
  const drizzle = await import("drizzle-orm");
  const s = await import("@/server/db/schema");
  const perm = await import("@/server/permissions");
  const { toWire } = await import("@/server/wire");
  return { ...drizzle, s, perm, toWire };
}

/**
 * Chapters the caller may manage on admin screens, optionally narrowed to one chapter.
 * Returns null for "every chapter" (administrators with no filter).
 */
async function managedScope(
  db: Parameters<typeof import("@/server/permissions").ledChapterIds>[0],
  uid: string,
  chapter?: string,
): Promise<string[] | null> {
  const perm = await import("@/server/permissions");
  const led = await perm.ledChapterIds(db, uid);
  if (led !== null && led.length === 0) throw new Error("Chapter Leader or EPN Administrator access required");
  if (chapter) {
    if (led !== null && !led.includes(chapter)) throw new Error("You do not manage this chapter");
    return [chapter];
  }
  return led;
}

// ------------------------------------------------------------------ session

export interface Me {
  userId: string;
  email: string;
  fullName: string;
  roles: Row<"user_roles">["role"][];
  chapterId: string | null;
  /** For display: the chapter, "A + B" for two, or "3 chapters". */
  chapterName: string | null;
  timezone: string;
  /** Changes when the profile photo changes; null when there is no photo. */
  photoVersion: number | null;
}

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }): Promise<Me> => {
    const { eq, and, asc, s } = await helpers();
    const { db, user } = context;
    const [profile] = await db.select({ full_name: s.profiles.full_name }).from(s.profiles).where(eq(s.profiles.id, user.id));
    const [photo] = await db.select({ updated_at: s.profilePhotos.updated_at }).from(s.profilePhotos).where(eq(s.profilePhotos.user_id, user.id));
    // Administrators can belong to several chapters; the first one joined is their home chapter.
    const memberships = await db
      .select({ chapter_id: s.chapterMemberships.chapter_id, name: s.chapters.name, timezone: s.chapters.timezone })
      .from(s.chapterMemberships)
      .innerJoin(s.chapters, eq(s.chapters.id, s.chapterMemberships.chapter_id))
      .where(and(eq(s.chapterMemberships.user_id, user.id), eq(s.chapterMemberships.status, "active")))
      .orderBy(asc(s.chapterMemberships.started_at), asc(s.chapterMemberships.id));
    const membership = memberships[0];
    // Keep "last seen" fresh for engagement reports.
    await db.update(s.profiles).set({ last_seen_at: new Date() }).where(eq(s.profiles.id, user.id));
    return {
      userId: user.id,
      email: user.email,
      fullName: profile?.full_name || user.fullName || "",
      roles: user.roles,
      chapterId: membership?.chapter_id ?? null,
      chapterName: memberships.length > 2 ? `${memberships.length} chapters` : memberships.map((m) => m.name).join(" + ") || null,
      timezone: membership?.timezone ?? "America/Chicago",
      photoVersion: photo ? photo.updated_at.getTime() : null,
    };
  });

// ------------------------------------------------------------------ applicants

export const getApplyOptions = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { eq, asc, s, toWire } = await helpers();
    const { applicationChapterOptions } = await import("@/server/actions");
    const chapters = await applicationChapterOptions(context.db, context.user.id);
    const industries = await context.db
      .select({ id: s.industries.id, name: s.industries.name })
      .from(s.industries)
      .where(eq(s.industries.is_active, true))
      .orderBy(asc(s.industries.name));
    return toWire({ chapters, industries });
  });

const applicationInput = z.object({
  full_name: z.string().max(255),
  email: z.string().max(255),
  phone: z.string().max(64).nullable(),
  business_name: z.string().max(255),
  website: z.string().max(2000).nullable(),
  industry_id: z.string().uuid().nullable(),
  industry_other: z.string().max(255).nullable(),
  city: z.string().max(255).nullable(),
  years_in_business: z.number().int().min(0).max(200).nullable(),
  owns_business: z.boolean(),
  chapter_id: z.string().uuid().nullable(),
  wants: z.string().max(10_000).nullable(),
  contributes: z.string().max(10_000).nullable(),
  referred_by: z.string().max(255).nullable(),
  confirm_active_owner: z.boolean(),
  confirm_not_mlm: z.boolean(),
  confirm_confidential: z.boolean(),
  confirm_standards: z.boolean(),
});

export const submitApplication = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((input: z.input<typeof applicationInput>) => applicationInput.parse(input))
  .handler(async ({ data, context }) => {
    const { submitApplication: submit } = await import("@/server/actions");
    const id = await context.db.transaction((tx) => submit(tx, context.user.id, data));
    return { id };
  });

export const getMyApplication = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { eq, desc, s, toWire } = await helpers();
    const [app] = await context.db
      .select({ status: s.applications.status, info_request: s.applications.info_request, created_at: s.applications.created_at })
      .from(s.applications)
      .where(eq(s.applications.user_id, context.user.id))
      .orderBy(desc(s.applications.created_at))
      .limit(1);
    return toWire(app ?? null);
  });

// ------------------------------------------------------------------ shared admin lists

export const getAdminChapters = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { asc, inArray, s, toWire } = await helpers();
    const scope = await managedScope(context.db, context.user.id);
    const rows = await context.db
      .select()
      .from(s.chapters)
      .where(scope === null ? undefined : inArray(s.chapters.id, scope))
      .orderBy(asc(s.chapters.name));
    return toWire(rows) as unknown as Row<"chapters">[];
  });

export const getAdminProfiles = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { asc, inArray, eq, or, s, toWire } = await helpers();
    const { db, user } = context;
    const scope = await managedScope(db, user.id);
    let rows;
    if (scope === null) {
      rows = await db.select().from(s.profiles).orderBy(asc(s.profiles.full_name));
    } else {
      // Leaders see themselves and anyone with a membership (any status but ended) in a chapter they lead.
      const memberIds = scope.length
        ? (
            await db
              .select({ user_id: s.chapterMemberships.user_id })
              .from(s.chapterMemberships)
              .where(inArray(s.chapterMemberships.chapter_id, scope))
          ).map((r) => r.user_id)
        : [];
      rows = await db
        .select()
        .from(s.profiles)
        .where(memberIds.length ? or(eq(s.profiles.id, user.id), inArray(s.profiles.id, memberIds)) : eq(s.profiles.id, user.id))
        .orderBy(asc(s.profiles.full_name));
    }
    return toWire(rows) as unknown as Row<"profiles">[];
  });

export const getAdminIndustries = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { asc, eq, s, perm, toWire } = await helpers();
    await managedScope(context.db, context.user.id);
    const admin = await perm.isAdmin(context.db, context.user.id);
    const rows = await context.db
      .select()
      .from(s.industries)
      .where(admin ? undefined : eq(s.industries.is_active, true))
      .orderBy(asc(s.industries.name));
    return toWire(rows) as unknown as Row<"industries">[];
  });

// ------------------------------------------------------------------ admin pages

export const getApplicationsPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator((input: { chapter?: string; status?: string }) =>
    z
      .object({
        chapter: z.string().uuid().optional(),
        status: z.enum(["under_review", "more_info", "waitlisted", "approved", "declined"]).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { and, asc, desc, eq, inArray, s, toWire } = await helpers();
    const { db, user } = context;
    const scope = await managedScope(db, user.id, data.chapter);
    const conds = [];
    if (scope !== null) conds.push(scope.length ? inArray(s.applications.chapter_id, scope) : eq(s.applications.id, ""));
    if (data.status) conds.push(eq(s.applications.status, data.status));
    const rows = await db
      .select({ app: s.applications, chapter_name: s.chapters.name, industry_name: s.industries.name })
      .from(s.applications)
      .leftJoin(s.chapters, eq(s.chapters.id, s.applications.chapter_id))
      .leftJoin(s.industries, eq(s.industries.id, s.applications.industry_id))
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(s.applications.created_at));
    const applications = rows.map((r) => ({
      ...r.app,
      chapters: r.chapter_name == null ? null : { name: r.chapter_name },
      industries: r.industry_name == null ? null : { name: r.industry_name },
    }));
    const ids = applications.map((a) => a.id);
    const chapterIds = [...new Set(applications.map((a) => a.chapter_id).filter((c): c is string => !!c))];
    const [seats, decisions, notes, templates] = await Promise.all([
      chapterIds.length ? db.select().from(s.industrySeats).where(inArray(s.industrySeats.chapter_id, chapterIds)) : [],
      ids.length
        ? db.select().from(s.applicationDecisions).where(inArray(s.applicationDecisions.application_id, ids)).orderBy(desc(s.applicationDecisions.created_at))
        : [],
      ids.length
        ? db.select().from(s.applicationNotes).where(inArray(s.applicationNotes.application_id, ids)).orderBy(desc(s.applicationNotes.created_at))
        : [],
      db.select().from(s.emailTemplates).orderBy(asc(s.emailTemplates.key)),
    ]);
    return toWire({ applications, seats, decisions, notes, templates }) as unknown as {
      applications: (Row<"applications"> & { chapters: { name: string } | null; industries: { name: string } | null })[];
      seats: Row<"industry_seats">[];
      decisions: Row<"application_decisions">[];
      notes: Row<"application_notes">[];
      templates: Row<"email_templates">[];
    };
  });

export const getRolesPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { desc, inArray, s, perm, toWire } = await helpers();
    const { db, user } = context;
    await perm.assertAdmin(db, user.id);
    const [roles, leaders, audit] = await Promise.all([
      db.select().from(s.userRoles),
      db.select().from(s.chapterLeaders),
      db.select().from(s.auditLog).orderBy(desc(s.auditLog.created_at)).limit(200),
    ]);
    const { isPermanentAdminEmail } = await import("@/server/accounts");
    const adminIds = roles.filter((r) => r.role === "epn_admin").map((r) => r.user_id);
    const adminUsers = adminIds.length ? await db.select({ id: s.users.id, email: s.users.email }).from(s.users).where(inArray(s.users.id, adminIds)) : [];
    const permanentAdminIds = adminUsers.filter((u) => isPermanentAdminEmail(u.email)).map((u) => u.id);
    return toWire({ roles, leaders, audit, permanentAdminIds }) as unknown as {
      permanentAdminIds: string[];
      roles: Row<"user_roles">[];
      leaders: Row<"chapter_leaders">[];
      audit: Row<"audit_log">[];
    };
  });

export const getPaymentsPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator((input: { chapter?: string }) => chapterFilter.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { desc, eq, inArray, s, toWire } = await helpers();
    const { db, user } = context;
    const scope = await managedScope(db, user.id, data.chapter);
    const memberships = await db
      .select()
      .from(s.chapterMemberships)
      .where(scope === null ? undefined : scope.length ? inArray(s.chapterMemberships.chapter_id, scope) : eq(s.chapterMemberships.id, ""))
      .orderBy(desc(s.chapterMemberships.started_at));
    const ids = memberships.map((m) => m.id);
    const perm = await import("@/server/permissions");
    // Payment records are visible to administrators only.
    const admin = await perm.isAdmin(db, user.id);
    const payments =
      admin && ids.length
        ? await db.select().from(s.paymentRecords).where(inArray(s.paymentRecords.membership_id, ids)).orderBy(desc(s.paymentRecords.paid_on))
        : [];
    return toWire({ memberships, payments }) as unknown as {
      memberships: Row<"chapter_memberships">[];
      payments: Row<"payment_records">[];
    };
  });

export const getPartnersPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator((input: { chapter?: string }) => chapterFilter.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { and, desc, eq, inArray, s, toWire } = await helpers();
    const { db, user } = context;
    const scope = await managedScope(db, user.id, data.chapter);
    const none = scope !== null && scope.length === 0;
    const periods = none
      ? []
      : await db
          .select()
          .from(s.partnerPeriods)
          .where(scope === null ? undefined : inArray(s.partnerPeriods.chapter_id, scope))
          .orderBy(desc(s.partnerPeriods.starts_on));
    const pairings = none
      ? []
      : await db
          .select()
          .from(s.partnerPairings)
          .where(scope === null ? undefined : inArray(s.partnerPairings.chapter_id, scope))
          .orderBy(desc(s.partnerPairings.started_at));
    const pairingIds = pairings.map((p) => p.id);
    const pairingMembers = pairingIds.length
      ? await db.select().from(s.partnerPairingMembers).where(inArray(s.partnerPairingMembers.pairing_id, pairingIds))
      : [];
    const memberships = none
      ? []
      : await db
          .select()
          .from(s.chapterMemberships)
          .where(
            and(
              eq(s.chapterMemberships.status, "active"),
              scope === null ? undefined : inArray(s.chapterMemberships.chapter_id, scope),
            ),
          );
    return toWire({ periods, pairings, pairingMembers, memberships }) as unknown as {
      periods: Row<"partner_periods">[];
      pairings: Row<"partner_pairings">[];
      pairingMembers: Row<"partner_pairing_members">[];
      memberships: Row<"chapter_memberships">[];
    };
  });

export const getChapterLeaders = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { inArray, s, toWire } = await helpers();
    const scope = await managedScope(context.db, context.user.id);
    const rows =
      scope !== null && !scope.length
        ? []
        : await context.db.select().from(s.chapterLeaders).where(scope === null ? undefined : inArray(s.chapterLeaders.chapter_id, scope));
    return toWire(rows) as unknown as Row<"chapter_leaders">[];
  });

export type ChapterRosterMember = {
  membership_id: string;
  chapter_id: string;
  user_id: string;
  status: "active" | "paused";
  full_name: string | null;
  email: string | null;
  /** The seat they hold in this chapter; "Admin" for an administrator using the Admin seat. */
  industry_name: string | null;
  admin_seat: boolean;
};
export type ChapterOpenSeat = { chapter_id: string; industry_id: string; industry_name: string };

/** Chapters screen: who is in each chapter, which industry seats are open, and who already holds a seat anywhere. */
export const getChapterRosters = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { and, asc, eq, inArray, ne, s } = await helpers();
    const { db, user } = context;
    const scope = await managedScope(db, user.id);
    if (scope !== null && !scope.length) return { members: [] as ChapterRosterMember[], openSeats: [] as ChapterOpenSeat[], seatHolders: [] as string[], adminIds: [] as string[] };
    const memberRows = await db
      .select({
        membership_id: s.chapterMemberships.id,
        chapter_id: s.chapterMemberships.chapter_id,
        user_id: s.chapterMemberships.user_id,
        status: s.chapterMemberships.status,
        full_name: s.profiles.full_name,
        email: s.profiles.email,
        industry_name: s.industries.name,
        proxy_for: s.chapterMemberships.proxy_for,
      })
      .from(s.chapterMemberships)
      .leftJoin(s.profiles, eq(s.profiles.id, s.chapterMemberships.user_id))
      .leftJoin(
        s.industrySeats,
        and(eq(s.industrySeats.member_id, s.chapterMemberships.user_id), eq(s.industrySeats.chapter_id, s.chapterMemberships.chapter_id)),
      )
      .leftJoin(s.industries, eq(s.industries.id, s.industrySeats.industry_id))
      .where(and(ne(s.chapterMemberships.status, "ended"), scope === null ? undefined : inArray(s.chapterMemberships.chapter_id, scope)))
      .orderBy(asc(s.profiles.full_name), asc(s.chapterMemberships.started_at), asc(s.chapterMemberships.id));
    const seatRows = await db
      .select({ chapter_id: s.industrySeats.chapter_id, industry_id: s.industrySeats.industry_id, industry_name: s.industries.name })
      .from(s.industrySeats)
      .innerJoin(s.industries, eq(s.industries.id, s.industrySeats.industry_id))
      .where(and(eq(s.industrySeats.status, "open"), scope === null ? undefined : inArray(s.industrySeats.chapter_id, scope)))
      .orderBy(asc(s.industries.name));
    const holders = await db
      .select({ member_id: s.industrySeats.member_id })
      .from(s.industrySeats)
      .where(eq(s.industrySeats.status, "occupied"));
    const allAdmins = (await db.select({ user_id: s.userRoles.user_id }).from(s.userRoles).where(eq(s.userRoles.role, "epn_admin"))).map((r) => r.user_id);
    // Administrators can join several chapters. Only administrators get the full list of them.
    const adminIds = scope === null ? allAdmins : [];
    const members: ChapterRosterMember[] = memberRows.map(({ proxy_for, ...m }) => {
      const admin_seat = !m.industry_name && !proxy_for && allAdmins.includes(m.user_id);
      return { ...m, status: m.status as ChapterRosterMember["status"], admin_seat, industry_name: admin_seat ? "Admin" : m.industry_name };
    });
    let seatHolders = holders.map((h) => h.member_id).filter((id): id is string => !!id);
    if (scope !== null) {
      // Leaders only learn about people they can already see: themselves and members of chapters they lead.
      const visible = new Set([user.id, ...(await db
        .select({ user_id: s.chapterMemberships.user_id })
        .from(s.chapterMemberships)
        .where(inArray(s.chapterMemberships.chapter_id, scope))).map((r) => r.user_id)]);
      seatHolders = seatHolders.filter((id) => visible.has(id));
    }
    return { members, openSeats: seatRows as ChapterOpenSeat[], seatHolders, adminIds };
  });

export const getChapterMembershipSummary = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { inArray, s, toWire } = await helpers();
    const scope = await managedScope(context.db, context.user.id);
    const rows =
      scope !== null && !scope.length
        ? []
        : await context.db
            .select({ user_id: s.chapterMemberships.user_id, chapter_id: s.chapterMemberships.chapter_id, status: s.chapterMemberships.status })
            .from(s.chapterMemberships)
            .where(scope === null ? undefined : inArray(s.chapterMemberships.chapter_id, scope));
    return toWire(rows) as unknown as Pick<Row<"chapter_memberships">, "user_id" | "chapter_id" | "status">[];
  });

export const getEngagementPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator((input: { chapter?: string }) => chapterFilter.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { and, desc, eq, inArray, s, toWire } = await helpers();
    const { adminEngagement } = await import("@/server/actions");
    const { db, user } = context;
    const scope = await managedScope(db, user.id, data.chapter);
    const chapterIds = scope ?? (await db.select({ id: s.chapters.id }).from(s.chapters)).map((c) => c.id);
    const engagement = (await Promise.all(chapterIds.map((id) => adminEngagement(db, user.id, { _chapter: id })))).flat();
    const none = chapterIds.length === 0;
    const settingsRows = await db.select({ value: s.appSettings.value }).from(s.appSettings).where(eq(s.appSettings.key, "follow_up_thresholds"));
    const [events, memberships, followups] = none
      ? [[], [], []]
      : await Promise.all([
          db.select().from(s.events).where(inArray(s.events.chapter_id, chapterIds)).orderBy(desc(s.events.starts_at)),
          db
            .select()
            .from(s.chapterMemberships)
            .where(and(eq(s.chapterMemberships.status, "active"), inArray(s.chapterMemberships.chapter_id, chapterIds))),
          db.select().from(s.followUpNotes).where(inArray(s.followUpNotes.chapter_id, chapterIds)).orderBy(desc(s.followUpNotes.note_date)),
        ]);
    const eventIds = events.map((e) => e.id);
    const [rsvps, attendance] = eventIds.length
      ? await Promise.all([
          db.select().from(s.eventRsvps).where(inArray(s.eventRsvps.event_id, eventIds)),
          db.select().from(s.eventAttendance).where(inArray(s.eventAttendance.event_id, eventIds)),
        ])
      : [[], []];
    const settings = settingsRows[0] ?? null;
    return toWire({ engagement, events, memberships, settings, followups, rsvps, attendance }) as unknown as {
      engagement: import("@/server/actions").EngagementRow[];
      events: Row<"events">[];
      memberships: Row<"chapter_memberships">[];
      settings: { value: Row<"app_settings">["value"] } | null;
      followups: Row<"follow_up_notes">[];
      rsvps: Row<"event_rsvps">[];
      attendance: Row<"event_attendance">[];
    };
  });

export const getStandardsPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { asc, desc, inArray, s, perm, toWire } = await helpers();
    const { db, user } = context;
    await perm.assertAdmin(db, user.id);
    const [documents, acceptances, reports, memberships] = await Promise.all([
      db.select().from(s.standardsDocuments).orderBy(asc(s.standardsDocuments.kind), desc(s.standardsDocuments.version)),
      db.select().from(s.standardsAcceptances).orderBy(desc(s.standardsAcceptances.accepted_at)),
      db.select().from(s.reports).orderBy(desc(s.reports.created_at)),
      db.select().from(s.chapterMemberships).orderBy(desc(s.chapterMemberships.started_at)),
    ]);
    const messageIds = reports.filter((r) => r.target_type === "message" && r.target_id).map((r) => r.target_id!);
    const messages = messageIds.length
      ? await db
          .select({ id: s.messages.id, body: s.messages.body, author_id: s.messages.author_id, deleted_at: s.messages.deleted_at })
          .from(s.messages)
          .where(inArray(s.messages.id, messageIds))
      : [];
    return toWire({ documents, acceptances, reports, memberships, messages }) as unknown as {
      documents: Row<"standards_documents">[];
      acceptances: Row<"standards_acceptances">[];
      reports: Row<"reports">[];
      memberships: Row<"chapter_memberships">[];
      messages: Pick<Row<"messages">, "id" | "body" | "author_id" | "deleted_at">[];
    };
  });

export const getMembersPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator((input: { chapter?: string }) => chapterFilter.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { and, desc, eq, inArray, s, toWire } = await helpers();
    const { db, user } = context;
    const scope = await managedScope(db, user.id, data.chapter);
    const visible = await managedScope(db, user.id);
    const none = scope !== null && !scope.length;
    const [memberships, seats, leaders] = none
      ? [[], [], []]
      : await Promise.all([
          db
            .select()
            .from(s.chapterMemberships)
            .where(scope === null ? undefined : inArray(s.chapterMemberships.chapter_id, scope))
            .orderBy(desc(s.chapterMemberships.started_at)),
          db.select().from(s.industrySeats).where(visible === null ? undefined : inArray(s.industrySeats.chapter_id, visible)),
          db.select().from(s.chapterLeaders).where(visible === null ? undefined : inArray(s.chapterLeaders.chapter_id, visible)),
        ]);
    // Which of the people listed are administrators, who can use the Admin seat.
    const listed = [...new Set(memberships.map((m) => m.user_id))];
    const adminIds = listed.length
      ? (await db
          .select({ user_id: s.userRoles.user_id })
          .from(s.userRoles)
          .where(and(eq(s.userRoles.role, "epn_admin"), inArray(s.userRoles.user_id, listed)))).map((r) => r.user_id)
      : [];
    return toWire({ memberships, seats, leaders, adminIds }) as unknown as {
      adminIds: string[];
      memberships: Row<"chapter_memberships">[];
      seats: Row<"industry_seats">[];
      leaders: Row<"chapter_leaders">[];
    };
  });

export const getSeatsPage = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator((input: { chapter?: string }) => chapterFilter.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { asc, desc, eq, inArray, s, toWire } = await helpers();
    const { db, user } = context;
    const scope = await managedScope(db, user.id, data.chapter);
    const visible = await managedScope(db, user.id);
    const seats =
      scope !== null && !scope.length
        ? []
        : await db
            .select()
            .from(s.industrySeats)
            .where(scope === null ? undefined : inArray(s.industrySeats.chapter_id, scope))
            .orderBy(asc(s.industrySeats.chapter_id));
    const applications =
      visible !== null && !visible.length
        ? []
        : await db
            .select({
              id: s.applications.id,
              full_name: s.applications.full_name,
              chapter_id: s.applications.chapter_id,
              industry_id: s.applications.industry_id,
              status: s.applications.status,
            })
            .from(s.applications)
            .where(visible === null ? undefined : inArray(s.applications.chapter_id, visible))
            .orderBy(desc(s.applications.created_at));
    const waitRows =
      visible !== null && !visible.length
        ? []
        : await db
            .select({ w: s.seatWaitlist, full_name: s.applications.full_name, email: s.applications.email })
            .from(s.seatWaitlist)
            .innerJoin(s.applications, eq(s.applications.id, s.seatWaitlist.application_id))
            .where(visible === null ? undefined : inArray(s.seatWaitlist.chapter_id, visible))
            .orderBy(asc(s.seatWaitlist.position));
    const waitlist = waitRows.map((r) => ({ ...r.w, applications: { full_name: r.full_name, email: r.email } }));
    return toWire({ seats, applications, waitlist }) as unknown as {
      seats: Row<"industry_seats">[];
      applications: Pick<Row<"applications">, "id" | "full_name" | "chapter_id" | "industry_id" | "status">[];
      waitlist: (Row<"seat_waitlist"> & { applications: { full_name: string; email: string } | null })[];
    };
  });
