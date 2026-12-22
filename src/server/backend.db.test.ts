import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import mysql from "mysql2/promise";

const url = process.env["TEST_DATABASE_URL"];
if (!url) throw new Error("Set TEST_DATABASE_URL to an empty test database");
process.env["DATABASE_URL"] = url;

const { getDb, closeDb } = await import("./db");
const { runMigrations } = await import("./db/migrate");
const s = await import("./db/schema");
const { createAccount } = await import("./accounts");
const { createMemberAccountCore, checkImportEmailsCore, inviteAdminCore } = await import("./members");
const act = await import("./actions");
const { hashPassword, verifyPassword } = await import("./auth/password");

const db = getDb();
let chapterA: string;
let chapterB: string;
let banking: string;
let dental: string;
let admin: string;

async function resetDatabase() {
  const conn = await mysql.createConnection({ uri: url! });
  const [rows] = await conn.query("SHOW TABLES");
  await conn.query("SET FOREIGN_KEY_CHECKS=0");
  for (const r of rows as Record<string, string>[]) await conn.query(`DROP TABLE \`${Object.values(r)[0]}\``);
  await conn.query("SET FOREIGN_KEY_CHECKS=1");
  await conn.end();
}

async function seatOf(chapter: string, industry: string) {
  const [seat] = await db
    .select()
    .from(s.industrySeats)
    .where(and(eq(s.industrySeats.chapter_id, chapter), eq(s.industrySeats.industry_id, industry)));
  return seat!;
}

async function makeLeader(chapter: string, email: string) {
  const id = await createAccount(db, { email, fullName: email, password: "password123" });
  const industry = (await db.select().from(s.industries).where(eq(s.industries.name, "Dental")))[0]!.id;
  await db.transaction((tx) => act.adminAssignMember(tx, admin, { _user: id, _chapter: chapter, _industry: industry }));
  await db.transaction((tx) => act.adminSetRole(tx, admin, { _user: id, _role: "chapter_leader", _assign: true, _chapter: chapter }));
  return id;
}

beforeAll(async () => {
  await resetDatabase();
  await runMigrations(url);
  admin = await createAccount(db, { email: "success@entrepreneurpowernetwork.com", fullName: "Founder", password: "password123" });
  chapterA = (await db.select().from(s.chapters))[0]!.id;
  chapterB = await db.transaction((tx) =>
    act.saveChapter(tx, admin, {
      _id: null, _name: "McAllen", _area: null, _status: "open", _schedule: null, _location: null,
      _timezone: "America/Chicago", _capacity: 30, _price_cents: null, _billing_period: null,
    }),
  );
  banking = (await db.select().from(s.industries).where(eq(s.industries.name, "Banking")))[0]!.id;
  dental = (await db.select().from(s.industries).where(eq(s.industries.name, "Dental")))[0]!.id;
});

afterAll(async () => {
  await closeDb();
});

describe("setup", () => {
  it("seeds 30 industries and gives each new chapter a full seat map and chat", async () => {
    const seatsB = await db.select().from(s.industrySeats).where(eq(s.industrySeats.chapter_id, chapterB));
    expect(seatsB).toHaveLength(30);
    const chats = await db.select().from(s.conversations).where(eq(s.conversations.chapter_id, chapterB));
    expect(chats).toHaveLength(1);
  });
  it("rejects a time zone it does not recognize and keeps the saved one", async () => {
    const save = (_timezone: string) =>
      db.transaction((tx) =>
        act.saveChapter(tx, admin, {
          _id: chapterB, _name: "McAllen", _area: null, _status: "open", _schedule: null, _location: null,
          _timezone, _capacity: 30, _price_cents: null, _billing_period: null,
        }),
      );
    await expect(save("Central")).rejects.toThrow("Choose a time zone from the list");
    const zone = async () => (await db.select().from(s.chapters).where(eq(s.chapters.id, chapterB)))[0]!.timezone;
    expect(await zone()).toBe("America/Chicago");
    await save("America/Denver");
    expect(await zone()).toBe("America/Denver");
    await save("America/Chicago");
  });
  it("makes the founder email an administrator and other sign-ups applicants", async () => {
    const roles = await db.select().from(s.userRoles).where(eq(s.userRoles.user_id, admin));
    expect(roles.map((r) => r.role).sort()).toEqual(["epn_admin", "member"]);
    const other = await createAccount(db, { email: "someone@example.com", fullName: "Someone", password: "password123" });
    const otherRoles = await db.select().from(s.userRoles).where(eq(s.userRoles.user_id, other));
    expect(otherRoles.map((r) => r.role)).toEqual(["applicant"]);
  });
  it("rejects a second account with the same email in any letter case", async () => {
    await expect(createAccount(db, { email: "SOMEONE@example.com", fullName: "x", password: "password123" })).rejects.toThrow("already exists");
  });
});

