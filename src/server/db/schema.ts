// MySQL / MariaDB schema for the EPN Inner Circle app (Hostinger).
// Rebuilt from the original Postgres schema. Postgres row-level security is replaced by
// permission checks in src/server/permissions.ts, which every server function must use.
import { sql } from "drizzle-orm";
import {
  customType,
  bigint,
  boolean,
  char,
  date,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  time,
  unique,
  varchar,
} from "drizzle-orm/mysql-core";

// ---------- helpers ----------
const uuid = (name: string) => varchar(name, { length: 36 });
const pk = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => datetime(name, { mode: "date", fsp: 3 });
const createdAt = () => ts("created_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`);
const demo = () => boolean("is_demo").notNull().default(false);

// ---------- enums ----------
export const APP_ROLES = ["applicant", "member", "chapter_leader", "epn_admin"] as const;
export const CHAPTER_STATUSES = ["forming", "open", "full", "paused"] as const;
export const APPLICATION_STATUSES = ["under_review", "more_info", "waitlisted", "approved", "declined"] as const;
export const SEAT_STATUSES = ["open", "reserved", "occupied"] as const;
export const MEMBERSHIP_STATUSES = ["active", "paused", "ended"] as const;
export const PAYMENT_STATUSES = ["active", "past_due", "canceled", "paused", "complimentary"] as const;
export const VISIBILITIES = ["only_me", "partner", "chapter"] as const;
export const ATTENDANCE_STATUSES = ["present", "absent", "excused"] as const;
export const REPORT_STATUSES = ["new", "reviewing", "resolved"] as const;
export const STANDARDS_KINDS = ["confidentiality", "community"] as const;

export type AppRole = (typeof APP_ROLES)[number];

// ---------- auth (replaces Supabase auth.users) ----------
export const users = mysqlTable("users", {
  id: pk(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  password_hash: varchar("password_hash", { length: 255 }).notNull(),
  full_name: varchar("full_name", { length: 255 }).notNull().default(""),
  // set when an admin creates the account; the member must choose their own password
  must_reset_password: boolean("must_reset_password").notNull().default(false),
  last_sign_in_at: ts("last_sign_in_at"),
  created_at: createdAt(),
});

export const sessions = mysqlTable(
  "sessions",
  {
    // sha256 of the cookie token, never the token itself
    id: char("id", { length: 64 }).primaryKey(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expires_at: ts("expires_at").notNull(),
    created_at: createdAt(),
  },
  (t) => [index("sessions_user").on(t.user_id)],
);

export const passwordResets = mysqlTable(
  "password_resets",
  {
    id: char("id", { length: 64 }).primaryKey(), // sha256 of the emailed token
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expires_at: ts("expires_at").notNull(),
    used_at: ts("used_at"),
    created_at: createdAt(),
  },
  (t) => [index("password_resets_user").on(t.user_id)],
);

export const authAttempts = mysqlTable(
  "auth_attempts",
  {
    id: pk(),
    kind: varchar("kind", { length: 32 }).notNull(), // sign_in | reset | sign_up
    key: varchar("key", { length: 255 }).notNull(), // email or ip
    created_at: createdAt(),
  },
  (t) => [index("auth_attempts_lookup").on(t.kind, t.key, t.created_at)],
);

// ---------- core ----------
export const chapters = mysqlTable("chapters", {
  id: pk(),
  name: varchar("name", { length: 255 }).notNull(),
  area_served: text("area_served"),
  status: mysqlEnum("status", CHAPTER_STATUSES).notNull().default("forming"),
  meeting_schedule: text("meeting_schedule"),
  default_location: text("default_location"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("America/Chicago"),
  seat_capacity: int("seat_capacity").notNull().default(30),
  membership_price_cents: int("membership_price_cents"),
  billing_period: varchar("billing_period", { length: 64 }),
  is_demo: demo(),
  created_at: createdAt(),
});

export const industries = mysqlTable("industries", {
  id: pk(),
  name: varchar("name", { length: 255 }).notNull().unique(),
  is_active: boolean("is_active").notNull().default(true),
  merged_into: uuid("merged_into"),
  created_at: createdAt(),
});

export const profiles = mysqlTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  full_name: varchar("full_name", { length: 255 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 64 }),
  hide_phone: boolean("hide_phone").notNull().default(false),
  hide_email: boolean("hide_email").notNull().default(false),
  business_name: varchar("business_name", { length: 255 }),
  title: varchar("title", { length: 255 }),
  industry_id: uuid("industry_id").references(() => industries.id),
  business_description: text("business_description"),
  preferred_contact: varchar("preferred_contact", { length: 255 }),
  website: text("website"),
  expertise: json("expertise").$type<string[]>().notNull().default([]),
  current_goals: text("current_goals"),
  can_help_with: text("can_help_with"),
  need_help_with: text("need_help_with"),
  linkedin_url: text("linkedin_url"),
  facebook_url: text("facebook_url"),
  instagram_url: text("instagram_url"),
  x_url: text("x_url"),
  youtube_url: text("youtube_url"),
  tiktok_url: text("tiktok_url"),
  other_url: text("other_url"),
  avatar_path: text("avatar_path"),
  // Member-written referral guidance: what a good referral looks like, and who they want to meet.
  ideal_referral: text("ideal_referral"),
  referral_partners: text("referral_partners"),
  service_area: varchar("service_area", { length: 255 }),
  about_me: text("about_me"),
  is_former_member: boolean("is_former_member").notNull().default(false),
  last_seen_at: ts("last_seen_at"),
  is_demo: demo(),
  created_at: createdAt(),
  updated_at: ts("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date()),
});

// Profile photos live in the database on the Hostinger server, so they survive redeploys and
// are included in database backups. Images are resized in the browser before upload (about 512px).
const mediumBlob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "mediumblob",
});

export const profilePhotos = mysqlTable("profile_photos", {
  user_id: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  mime: varchar("mime", { length: 32 }).notNull(),
  data: mediumBlob("data").notNull(),
  updated_at: ts("updated_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
});

export const userRoles = mysqlTable(
  "user_roles",
  {
    id: pk(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: mysqlEnum("role", APP_ROLES).notNull(),
  },
  (t) => [unique("user_roles_user_role").on(t.user_id, t.role)],
);

export const chapterMemberships = mysqlTable(
  "chapter_memberships",
  {
    id: pk(),
    user_id: uuid("user_id").notNull(),
    chapter_id: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    status: mysqlEnum("status", MEMBERSHIP_STATUSES).notNull().default("active"),
    payment_status: mysqlEnum("payment_status", PAYMENT_STATUSES).notNull().default("active"),
    renewal_date: date("renewal_date", { mode: "string" }),
    started_at: ts("started_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    ended_at: ts("ended_at"),
    end_reason: text("end_reason"),
    // Set when this person is a proxy (stand-in) for another member. Proxies hold no industry seat.
    proxy_for: uuid("proxy_for").references(() => users.id, { onDelete: "set null" }),
    is_demo: demo(),
    // MySQL has no partial unique index: this column is the user id while the membership
    // is not ended, NULL otherwise, so "one non-ended membership per user and chapter" is enforced.
    // Only administrators may be in several chapters; activateMembership() checks that.
    open_user_key: varchar("open_user_key", { length: 36 }).generatedAlwaysAs(
      sql`(case when \`status\` <> 'ended' then \`user_id\` else null end)`,
      { mode: "stored" },
    ),
  },
  (t) => [unique("one_active_membership_per_chapter").on(t.open_user_key, t.chapter_id), index("memberships_chapter").on(t.chapter_id)],
);

export const chapterLeaders = mysqlTable(
  "chapter_leaders",
  {
    id: pk(),
    user_id: uuid("user_id").notNull(),
    chapter_id: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    is_demo: demo(),
  },
  (t) => [unique("chapter_leaders_user_chapter").on(t.user_id, t.chapter_id)],
);

// ---------- applications & seats ----------
export const applications = mysqlTable(
  "applications",
  {
    id: pk(),
    user_id: uuid("user_id").notNull(),
    full_name: varchar("full_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 64 }),
    business_name: varchar("business_name", { length: 255 }).notNull(),
    website: text("website"),
    industry_id: uuid("industry_id").references(() => industries.id),
    industry_other: varchar("industry_other", { length: 255 }),
    city: varchar("city", { length: 255 }),
    years_in_business: int("years_in_business"),
    owns_business: boolean("owns_business").notNull().default(false),
    chapter_id: uuid("chapter_id").references(() => chapters.id),
    wants: text("wants"),
    contributes: text("contributes"),
    referred_by: varchar("referred_by", { length: 255 }),
    confirm_active_owner: boolean("confirm_active_owner").notNull().default(false),
    confirm_not_mlm: boolean("confirm_not_mlm").notNull().default(false),
    confirm_confidential: boolean("confirm_confidential").notNull().default(false),
    confirm_standards: boolean("confirm_standards").notNull().default(false),
    status: mysqlEnum("status", APPLICATION_STATUSES).notNull().default("under_review"),
    info_request: text("info_request"),
    is_demo: demo(),
    created_at: createdAt(),
    updated_at: ts("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .$onUpdate(() => new Date()),
  },
  (t) => [index("applications_user").on(t.user_id)],
);

export const applicationNotes = mysqlTable("application_notes", {
  id: pk(),
  application_id: uuid("application_id")
    .notNull()
    .references(() => applications.id, { onDelete: "cascade" }),
  author_id: uuid("author_id").notNull(),
  body: text("body").notNull(),
  created_at: createdAt(),
});

export const applicationDecisions = mysqlTable("application_decisions", {
  id: pk(),
  application_id: uuid("application_id")
    .notNull()
    .references(() => applications.id, { onDelete: "cascade" }),
  decided_by: uuid("decided_by").notNull(),
  decision: mysqlEnum("decision", APPLICATION_STATUSES).notNull(),
  note: text("note"),
  created_at: createdAt(),
});

export const industrySeats = mysqlTable(
  "industry_seats",
  {
    id: pk(),
    chapter_id: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    industry_id: uuid("industry_id")
      .notNull()
      .references(() => industries.id),
    status: mysqlEnum("status", SEAT_STATUSES).notNull().default("open"),
    member_id: uuid("member_id"),
    occupied_since: ts("occupied_since"),
    reserved_for_application: uuid("reserved_for_application").references(() => applications.id, {
      onDelete: "set null",
    }),
    reserved_until: ts("reserved_until"),
  },
  (t) => [
    unique("industry_seats_chapter_industry").on(t.chapter_id, t.industry_id),
    unique("one_occupied_seat_per_member_chapter").on(t.member_id, t.chapter_id),
  ],
);

export const seatWaitlist = mysqlTable("seat_waitlist", {
  id: pk(),
  chapter_id: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  industry_id: uuid("industry_id")
    .notNull()
    .references(() => industries.id),
  application_id: uuid("application_id")
    .notNull()
    .unique()
    .references(() => applications.id, { onDelete: "cascade" }),
  position: int("position").notNull(),
  flagged: boolean("flagged").notNull().default(false),
  created_at: createdAt(),
});

export const emailTemplates = mysqlTable("email_templates", {
  key: varchar("key", { length: 128 }).primaryKey(),
  subject: varchar("subject", { length: 255 }).notNull(),
  body: text("body").notNull(),
  updated_at: ts("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date()),
});

// ---------- standards ----------
export const standardsDocuments = mysqlTable(
  "standards_documents",
  {
    id: pk(),
    kind: mysqlEnum("kind", STANDARDS_KINDS).notNull(),
    version: int("version").notNull(),
    body: text("body").notNull(),
    published_at: ts("published_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [unique("standards_kind_version").on(t.kind, t.version)],
);

export const standardsAcceptances = mysqlTable(
  "standards_acceptances",
  {
    id: pk(),
    user_id: uuid("user_id").notNull(),
    document_id: uuid("document_id")
      .notNull()
      .references(() => standardsDocuments.id, { onDelete: "cascade" }),
    accepted_at: ts("accepted_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [unique("standards_acceptances_user_doc").on(t.user_id, t.document_id)],
);

// ---------- messaging (screens not built yet; tables kept for the roadmap) ----------
export const conversations = mysqlTable("conversations", {
  id: pk(),
  kind: mysqlEnum("kind", ["chapter", "direct", "group", "partner"]).notNull(),
  chapter_id: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }),
  created_by: uuid("created_by"),
  pairing_id: uuid("pairing_id"),
  is_demo: demo(),
  created_at: createdAt(),
});

export const conversationParticipants = mysqlTable(
  "conversation_participants",
  {
    id: pk(),
    conversation_id: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
    notify_level: mysqlEnum("notify_level", ["all", "mentions", "muted"]).notNull().default("all"),
    last_read_at: ts("last_read_at"),
    left_at: ts("left_at"),
  },
  (t) => [unique("conversation_participants_conv_user").on(t.conversation_id, t.user_id)],
);

export const messages = mysqlTable(
  "messages",
  {
    id: pk(),
    conversation_id: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    author_id: uuid("author_id").notNull(),
    body: text("body").notNull(),
    parent_id: uuid("parent_id"),
    is_win: boolean("is_win").notNull().default(false),
    is_pinned: boolean("is_pinned").notNull().default(false),
    edited_at: ts("edited_at"),
    deleted_at: ts("deleted_at"),
    removed_by: uuid("removed_by"),
    link_type: varchar("link_type", { length: 64 }),
    link_id: uuid("link_id"),
    is_demo: demo(),
    created_at: createdAt(),
  },
  (t) => [index("messages_conv_created").on(t.conversation_id, t.created_at)],
);

export const messageAttachments = mysqlTable("message_attachments", {
  id: pk(),
  message_id: uuid("message_id")
    .notNull()
    .references(() => messages.id, { onDelete: "cascade" }),
  storage_path: text("storage_path").notNull(),
  file_name: varchar("file_name", { length: 255 }).notNull(),
  mime_type: varchar("mime_type", { length: 128 }),
  size_bytes: bigint("size_bytes", { mode: "number" }),
});

export const messageReactions = mysqlTable(
  "message_reactions",
  {
    id: pk(),
    message_id: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
    reaction: varchar("reaction", { length: 32 }).notNull(),
  },
  (t) => [unique("message_reactions_unique").on(t.message_id, t.user_id, t.reaction)],
);

export const messageMentions = mysqlTable("message_mentions", {
  id: pk(),
  message_id: uuid("message_id")
    .notNull()
    .references(() => messages.id, { onDelete: "cascade" }),
  user_id: uuid("user_id").notNull(),
});

export const chapterFiles = mysqlTable("chapter_files", {
  id: pk(),
  chapter_id: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  uploaded_by: uuid("uploaded_by").notNull(),
  storage_path: text("storage_path").notNull(),
  file_name: varchar("file_name", { length: 255 }).notNull(),
  mime_type: varchar("mime_type", { length: 128 }),
  size_bytes: bigint("size_bytes", { mode: "number" }),
  created_at: createdAt(),
});

// ---------- chapter comments ----------
// Open to members of every chapter, unlike the private chapter chat above. Kept in its own table
// so the two can never be mixed up. Rules live in src/server/chapter-comments.ts.
export const chapterComments = mysqlTable(
  "chapter_comments",
  {
    id: pk(),
    chapter_id: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    author_id: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    edited_at: ts("edited_at"),
    created_at: createdAt(),
  },
  (t) => [index("chapter_comments_chapter_created").on(t.chapter_id, t.created_at)],
);

// ---------- notifications ----------
export const notifications = mysqlTable(
  "notifications",
  {
    id: pk(),
    user_id: uuid("user_id").notNull(),
    category: varchar("category", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body"),
    link: text("link"),
    read_at: ts("read_at"),
    created_at: createdAt(),
  },
  (t) => [index("notifications_user").on(t.user_id)],
);

export const notificationPreferences = mysqlTable(
  "notification_preferences",
  {
    id: pk(),
    user_id: uuid("user_id").notNull(),
    category: varchar("category", { length: 64 }).notNull(),
    channel: varchar("channel", { length: 32 }).notNull().default("in_app"),
  },
  (t) => [unique("notification_preferences_user_cat").on(t.user_id, t.category)],
);

// ---------- accountability ----------
export const partnerPeriods = mysqlTable("partner_periods", {
  id: pk(),
  chapter_id: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  starts_on: date("starts_on", { mode: "string" }).notNull(),
  ends_on: date("ends_on", { mode: "string" }).notNull(),
  confirmed: boolean("confirmed").notNull().default(false),
  created_at: createdAt(),
});

export const partnerPairings = mysqlTable("partner_pairings", {
  id: pk(),
  chapter_id: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  period_id: uuid("period_id").references(() => partnerPeriods.id, { onDelete: "set null" }),
  is_active: boolean("is_active").notNull().default(true),
  started_at: ts("started_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  ended_at: ts("ended_at"),
  is_demo: demo(),
});

export const partnerPairingMembers = mysqlTable(
  "partner_pairing_members",
  {
    id: pk(),
    pairing_id: uuid("pairing_id")
      .notNull()
      .references(() => partnerPairings.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
  },
  (t) => [unique("partner_pairing_members_unique").on(t.pairing_id, t.user_id)],
);

export const checkinSchedules = mysqlTable("checkin_schedules", {
  id: pk(),
  pairing_id: uuid("pairing_id")
    .notNull()
    .references(() => partnerPairings.id, { onDelete: "cascade" }),
  proposed_by: uuid("proposed_by").notNull(),
  recurrence_day: int("recurrence_day"),
  recurrence_time: time("recurrence_time"),
  specific_dates: json("specific_dates").$type<string[]>(),
  confirmed_by: uuid("confirmed_by"),
  confirmed_at: ts("confirmed_at"),
  created_at: createdAt(),
});

export const goals = mysqlTable("goals", {
  id: pk(),
  user_id: uuid("user_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  why_it_matters: text("why_it_matters"),
  success_measure: text("success_measure"),
  quarter: varchar("quarter", { length: 16 }).notNull(),
  status: mysqlEnum("status", ["on_track", "at_risk", "done", "dropped"]).notNull().default("on_track"),
  visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
  is_demo: demo(),
  created_at: createdAt(),
});

export const goalUpdates = mysqlTable("goal_updates", {
  id: pk(),
  goal_id: uuid("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  user_id: uuid("user_id").notNull(),
  body: text("body").notNull(),
  visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
  created_at: createdAt(),
});

export const actionSteps = mysqlTable("action_steps", {
  id: pk(),
  user_id: uuid("user_id").notNull(),
  goal_id: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
  title: varchar("title", { length: 255 }).notNull(),
  due_at: ts("due_at").notNull(),
  status: mysqlEnum("status", ["open", "done", "missed"]).notNull().default("open"),
  visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
  source: varchar("source", { length: 64 }),
  is_demo: demo(),
  created_at: createdAt(),
});

export const checkins = mysqlTable(
  "checkins",
  {
    id: pk(),
    user_id: uuid("user_id").notNull(),
    chapter_id: uuid("chapter_id").references(() => chapters.id, { onDelete: "set null" }),
    week_start: date("week_start", { mode: "string" }).notNull(),
    last_commitment_done: boolean("last_commitment_done"),
    accomplished: text("accomplished"),
    next_commitment: text("next_commitment"),
    need_help: text("need_help"),
    visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
    is_demo: demo(),
    submitted_at: ts("submitted_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [unique("checkins_user_week").on(t.user_id, t.week_start)],
);

// ---------- events ----------
export const events = mysqlTable("events", {
  id: pk(),
  chapter_id: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  type: mysqlEnum("type", ["mastermind", "retreat", "workshop", "social"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  starts_at: ts("starts_at").notNull(),
  ends_at: ts("ends_at"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("America/Chicago"),
  location: text("location"),
  map_url: text("map_url"),
  video_url: text("video_url"),
  description: text("description"),
  agenda: text("agenda"),
  rsvp_deadline: ts("rsvp_deadline"),
  capacity: int("capacity"),
  series_id: uuid("series_id"),
  recurrence_rule: text("recurrence_rule"),
  created_by: uuid("created_by"),
  is_demo: demo(),
  created_at: createdAt(),
});

export const eventAttachments = mysqlTable("event_attachments", {
  id: pk(),
  event_id: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  storage_path: text("storage_path").notNull(),
  file_name: varchar("file_name", { length: 255 }).notNull(),
});

export const eventRsvps = mysqlTable(
  "event_rsvps",
  {
    id: pk(),
    event_id: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
    status: mysqlEnum("status", ["going", "maybe", "not_going"]).notNull(),
    note: text("note"),
    updated_at: ts("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .$onUpdate(() => new Date()),
  },
  (t) => [unique("event_rsvps_unique").on(t.event_id, t.user_id)],
);

export const eventAttendance = mysqlTable(
  "event_attendance",
  {
    id: pk(),
    event_id: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
    status: mysqlEnum("status", ATTENDANCE_STATUSES).notNull(),
    marked_by: uuid("marked_by"),
  },
  (t) => [unique("event_attendance_unique").on(t.event_id, t.user_id)],
);

// ---------- hot seats, help, announcements, polls ----------
export const hotSeatRequests = mysqlTable("hot_seat_requests", {
  id: pk(),
  chapter_id: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  user_id: uuid("user_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  background: text("background"),
  already_tried: text("already_tried"),
  question: text("question"),
  preferred_event_id: uuid("preferred_event_id").references(() => events.id, { onDelete: "set null" }),
  assigned_event_id: uuid("assigned_event_id").references(() => events.id, { onDelete: "set null" }),
  status: mysqlEnum("status", ["requested", "confirmed", "completed", "withdrawn"]).notNull().default("requested"),
  queue_position: int("queue_position"),
  advice_received: text("advice_received"),
  commitments_made: text("commitments_made"),
  is_demo: demo(),
  created_at: createdAt(),
});

export const hotSeatFiles = mysqlTable("hot_seat_files", {
  id: pk(),
  hot_seat_id: uuid("hot_seat_id")
    .notNull()
    .references(() => hotSeatRequests.id, { onDelete: "cascade" }),
  storage_path: text("storage_path").notNull(),
  file_name: varchar("file_name", { length: 255 }).notNull(),
});

export const helpRequests = mysqlTable("help_requests", {
  id: pk(),
  chapter_id: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  user_id: uuid("user_id").notNull(),
  type: mysqlEnum("type", ["challenge", "introduction", "recommendation"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  details: text("details"),
  good_outcome: text("good_outcome"),
  needed_by: date("needed_by", { mode: "string" }),
  status: mysqlEnum("status", ["open", "in_progress", "resolved"]).notNull().default("open"),
  resolved_at: ts("resolved_at"),
  is_demo: demo(),
  created_at: createdAt(),
});

export const helpResponses = mysqlTable("help_responses", {
  id: pk(),
  request_id: uuid("request_id")
    .notNull()
    .references(() => helpRequests.id, { onDelete: "cascade" }),
  user_id: uuid("user_id").notNull(),
  body: text("body"),
  is_offer: boolean("is_offer").notNull().default(false),
  is_demo: demo(),
  created_at: createdAt(),
});

export const helpCredits = mysqlTable(
  "help_credits",
  {
    id: pk(),
    request_id: uuid("request_id")
      .notNull()
      .references(() => helpRequests.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
  },
  (t) => [unique("help_credits_unique").on(t.request_id, t.user_id)],
);

export const announcements = mysqlTable("announcements", {
  id: pk(),
  author_id: uuid("author_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull(),
  is_network: boolean("is_network").notNull().default(false),
  pinned: boolean("pinned").notNull().default(false),
  expires_at: ts("expires_at"),
  is_demo: demo(),
  created_at: createdAt(),
});

export const announcementChapters = mysqlTable(
  "announcement_chapters",
  {
    announcement_id: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    chapter_id: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.announcement_id, t.chapter_id] })],
);

export const announcementAttachments = mysqlTable("announcement_attachments", {
  id: pk(),
  announcement_id: uuid("announcement_id")
    .notNull()
    .references(() => announcements.id, { onDelete: "cascade" }),
  storage_path: text("storage_path").notNull(),
  file_name: varchar("file_name", { length: 255 }).notNull(),
});

export const announcementReads = mysqlTable(
  "announcement_reads",
  {
    announcement_id: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
    read_at: ts("read_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [primaryKey({ columns: [t.announcement_id, t.user_id] })],
);

export const polls = mysqlTable("polls", {
  id: pk(),
  chapter_id: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  announcement_id: uuid("announcement_id").references(() => announcements.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  allow_multiple: boolean("allow_multiple").notNull().default(false),
  closes_at: ts("closes_at"),
  anonymous: boolean("anonymous").notNull().default(false),
  created_by: uuid("created_by").notNull(),
  is_demo: demo(),
  created_at: createdAt(),
});

export const pollOptions = mysqlTable("poll_options", {
  id: pk(),
  poll_id: uuid("poll_id")
    .notNull()
    .references(() => polls.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 255 }).notNull(),
  position: int("position").notNull().default(0),
});

export const pollVotes = mysqlTable(
  "poll_votes",
  {
    id: pk(),
    poll_id: uuid("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    option_id: uuid("option_id")
      .notNull()
      .references(() => pollOptions.id, { onDelete: "cascade" }),
    user_id: uuid("user_id").notNull(),
    created_at: createdAt(),
  },
  (t) => [unique("poll_votes_unique").on(t.option_id, t.user_id)],
);

// ---------- admin ----------
export const reports = mysqlTable("reports", {
  id: pk(),
  reporter_id: uuid("reporter_id").notNull(),
  target_type: varchar("target_type", { length: 64 }).notNull(),
  target_id: uuid("target_id"),
  reason: text("reason").notNull(),
  status: mysqlEnum("status", REPORT_STATUSES).notNull().default("new"),
  action_taken: text("action_taken"),
  resolved_by: uuid("resolved_by"),
  created_at: createdAt(),
});

export const followUpNotes = mysqlTable("follow_up_notes", {
  id: pk(),
  chapter_id: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  member_id: uuid("member_id").notNull(),
  author_id: uuid("author_id").notNull(),
  note_date: date("note_date", { mode: "string" }).notNull(),
  outcome: text("outcome"),
  note: text("note").notNull(),
  created_at: createdAt(),
});

export const appSettings = mysqlTable("app_settings", {
  key: varchar("key", { length: 128 }).primaryKey(),
  value: json("value").notNull(),
});

export const paymentRecords = mysqlTable("payment_records", {
  id: pk(),
  membership_id: uuid("membership_id").references(() => chapterMemberships.id, { onDelete: "set null" }),
  user_id: uuid("user_id").notNull(),
  amount_cents: int("amount_cents"),
  paid_on: date("paid_on", { mode: "string" }).notNull(),
  method: varchar("method", { length: 64 }),
  note: text("note"),
  recorded_by: uuid("recorded_by"),
  created_at: createdAt(),
});

export const auditLog = mysqlTable(
  "audit_log",
  {
    id: pk(),
    actor_id: uuid("actor_id"),
    action: varchar("action", { length: 128 }).notNull(),
    target_type: varchar("target_type", { length: 64 }),
    target_id: varchar("target_id", { length: 64 }),
    details: json("details"),
    created_at: createdAt(),
  },
  (t) => [index("audit_log_created").on(t.created_at)],
);

// ---------- phase 2 ----------
export const referrals = mysqlTable("referrals", {
  id: pk(),
  chapter_id: uuid("chapter_id").references(() => chapters.id, { onDelete: "set null" }),
  giver_id: uuid("giver_id").notNull(),
  receiver_id: uuid("receiver_id").notNull(),
  kind: varchar("kind", { length: 64 }).notNull().default("opportunity"),
  summary: text("summary").notNull(),
  client_name: varchar("client_name", { length: 255 }),
  client_contact: varchar("client_contact", { length: 255 }),
  deal_value_cents: bigint("deal_value_cents", { mode: "number" }),
  status: mysqlEnum("status", [
    "shared",
    "accepted",
    "declined",
    "contacted",
    "in_conversation",
    "closed",
    "did_not_proceed",
  ])
    .notNull()
    .default("shared"),
  last_activity_at: ts("last_activity_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  created_at: createdAt(),
});

export const referralNotes = mysqlTable("referral_notes", {
  id: pk(),
  referral_id: uuid("referral_id")
    .notNull()
    .references(() => referrals.id, { onDelete: "cascade" }),
  author_id: uuid("author_id").notNull(),
  body: text("body").notNull(),
  created_at: createdAt(),
});

export const resources = mysqlTable("resources", {
  id: pk(),
  chapter_id: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  category: varchar("category", { length: 128 }),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  kind: varchar("kind", { length: 64 }).notNull().default("document"),
  storage_path: text("storage_path"),
  url: text("url"),
  created_by: uuid("created_by"),
  created_at: createdAt(),
});