describe("passwords", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("wrong horse", hash)).toBe(false);
    expect(hash).not.toContain("correct horse");
  });
});

describe("member creation seat protections", () => {
  it("requires the new industry name", async () => {
    await expect(
      createMemberAccountCore(db, admin, { email: "a1@example.com", fullName: "A1", chapterId: chapterA, industryId: "", newIndustryName: "   " }),
    ).rejects.toThrow("New industry name is required");
  });

  it("creates the member, occupies the seat, and leaves no applicant role", async () => {
    const { userId } = await createMemberAccountCore(db, admin, {
      email: "banker@example.com", fullName: "Bea Banker", chapterId: chapterA, industryId: banking, businessName: "Bea's Bank",
    });
    const seat = await seatOf(chapterA, banking);
    expect(seat.status).toBe("occupied");
    expect(seat.member_id).toBe(userId);
    const roles = (await db.select().from(s.userRoles).where(eq(s.userRoles.user_id, userId))).map((r) => r.role);
    expect(roles).toEqual(["member"]);
    const [profile] = await db.select().from(s.profiles).where(eq(s.profiles.id, userId));
    expect(profile!.business_name).toBe("Bea's Bank");
    const [u] = await db.select().from(s.users).where(eq(s.users.id, userId));
    expect(u!.must_reset_password).toBe(true);
  });

  it("does not create an account when the seat is already occupied", async () => {
    await expect(
      createMemberAccountCore(db, admin, { email: "banker2@example.com", fullName: "B2", chapterId: chapterA, industryId: banking }),
    ).rejects.toThrow(/occupied/);
    const rows = await db.select().from(s.users).where(eq(s.users.email, "banker2@example.com"));
    expect(rows).toHaveLength(0);
  });

  it("reuses an existing industry when an admin types its name with different spacing or case", async () => {
    const { userId } = await createMemberAccountCore(db, admin, {
      email: "banker3@example.com", fullName: "B3", chapterId: chapterB, industryId: "", newIndustryName: "  BANKING  ",
    });
    const seat = await seatOf(chapterB, banking);
    expect(seat.member_id).toBe(userId);
    const names = await db.select().from(s.industries).where(sql`lower(${s.industries.name}) = 'banking'`);
    expect(names).toHaveLength(1);
  });

  it("does not let a chapter leader add an industry or manage another chapter", async () => {
    const leader = await makeLeader(chapterA, "leader-a@example.com");
    await expect(
      createMemberAccountCore(db, leader, { email: "x1@example.com", fullName: "X1", chapterId: chapterA, industryId: "", newIndustryName: "Brand New" }),
    ).rejects.toThrow("EPN Administrator access required to add an industry");
    await expect(
      createMemberAccountCore(db, leader, { email: "x2@example.com", fullName: "X2", chapterId: chapterB, industryId: dental }),
    ).rejects.toThrow("You do not manage this chapter");
  });
});

describe("import email checks", () => {
  it("tells a leader only about people in chapters they lead", async () => {
    const [leader] = await db.select().from(s.users).where(eq(s.users.email, "leader-a@example.com"));
    const found = await checkImportEmailsCore(db, leader!.id, {
      emails: ["banker@example.com", "banker3@example.com", "nobody@example.com"],
      chapterIds: [chapterA],
    });
    expect(found).toEqual(["banker@example.com"]);
  });
  it("tells an admin about every existing account", async () => {
    const found = await checkImportEmailsCore(db, admin, { emails: ["BANKER3@example.com", "nobody@example.com"], chapterIds: [chapterB] });
    expect(found).toEqual(["banker3@example.com"]);
  });
});

describe("applications", () => {
  let applicant: string;
  let applicationId: string;
  beforeEach(async () => {
    const email = `app-${crypto.randomUUID()}@example.com`;
    applicant = await createAccount(db, { email, fullName: "App", password: "password123" });
    applicationId = await db.transaction((tx) =>
      act.submitApplication(tx, applicant, {
        full_name: "App", email, phone: null, business_name: "Biz", website: null, industry_id: null,
        industry_other: `Beekeeping ${applicant.slice(0, 6)}`, city: null, years_in_business: 3, owns_business: true,
        chapter_id: chapterB, wants: null, contributes: null, referred_by: null,
        confirm_active_owner: true, confirm_not_mlm: true, confirm_confidential: true, confirm_standards: true,
      }),
    );
  });

  it("requires every confirmation", async () => {
    await expect(
      db.transaction((tx) =>
        act.submitApplication(tx, applicant, {
          full_name: "App", email: "e@example.com", phone: null, business_name: "Biz", website: null, industry_id: banking,
          industry_other: null, city: null, years_in_business: null, owns_business: true, chapter_id: chapterA, wants: null,
          contributes: null, referred_by: null, confirm_active_owner: true, confirm_not_mlm: false, confirm_confidential: true, confirm_standards: true,
        }),
      ),
    ).rejects.toThrow("All application confirmations are required");
  });

  it("blocks a leader from another chapter", async () => {
    const [leader] = await db.select().from(s.users).where(eq(s.users.email, "leader-a@example.com"));
    await expect(
      db.transaction((tx) => act.reviewApplication(tx, leader!.id, { _application: applicationId, _decision: "declined" })),
    ).rejects.toThrow("You do not manage this chapter");
  });

  it("lets an admin approve a new industry: adds it, seats the member, and logs it", async () => {
    await db.transaction((tx) => act.reviewApplication(tx, admin, { _application: applicationId, _decision: "approved" }));
    const [app] = await db.select().from(s.applications).where(eq(s.applications.id, applicationId));
    expect(app!.status).toBe("approved");
    const seat = await seatOf(chapterB, app!.industry_id!);
    expect(seat.member_id).toBe(applicant);
    const logs = await db.select().from(s.auditLog).where(eq(s.auditLog.target_id, applicationId));
    expect(logs.map((l) => l.action)).toContain("application_approved");
    await expect(
      db.transaction((tx) => act.reviewApplication(tx, admin, { _application: applicationId, _decision: "declined" })),
    ).rejects.toThrow("final decision");
  });

  it("requires a note when asking for more information", async () => {
    await expect(
      db.transaction((tx) => act.reviewApplication(tx, admin, { _application: applicationId, _decision: "more_info", _note: " " })),
    ).rejects.toThrow("Explain what information is needed");
  });
});

describe("chapter comments", () => {
  it("lets members manage their own comments at home and only add comments elsewhere", async () => {
    const cc = await import("./chapter-comments");
    const join = async (email: string, chapterId: string) =>
      (await createMemberAccountCore(db, admin, { email, fullName: email, chapterId, industryId: "", newIndustryName: `Industry ${email}` })).userId;
    const ann = await join("ann-c@example.com", chapterA);
    const abe = await join("abe-c@example.com", chapterA);
    const bob = await join("bob-c@example.com", chapterB);
    const leader = (await db.select().from(s.users).where(eq(s.users.email, "leader-a@example.com")))[0]!.id;
    const view = async (uid: string, chapterId: string, id: string) =>
      (await cc.getChapterComments(db, uid, { chapterId })).comments.find((c) => c.id === id);

    // Own chapter: add, edit, delete your own; not a neighbor's.
    const home = await cc.addChapterComment(db, ann, { chapterId: chapterA, body: " Hello " });
    await cc.editChapterComment(db, ann, { id: home, body: "Hello all" });
    expect(await view(ann, chapterA, home)).toMatchObject({ body: "Hello all", mine: true, can_edit: true, can_delete: true, visiting_from: null });
    expect((await view(ann, chapterA, home))!.edited_at).not.toBeNull();
    expect(await view(abe, chapterA, home)).toMatchObject({ mine: false, can_edit: false, can_delete: false });
    await expect(cc.editChapterComment(db, abe, { id: home, body: "x" })).rejects.toThrow("your own comments");
    await expect(cc.deleteChapterComment(db, abe, { id: home })).rejects.toThrow("your own comments");

    // Another chapter: read and add only.
    expect(await view(bob, chapterA, home)).toMatchObject({ can_edit: false, can_delete: false });
    const visit = await cc.addChapterComment(db, bob, { chapterId: chapterA, body: "Hi from McAllen" });
    expect(await view(bob, chapterA, visit)).toMatchObject({ mine: true, can_edit: false, can_delete: false, visiting_from: "McAllen" });
    await expect(cc.editChapterComment(db, bob, { id: visit, body: "x" })).rejects.toThrow("in your own chapter");
    await expect(cc.deleteChapterComment(db, bob, { id: visit })).rejects.toThrow("in your own chapter");

    // A leader can remove any comment in their chapter, but not rewrite it or reach another chapter.
    const away = await cc.addChapterComment(db, bob, { chapterId: chapterB, body: "Home" });
    await expect(cc.editChapterComment(db, leader, { id: visit, body: "x" })).rejects.toThrow("your own comments");
    await expect(cc.deleteChapterComment(db, leader, { id: away })).rejects.toThrow("your own comments");
    await cc.deleteChapterComment(db, leader, { id: visit });
    expect(await db.select().from(s.auditLog).where(eq(s.auditLog.target_id, visit))).toHaveLength(1);
    await cc.deleteChapterComment(db, admin, { id: away });
    await cc.deleteChapterComment(db, ann, { id: home });
    expect((await cc.getChapterComments(db, ann, {})).comments).toHaveLength(0);
    expect((await cc.getChapterComments(db, ann, {})).chapter!.id).toBe(chapterA);
    await expect(cc.addChapterComment(db, ann, { chapterId: chapterA, body: "   " })).rejects.toThrow("Write a comment");
  });

  it("keeps out applicants, and paused members can read but not comment", async () => {
    const cc = await import("./chapter-comments");
    const outsider = await createAccount(db, { email: "outsider-c@example.com", fullName: "Out", password: "password123" });
    await expect(cc.getChapterComments(db, outsider, { chapterId: chapterA })).rejects.toThrow("approved members");
    await expect(cc.addChapterComment(db, outsider, { chapterId: chapterA, body: "x" })).rejects.toThrow("approved members");
    const [abe] = await db.select().from(s.users).where(eq(s.users.email, "abe-c@example.com"));
    await db.update(s.chapterMemberships).set({ status: "paused" }).where(eq(s.chapterMemberships.user_id, abe!.id));
    expect((await cc.getChapterComments(db, abe!.id, { chapterId: chapterA })).canComment).toBe(false);
    await expect(cc.addChapterComment(db, abe!.id, { chapterId: chapterA, body: "x" })).rejects.toThrow("active chapter membership");
  });
});

describe("roles and removal", () => {
  it("never removes the last administrator", async () => {
    await expect(
      db.transaction((tx) => act.adminSetRole(tx, admin, { _user: admin, _role: "epn_admin", _assign: false })),
    ).rejects.toThrow("The last EPN Administrator cannot be removed");
  });

  it("does not let a chapter leader assign a seat to themselves", async () => {
    const [leader] = await db.select().from(s.users).where(eq(s.users.email, "leader-a@example.com"));
    await expect(
      db.transaction((tx) => act.adminAssignMember(tx, leader!.id, { _user: leader!.id, _chapter: chapterA, _industry: banking })),
    ).rejects.toThrow("yourself");
  });

  it("removing a member frees the seat, ends the membership, and marks them former", async () => {
    const [banker] = await db.select().from(s.users).where(eq(s.users.email, "banker@example.com"));
    const [m] = await db
      .select()
      .from(s.chapterMemberships)
      .where(and(eq(s.chapterMemberships.user_id, banker!.id), eq(s.chapterMemberships.status, "active")));
    await db.transaction((tx) => act.adminRemoveMember(tx, admin, { _membership: m!.id, _reason: "Moved away" }));
    expect((await seatOf(chapterA, banking)).status).toBe("open");
    const [after] = await db.select().from(s.chapterMemberships).where(eq(s.chapterMemberships.id, m!.id));
    expect(after!.status).toBe("ended");
    const [p] = await db.select().from(s.profiles).where(eq(s.profiles.id, banker!.id));
    expect(p!.is_former_member).toBe(true);
    // ...and the seat can be filled again
    await createMemberAccountCore(db, admin, { email: "banker4@example.com", fullName: "B4", chapterId: chapterA, industryId: banking });
    expect((await seatOf(chapterA, banking)).status).toBe("occupied");
  });

  it("adds a proxy without a seat, then turns them into a seated member", async () => {
    const { userId: member } = await createMemberAccountCore(db, admin, { email: "dentist-p@example.com", fullName: "Dee", chapterId: chapterB, industryId: dental });
    const { userId: proxy } = await createMemberAccountCore(db, admin, { email: "proxy@example.com", fullName: "Pat", chapterId: chapterB, industryId: "", proxyFor: member });
    const [pm] = await db.select().from(s.chapterMemberships).where(eq(s.chapterMemberships.user_id, proxy));
    expect(pm!.proxy_for).toBe(member);
    expect((await db.select().from(s.industrySeats).where(eq(s.industrySeats.member_id, proxy))).filter((x) => x.status === "occupied")).toHaveLength(0);
    // A proxy for a proxy, or a proxy in another chapter, is refused
    await expect(createMemberAccountCore(db, admin, { email: "p2@example.com", fullName: "P2", chapterId: chapterB, industryId: "", proxyFor: proxy })).rejects.toThrow("proxy too");
    await expect(createMemberAccountCore(db, admin, { email: "p3@example.com", fullName: "P3", chapterId: chapterA, industryId: "", proxyFor: member })).rejects.toThrow("current member");
    await expect(db.transaction((tx) => act.adminChangeMemberIndustry(tx, admin, { _membership: pm!.id, _industry: banking }))).rejects.toThrow("proxy");
    // The member they stand in for cannot become a proxy while someone proxies for them
    const [mm] = await db.select().from(s.chapterMemberships).where(eq(s.chapterMemberships.user_id, member));
    await expect(db.transaction((tx) => act.adminSetMemberProxy(tx, admin, { _membership: mm!.id, _proxy_for: proxy, _industry: null }))).rejects.toThrow();
    // Make the proxy a full member with an open seat
    const [open] = await db.select().from(s.industrySeats).where(and(eq(s.industrySeats.chapter_id, chapterB), eq(s.industrySeats.status, "open"))).limit(1);
    await db.transaction((tx) => act.adminSetMemberProxy(tx, admin, { _membership: pm!.id, _proxy_for: null, _industry: open!.industry_id }));
    expect((await seatOf(chapterB, open!.industry_id)).member_id).toBe(proxy);
    const [after] = await db.select().from(s.chapterMemberships).where(eq(s.chapterMemberships.id, pm!.id));
    expect(after!.proxy_for).toBeNull();
    // ...and back to a proxy, which releases the seat
    await db.transaction((tx) => act.adminSetMemberProxy(tx, admin, { _membership: pm!.id, _proxy_for: member, _industry: null }));
    expect((await seatOf(chapterB, open!.industry_id)).status).toBe("open");
  });

  it("lets an admin add another admin, who cannot remove themselves or the main account", async () => {
    const result = await inviteAdminCore(db, admin, { fullName: "Second Admin", email: "Admin2@Example.com" });
    expect(result.created).toBe(true);
    const [second] = await db.select().from(s.users).where(eq(s.users.email, "admin2@example.com"));
    expect(await (await import("./permissions")).isAdmin(db, second!.id)).toBe(true);
    await expect(db.transaction((tx) => act.adminSetRole(tx, second!.id, { _user: admin, _role: "epn_admin", _assign: false }))).rejects.toThrow("permanent");
    await expect(db.transaction((tx) => act.adminSetRole(tx, second!.id, { _user: second!.id, _role: "epn_admin", _assign: false }))).rejects.toThrow("your own");
    await db.transaction((tx) => act.adminSetRole(tx, admin, { _user: second!.id, _role: "epn_admin", _assign: false }));
    expect(await (await import("./permissions")).isAdmin(db, second!.id)).toBe(false);
    await expect(inviteAdminCore(db, second!.id, { fullName: "X", email: "x9@example.com" })).rejects.toThrow("Administrator access");
  });

  it("lets an admin join, move between, and leave chapters without losing admin rights", async () => {
    const openIn = async (chapter: string) =>
      (await db.select().from(s.industrySeats).where(and(eq(s.industrySeats.chapter_id, chapter), eq(s.industrySeats.status, "open"))).limit(1))[0]!;
    const roles = async (id: string) => (await db.select().from(s.userRoles).where(eq(s.userRoles.user_id, id))).map((r) => r.role);

    // Themselves
    const seatA = await openIn(chapterA);
    const first = await db.transaction((tx) => act.adminAssignOpenMember(tx, admin, { _user: admin, _chapter: chapterA, _industry: seatA.industry_id }));
    expect(await seatOf(chapterA, seatA.industry_id)).toMatchObject({ status: "occupied", member_id: admin });
    const seatB = await openIn(chapterB);
    const moved = await db.transaction((tx) => act.adminMoveMember(tx, admin, { _membership: first, _to_chapter: chapterB, _to_industry: seatB.industry_id }));
    expect((await seatOf(chapterA, seatA.industry_id)).status).toBe("open");
    expect(await seatOf(chapterB, seatB.industry_id)).toMatchObject({ status: "occupied", member_id: admin });
    await db.transaction((tx) => act.adminRemoveMember(tx, admin, { _membership: moved, _reason: "Stepping back" }));
    expect((await seatOf(chapterB, seatB.industry_id)).status).toBe("open");
    expect(await roles(admin)).toContain("epn_admin");
    const [p] = await db.select().from(s.profiles).where(eq(s.profiles.id, admin));
    expect(p!.is_former_member).toBe(false);

    // Another admin; a chapter leader cannot take them out
    await inviteAdminCore(db, admin, { fullName: "Joining Admin", email: "joining-admin@example.com" });
    const [other] = await db.select().from(s.users).where(eq(s.users.email, "joining-admin@example.com"));
    const m = await db.transaction((tx) => act.adminAssignOpenMember(tx, admin, { _user: other!.id, _chapter: chapterA, _industry: seatA.industry_id }));
    const [leader] = await db.select().from(s.users).where(eq(s.users.email, "leader-a@example.com"));
    await expect(db.transaction((tx) => act.adminRemoveMember(tx, leader!.id, { _membership: m, _reason: "x" }))).rejects.toThrow("Only an EPN Administrator");
    await db.transaction((tx) => act.adminRemoveMember(tx, admin, { _membership: m, _reason: "Done" }));
    expect(await roles(other!.id)).toContain("epn_admin");
  });

  it("adds someone who already has an account, but only for admins and only into one chapter", async () => {
    const open = await db.select().from(s.industrySeats).where(and(eq(s.industrySeats.chapter_id, chapterB), eq(s.industrySeats.status, "open"))).limit(2);
    const add = (uid: string, email: string, chapterId: string, seat: number) =>
      createMemberAccountCore(db, uid, { email, fullName: "Someone", chapterId, industryId: open[seat]!.industry_id });
    const [leader] = await db.select().from(s.users).where(eq(s.users.email, "leader-a@example.com"));
    const [me] = await db.select().from(s.users).where(eq(s.users.id, admin));
    const [openA] = await db.select().from(s.industrySeats).where(and(eq(s.industrySeats.chapter_id, chapterA), eq(s.industrySeats.status, "open"))).limit(1);
    await expect(
      createMemberAccountCore(db, leader!.id, { email: me!.email, fullName: "Someone", chapterId: chapterA, industryId: openA!.industry_id }),
    ).rejects.toThrow("already exists");
    expect(await add(admin, me!.email.toUpperCase(), chapterB, 0)).toMatchObject({ userId: admin, existing: true, emailSent: false });
    expect(await seatOf(chapterB, open[0]!.industry_id)).toMatchObject({ status: "occupied", member_id: admin });
    await expect(add(admin, me!.email, chapterB, 1)).rejects.toThrow("already a member of McAllen");
    const [m] = await db.select().from(s.chapterMemberships).where(and(eq(s.chapterMemberships.user_id, admin), eq(s.chapterMemberships.status, "active")));
    await db.transaction((tx) => act.adminRemoveMember(tx, admin, { _membership: m!.id, _reason: "Done" }));
  });

  it("lets admins belong to several chapters, but keeps members to one", async () => {
    const open = async (chapter: string) =>
      (await db.select().from(s.industrySeats).where(and(eq(s.industrySeats.chapter_id, chapter), eq(s.industrySeats.status, "open"))).limit(3)).map((r) => r.industry_id);
    const [a1, a2] = await open(chapterA);
    const [b1, b2, b3] = await open(chapterB);
    const join = (user: string, chapter: string, industry: string) =>
      db.transaction((tx) => act.adminAssignOpenMember(tx, admin, { _user: user, _chapter: chapter, _industry: industry }));
    const industryOf = async (id: string) => (await db.select().from(s.profiles).where(eq(s.profiles.id, id)))[0]!.industry_id;
    const inChat = async (user: string, chapter: string) => {
      const [row] = await db
        .select({ left_at: s.conversationParticipants.left_at })
        .from(s.conversationParticipants)
        .innerJoin(s.conversations, eq(s.conversations.id, s.conversationParticipants.conversation_id))
        .where(and(eq(s.conversations.chapter_id, chapter), eq(s.conversationParticipants.user_id, user)));
      return !!row && row.left_at === null;
    };

    await inviteAdminCore(db, admin, { fullName: "Multi Admin", email: "multi@example.com" });
    const multi = (await db.select().from(s.users).where(eq(s.users.email, "multi@example.com")))[0]!.id;
    const inA = await join(multi, chapterA, a1!);
    const { userId, existing } = await createMemberAccountCore(db, admin, { email: "multi@example.com", fullName: "x", chapterId: chapterB, industryId: b1! });
    expect([userId, existing]).toEqual([multi, true]);
    expect((await seatOf(chapterA, a1!)).member_id).toBe(multi);
    expect((await seatOf(chapterB, b1!)).member_id).toBe(multi);
    expect(await industryOf(multi)).toBe(a1);

    // One seat per chapter, no moving into a chapter they are already in, and no losing admin while in two
    await expect(join(multi, chapterB, b2!)).rejects.toThrow("already holds an industry seat");
    await expect(db.transaction((tx) => act.adminMoveMember(tx, admin, { _membership: inA, _to_chapter: chapterB, _to_industry: b2! }))).rejects.toThrow("already belong");
    const dropAdmin = () => db.transaction((tx) => act.adminSetRole(tx, admin, { _user: multi, _role: "epn_admin", _assign: false }));
    await expect(dropAdmin()).rejects.toThrow("several chapters");

    // Leaving one chapter keeps the other
    await db.transaction((tx) => act.adminRemoveMember(tx, admin, { _membership: inA, _reason: "Done" }));
    expect((await seatOf(chapterA, a1!)).status).toBe("open");
    expect((await seatOf(chapterB, b1!)).member_id).toBe(multi);
    expect([await inChat(multi, chapterA), await inChat(multi, chapterB)]).toEqual([false, true]);
    expect(await industryOf(multi)).toBe(b1);

    // Once they are a regular member, one chapter only, whichever way they are added
    await dropAdmin();
    await expect(join(multi, chapterA, a2!)).rejects.toThrow("already holds an industry seat");
    const { userId: member } = await createMemberAccountCore(db, admin, { email: "single@example.com", fullName: "Single", chapterId: chapterB, industryId: b3! });
    const { userId: proxy } = await createMemberAccountCore(db, admin, { email: "stand-in@example.com", fullName: "Stand-in", chapterId: chapterB, industryId: "", proxyFor: member });
    await expect(join(proxy, chapterA, a2!)).rejects.toThrow("already belongs to McAllen");
    expect((await seatOf(chapterA, a2!)).status).toBe("open");
  });

  it("lets any number of admins use the Admin seat in any chapter, and nobody else", async () => {
    const make = async (email: string) => {
      await inviteAdminCore(db, admin, { fullName: email, email });
      return (await db.select().from(s.users).where(eq(s.users.email, email)))[0]!.id;
    };
    const one = await make("seat-one@example.com");
    const two = await make("seat-two@example.com");
    const join = (by: string, user: string, chapter: string, industry: string) =>
      db.transaction((tx) => act.adminAssignOpenMember(tx, by, { _user: user, _chapter: chapter, _industry: industry }));
    const seatsOf = (user: string) => db.select().from(s.industrySeats).where(eq(s.industrySeats.member_id, user));
    const dropAdmin = (user: string) => db.transaction((tx) => act.adminSetRole(tx, admin, { _user: user, _role: "epn_admin", _assign: false }));

    // Two admins in the same chapter, one of them in both chapters, and no industry seat used
    const oneA = await join(admin, one, chapterA, "admin");
    await createMemberAccountCore(db, admin, { email: "seat-one@example.com", fullName: "x", chapterId: chapterB, industryId: "admin" });
    const twoA = await join(admin, two, chapterA, "admin");
    expect([await seatsOf(one), await seatsOf(two)]).toEqual([[], []]);
    await expect(join(admin, one, chapterA, "admin")).rejects.toThrow("already belong");

    // Switching to an industry seat and back frees that seat
    const [open] = await db.select().from(s.industrySeats).where(and(eq(s.industrySeats.chapter_id, chapterA), eq(s.industrySeats.status, "open"))).limit(1);
    const change = (m: string, industry: string) => db.transaction((tx) => act.adminChangeMemberIndustry(tx, admin, { _membership: m, _industry: industry }));
    await change(twoA, open!.industry_id);
    expect((await seatOf(chapterA, open!.industry_id)).member_id).toBe(two);
    await change(twoA, "admin");
    expect((await seatOf(chapterA, open!.industry_id)).status).toBe("open");

    // Admin rights cannot be removed while they rely on the Admin seat
    await expect(dropAdmin(two)).rejects.toThrow("Admin seat");
    await db.transaction((tx) => act.adminMoveMember(tx, admin, { _membership: twoA, _to_chapter: chapterB, _to_industry: "admin" }));
    await change(oneA, open!.industry_id);

    // Not for members, new people, or leaders to hand out
    const [regular] = await db.select().from(s.chapterMemberships).where(and(eq(s.chapterMemberships.chapter_id, chapterA), eq(s.chapterMemberships.status, "active"), sql`${s.chapterMemberships.user_id} not in (select user_id from user_roles where role = 'epn_admin')`)).limit(1);
    await expect(change(regular!.id, "admin")).rejects.toThrow("Only administrators");
    await expect(createMemberAccountCore(db, admin, { email: "nobody@example.com", fullName: "N", chapterId: chapterA, industryId: "admin" })).rejects.toThrow("Only administrators");
    const [leader] = await db.select().from(s.users).where(eq(s.users.email, "leader-a@example.com"));
    const three = await make("seat-three@example.com");
    await expect(join(leader!.id, three, chapterA, "admin")).rejects.toThrow("Administrator access required");
  });

  it("lets a member keep goals and weekly check-ins that only they can change", async () => {
    const acc = await import("./accountability");
    const { userId: m1 } = await createMemberAccountCore(db, admin, { email: "goal1@example.com", fullName: "G1", chapterId: chapterA, industryId: "", newIndustryName: "Goal Industry One" });
    const { userId: m2 } = await createMemberAccountCore(db, admin, { email: "goal2@example.com", fullName: "G2", chapterId: chapterA, industryId: "", newIndustryName: "Goal Industry Two" });
    const id = await acc.saveGoal(db, m1, { title: "Sign 5 clients", quarter: "2026-Q4", visibility: "partner" });
    await acc.addGoalUpdate(db, m1, { goalId: id, body: "Signed 2" });
    await acc.setGoalStatus(db, m1, { id, status: "at_risk" });
    await expect(acc.setGoalStatus(db, m2, { id, status: "done" })).rejects.toThrow("not found");
    await expect(acc.deleteGoal(db, m2, { id })).rejects.toThrow("not found");
    await acc.saveCheckin(db, m1, { last_commitment_done: null, accomplished: "Two meetings", next_commitment: "Call 10", visibility: "partner" });
    await acc.saveCheckin(db, m1, { last_commitment_done: true, accomplished: "Three meetings", next_commitment: "Call 12", visibility: "chapter" });
    const mine = await acc.getMyAccountability(db, m1);
    expect(mine.goals[0]!.status).toBe("at_risk");
    expect(mine.goals[0]!.updates).toHaveLength(1);
    expect(mine.thisWeek!.accomplished).toBe("Three meetings");
    expect((await acc.getMyAccountability(db, m2)).goals).toHaveLength(0);
    await expect(acc.saveGoal(db, admin === m1 ? m2 : m1, { title: " ", quarter: "2026-Q4", visibility: "partner" })).rejects.toThrow("title");
  });

  it("deletes a former member's personal data and account", async () => {
    const [banker] = await db.select().from(s.users).where(eq(s.users.email, "banker@example.com"));
    await db.transaction((tx) => act.deleteFormerMember(tx, admin, { _user: banker!.id }));
    expect(await db.select().from(s.users).where(eq(s.users.id, banker!.id))).toHaveLength(0);
    expect(await db.select().from(s.profiles).where(eq(s.profiles.id, banker!.id))).toHaveLength(0);
  });
});
