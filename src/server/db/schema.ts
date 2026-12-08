// MySQL / MariaDB schema for the EPN Inner Circle app (Hostinger).
// Rebuilt from the original Postgres schema. Postgres row-level security is replaced by
// permission checks in src/server/permissions.ts, which every server function must use.
import { sql } from "drizzle-orm";
import {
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
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  fullName: varchar("full_name", { length: 255 }).notNull().default(""),
  // set when an admin creates the account; the member must choose their own password
  mustResetPassword: boolean("must_reset_password").notNull().default(false),
  lastSignInAt: ts("last_sign_in_at"),
  createdAt: createdAt(),
});

export const sessions = mysqlTable(
  "sessions",
  {
    // sha256 of the cookie token, never the token itself
    id: char("id", { length: 64 }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const passwordResets = mysqlTable(
  "password_resets",
  {
    id: char("id", { length: 64 }).primaryKey(), // sha256 of the emailed token
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (t) => [index("password_resets_user").on(t.userId)],
);

export const authAttempts = mysqlTable(
  "auth_attempts",
  {
    id: pk(),
    kind: varchar("kind", { length: 32 }).notNull(), // sign_in | reset | sign_up
    key: varchar("key", { length: 255 }).notNull(), // email or ip
    createdAt: createdAt(),
  },
  (t) => [index("auth_attempts_lookup").on(t.kind, t.key, t.createdAt)],
);

// ---------- core ----------
export const chapters = mysqlTable("chapters", {
  id: pk(),
  name: varchar("name", { length: 255 }).notNull(),
  areaServed: text("area_served"),
  status: mysqlEnum("status", CHAPTER_STATUSES).notNull().default("forming"),
  meetingSchedule: text("meeting_schedule"),
  defaultLocation: text("default_location"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("America/Chicago"),
  seatCapacity: int("seat_capacity").notNull().default(30),
  membershipPriceCents: int("membership_price_cents"),
  billingPeriod: varchar("billing_period", { length: 64 }),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const industries = mysqlTable("industries", {
  id: pk(),
  name: varchar("name", { length: 255 }).notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  mergedInto: uuid("merged_into"),
  createdAt: createdAt(),
});

export const profiles = mysqlTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  fullName: varchar("full_name", { length: 255 }),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 64 }),
  hidePhone: boolean("hide_phone").notNull().default(false),
  hideEmail: boolean("hide_email").notNull().default(false),
  businessName: varchar("business_name", { length: 255 }),
  title: varchar("title", { length: 255 }),
  industryId: uuid("industry_id").references(() => industries.id),
  businessDescription: text("business_description"),
  preferredContact: varchar("preferred_contact", { length: 255 }),
  website: text("website"),
  expertise: json("expertise").$type<string[]>().notNull().default([]),
  currentGoals: text("current_goals"),
  canHelpWith: text("can_help_with"),
  needHelpWith: text("need_help_with"),
  linkedinUrl: text("linkedin_url"),
  facebookUrl: text("facebook_url"),
  instagramUrl: text("instagram_url"),
  xUrl: text("x_url"),
  youtubeUrl: text("youtube_url"),
  tiktokUrl: text("tiktok_url"),
  otherUrl: text("other_url"),
  avatarPath: text("avatar_path"),
  isFormerMember: boolean("is_former_member").notNull().default(false),
  lastSeenAt: ts("last_seen_at"),
  isDemo: demo(),
  createdAt: createdAt(),
  updatedAt: ts("updated_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date()),
});

export const userRoles = mysqlTable(
  "user_roles",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: mysqlEnum("role", APP_ROLES).notNull(),
  },
  (t) => [unique("user_roles_user_role").on(t.userId, t.role)],
);

export const chapterMemberships = mysqlTable(
  "chapter_memberships",
  {
    id: pk(),
    userId: uuid("user_id").notNull(),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    status: mysqlEnum("status", MEMBERSHIP_STATUSES).notNull().default("active"),
    paymentStatus: mysqlEnum("payment_status", PAYMENT_STATUSES).notNull().default("active"),
    renewalDate: date("renewal_date", { mode: "string" }),
    startedAt: ts("started_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    endedAt: ts("ended_at"),
    endReason: text("end_reason"),
    isDemo: demo(),
    // MySQL has no partial unique index: this column is the user id while the membership
    // is not ended, NULL otherwise, so "one non-ended membership per user" is enforced.
    openUserKey: varchar("open_user_key", { length: 36 }).generatedAlwaysAs(
      sql`(case when \`status\` <> 'ended' then \`user_id\` else null end)`,
      { mode: "stored" },
    ),
  },
  (t) => [unique("one_active_membership").on(t.openUserKey), index("memberships_chapter").on(t.chapterId)],
);

export const chapterLeaders = mysqlTable(
  "chapter_leaders",
  {
    id: pk(),
    userId: uuid("user_id").notNull(),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    isDemo: demo(),
  },
  (t) => [unique("chapter_leaders_user_chapter").on(t.userId, t.chapterId)],
);

// ---------- applications & seats ----------
export const applications = mysqlTable(
  "applications",
  {
    id: pk(),
    userId: uuid("user_id").notNull(),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 64 }),
    businessName: varchar("business_name", { length: 255 }).notNull(),
    website: text("website"),
    industryId: uuid("industry_id").references(() => industries.id),
    industryOther: varchar("industry_other", { length: 255 }),
    city: varchar("city", { length: 255 }),
    yearsInBusiness: int("years_in_business"),
    ownsBusiness: boolean("owns_business").notNull().default(false),
    chapterId: uuid("chapter_id").references(() => chapters.id),
    wants: text("wants"),
    contributes: text("contributes"),
    referredBy: varchar("referred_by", { length: 255 }),
    confirmActiveOwner: boolean("confirm_active_owner").notNull().default(false),
    confirmNotMlm: boolean("confirm_not_mlm").notNull().default(false),
    confirmConfidential: boolean("confirm_confidential").notNull().default(false),
    confirmStandards: boolean("confirm_standards").notNull().default(false),
    status: mysqlEnum("status", APPLICATION_STATUSES).notNull().default("under_review"),
    infoRequest: text("info_request"),
    isDemo: demo(),
    createdAt: createdAt(),
    updatedAt: ts("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .$onUpdate(() => new Date()),
  },
  (t) => [index("applications_user").on(t.userId)],
);

export const applicationNotes = mysqlTable("application_notes", {
  id: pk(),
  applicationId: uuid("application_id")
    .notNull()
    .references(() => applications.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const applicationDecisions = mysqlTable("application_decisions", {
  id: pk(),
  applicationId: uuid("application_id")
    .notNull()
    .references(() => applications.id, { onDelete: "cascade" }),
  decidedBy: uuid("decided_by").notNull(),
  decision: mysqlEnum("decision", APPLICATION_STATUSES).notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

export const industrySeats = mysqlTable(
  "industry_seats",
  {
    id: pk(),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
    industryId: uuid("industry_id")
      .notNull()
      .references(() => industries.id),
    status: mysqlEnum("status", SEAT_STATUSES).notNull().default("open"),
    memberId: uuid("member_id"),
    occupiedSince: ts("occupied_since"),
    reservedForApplication: uuid("reserved_for_application").references(() => applications.id, {
      onDelete: "set null",
    }),
    reservedUntil: ts("reserved_until"),
  },
  (t) => [
    unique("industry_seats_chapter_industry").on(t.chapterId, t.industryId),
    unique("one_occupied_seat_per_member").on(t.memberId),
  ],
);

export const seatWaitlist = mysqlTable("seat_waitlist", {
  id: pk(),
  chapterId: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  industryId: uuid("industry_id")
    .notNull()
    .references(() => industries.id),
  applicationId: uuid("application_id")
    .notNull()
    .unique()
    .references(() => applications.id, { onDelete: "cascade" }),
  position: int("position").notNull(),
  flagged: boolean("flagged").notNull().default(false),
  createdAt: createdAt(),
});

export const emailTemplates = mysqlTable("email_templates", {
  key: varchar("key", { length: 128 }).primaryKey(),
  subject: varchar("subject", { length: 255 }).notNull(),
  body: text("body").notNull(),
  updatedAt: ts("updated_at")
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
    publishedAt: ts("published_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [unique("standards_kind_version").on(t.kind, t.version)],
);

export const standardsAcceptances = mysqlTable(
  "standards_acceptances",
  {
    id: pk(),
    userId: uuid("user_id").notNull(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => standardsDocuments.id, { onDelete: "cascade" }),
    acceptedAt: ts("accepted_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [unique("standards_acceptances_user_doc").on(t.userId, t.documentId)],
);

// ---------- messaging (screens not built yet; tables kept for the roadmap) ----------
export const conversations = mysqlTable("conversations", {
  id: pk(),
  kind: mysqlEnum("kind", ["chapter", "direct", "group", "partner"]).notNull(),
  chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }),
  createdBy: uuid("created_by"),
  pairingId: uuid("pairing_id"),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const conversationParticipants = mysqlTable(
  "conversation_participants",
  {
    id: pk(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    notifyLevel: mysqlEnum("notify_level", ["all", "mentions", "muted"]).notNull().default("all"),
    lastReadAt: ts("last_read_at"),
    leftAt: ts("left_at"),
  },
  (t) => [unique("conversation_participants_conv_user").on(t.conversationId, t.userId)],
);

export const messages = mysqlTable(
  "messages",
  {
    id: pk(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull(),
    body: text("body").notNull(),
    parentId: uuid("parent_id"),
    isWin: boolean("is_win").notNull().default(false),
    isPinned: boolean("is_pinned").notNull().default(false),
    editedAt: ts("edited_at"),
    deletedAt: ts("deleted_at"),
    removedBy: uuid("removed_by"),
    linkType: varchar("link_type", { length: 64 }),
    linkId: uuid("link_id"),
    isDemo: demo(),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conv_created").on(t.conversationId, t.createdAt)],
);

export const messageAttachments = mysqlTable("message_attachments", {
  id: pk(),
  messageId: uuid("message_id")
    .notNull()
    .references(() => messages.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 128 }),
  sizeBytes: bigint("size_bytes", { mode: "number" }),
});

export const messageReactions = mysqlTable(
  "message_reactions",
  {
    id: pk(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    reaction: varchar("reaction", { length: 32 }).notNull(),
  },
  (t) => [unique("message_reactions_unique").on(t.messageId, t.userId, t.reaction)],
);

export const messageMentions = mysqlTable("message_mentions", {
  id: pk(),
  messageId: uuid("message_id")
    .notNull()
    .references(() => messages.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull(),
});

export const chapterFiles = mysqlTable("chapter_files", {
  id: pk(),
  chapterId: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  uploadedBy: uuid("uploaded_by").notNull(),
  storagePath: text("storage_path").notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  mimeType: varchar("mime_type", { length: 128 }),
  sizeBytes: bigint("size_bytes", { mode: "number" }),
  createdAt: createdAt(),
});

// ---------- notifications ----------
export const notifications = mysqlTable(
  "notifications",
  {
    id: pk(),
    userId: uuid("user_id").notNull(),
    category: varchar("category", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body"),
    link: text("link"),
    readAt: ts("read_at"),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user").on(t.userId)],
);

export const notificationPreferences = mysqlTable(
  "notification_preferences",
  {
    id: pk(),
    userId: uuid("user_id").notNull(),
    category: varchar("category", { length: 64 }).notNull(),
    channel: varchar("channel", { length: 32 }).notNull().default("in_app"),
  },
  (t) => [unique("notification_preferences_user_cat").on(t.userId, t.category)],
);

// ---------- accountability ----------
export const partnerPeriods = mysqlTable("partner_periods", {
  id: pk(),
  chapterId: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  startsOn: date("starts_on", { mode: "string" }).notNull(),
  endsOn: date("ends_on", { mode: "string" }).notNull(),
  confirmed: boolean("confirmed").notNull().default(false),
  createdAt: createdAt(),
});

export const partnerPairings = mysqlTable("partner_pairings", {
  id: pk(),
  chapterId: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  periodId: uuid("period_id").references(() => partnerPeriods.id, { onDelete: "set null" }),
  isActive: boolean("is_active").notNull().default(true),
  startedAt: ts("started_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  endedAt: ts("ended_at"),
  isDemo: demo(),
});

export const partnerPairingMembers = mysqlTable(
  "partner_pairing_members",
  {
    id: pk(),
    pairingId: uuid("pairing_id")
      .notNull()
      .references(() => partnerPairings.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
  },
  (t) => [unique("partner_pairing_members_unique").on(t.pairingId, t.userId)],
);

export const checkinSchedules = mysqlTable("checkin_schedules", {
  id: pk(),
  pairingId: uuid("pairing_id")
    .notNull()
    .references(() => partnerPairings.id, { onDelete: "cascade" }),
  proposedBy: uuid("proposed_by").notNull(),
  recurrenceDay: int("recurrence_day"),
  recurrenceTime: time("recurrence_time"),
  specificDates: json("specific_dates").$type<string[]>(),
  confirmedBy: uuid("confirmed_by"),
  confirmedAt: ts("confirmed_at"),
  createdAt: createdAt(),
});

export const goals = mysqlTable("goals", {
  id: pk(),
  userId: uuid("user_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  whyItMatters: text("why_it_matters"),
  successMeasure: text("success_measure"),
  quarter: varchar("quarter", { length: 16 }).notNull(),
  status: mysqlEnum("status", ["on_track", "at_risk", "done", "dropped"]).notNull().default("on_track"),
  visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const goalUpdates = mysqlTable("goal_updates", {
  id: pk(),
  goalId: uuid("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull(),
  body: text("body").notNull(),
  visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
  createdAt: createdAt(),
});

export const actionSteps = mysqlTable("action_steps", {
  id: pk(),
  userId: uuid("user_id").notNull(),
  goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
  title: varchar("title", { length: 255 }).notNull(),
  dueAt: ts("due_at").notNull(),
  status: mysqlEnum("status", ["open", "done", "missed"]).notNull().default("open"),
  visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
  source: varchar("source", { length: 64 }),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const checkins = mysqlTable(
  "checkins",
  {
    id: pk(),
    userId: uuid("user_id").notNull(),
    chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "set null" }),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    lastCommitmentDone: boolean("last_commitment_done"),
    accomplished: text("accomplished"),
    nextCommitment: text("next_commitment"),
    needHelp: text("need_help"),
    visibility: mysqlEnum("visibility", VISIBILITIES).notNull().default("partner"),
    isDemo: demo(),
    submittedAt: ts("submitted_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [unique("checkins_user_week").on(t.userId, t.weekStart)],
);

// ---------- events ----------
export const events = mysqlTable("events", {
  id: pk(),
  chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  type: mysqlEnum("type", ["mastermind", "retreat", "workshop", "social"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  startsAt: ts("starts_at").notNull(),
  endsAt: ts("ends_at"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("America/Chicago"),
  location: text("location"),
  mapUrl: text("map_url"),
  videoUrl: text("video_url"),
  description: text("description"),
  agenda: text("agenda"),
  rsvpDeadline: ts("rsvp_deadline"),
  capacity: int("capacity"),
  seriesId: uuid("series_id"),
  recurrenceRule: text("recurrence_rule"),
  createdBy: uuid("created_by"),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const eventAttachments = mysqlTable("event_attachments", {
  id: pk(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
});

export const eventRsvps = mysqlTable(
  "event_rsvps",
  {
    id: pk(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    status: mysqlEnum("status", ["going", "maybe", "not_going"]).notNull(),
    note: text("note"),
    updatedAt: ts("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`)
      .$onUpdate(() => new Date()),
  },
  (t) => [unique("event_rsvps_unique").on(t.eventId, t.userId)],
);

export const eventAttendance = mysqlTable(
  "event_attendance",
  {
    id: pk(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    status: mysqlEnum("status", ATTENDANCE_STATUSES).notNull(),
    markedBy: uuid("marked_by"),
  },
  (t) => [unique("event_attendance_unique").on(t.eventId, t.userId)],
);

// ---------- hot seats, help, announcements, polls ----------
export const hotSeatRequests = mysqlTable("hot_seat_requests", {
  id: pk(),
  chapterId: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  background: text("background"),
  alreadyTried: text("already_tried"),
  question: text("question"),
  preferredEventId: uuid("preferred_event_id").references(() => events.id, { onDelete: "set null" }),
  assignedEventId: uuid("assigned_event_id").references(() => events.id, { onDelete: "set null" }),
  status: mysqlEnum("status", ["requested", "confirmed", "completed", "withdrawn"]).notNull().default("requested"),
  queuePosition: int("queue_position"),
  adviceReceived: text("advice_received"),
  commitmentsMade: text("commitments_made"),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const hotSeatFiles = mysqlTable("hot_seat_files", {
  id: pk(),
  hotSeatId: uuid("hot_seat_id")
    .notNull()
    .references(() => hotSeatRequests.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
});

export const helpRequests = mysqlTable("help_requests", {
  id: pk(),
  chapterId: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull(),
  type: mysqlEnum("type", ["challenge", "introduction", "recommendation"]).notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  details: text("details"),
  goodOutcome: text("good_outcome"),
  neededBy: date("needed_by", { mode: "string" }),
  status: mysqlEnum("status", ["open", "in_progress", "resolved"]).notNull().default("open"),
  resolvedAt: ts("resolved_at"),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const helpResponses = mysqlTable("help_responses", {
  id: pk(),
  requestId: uuid("request_id")
    .notNull()
    .references(() => helpRequests.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull(),
  body: text("body"),
  isOffer: boolean("is_offer").notNull().default(false),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const helpCredits = mysqlTable(
  "help_credits",
  {
    id: pk(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => helpRequests.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
  },
  (t) => [unique("help_credits_unique").on(t.requestId, t.userId)],
);

export const announcements = mysqlTable("announcements", {
  id: pk(),
  authorId: uuid("author_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull(),
  isNetwork: boolean("is_network").notNull().default(false),
  pinned: boolean("pinned").notNull().default(false),
  expiresAt: ts("expires_at"),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const announcementChapters = mysqlTable(
  "announcement_chapters",
  {
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.chapterId] })],
);

export const announcementAttachments = mysqlTable("announcement_attachments", {
  id: pk(),
  announcementId: uuid("announcement_id")
    .notNull()
    .references(() => announcements.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
});

export const announcementReads = mysqlTable(
  "announcement_reads",
  {
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    readAt: ts("read_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.userId] })],
);

export const polls = mysqlTable("polls", {
  id: pk(),
  chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  announcementId: uuid("announcement_id").references(() => announcements.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  allowMultiple: boolean("allow_multiple").notNull().default(false),
  closesAt: ts("closes_at"),
  anonymous: boolean("anonymous").notNull().default(false),
  createdBy: uuid("created_by").notNull(),
  isDemo: demo(),
  createdAt: createdAt(),
});

export const pollOptions = mysqlTable("poll_options", {
  id: pk(),
  pollId: uuid("poll_id")
    .notNull()
    .references(() => polls.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 255 }).notNull(),
  position: int("position").notNull().default(0),
});

export const pollVotes = mysqlTable(
  "poll_votes",
  {
    id: pk(),
    pollId: uuid("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    optionId: uuid("option_id")
      .notNull()
      .references(() => pollOptions.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique("poll_votes_unique").on(t.optionId, t.userId)],
);

// ---------- admin ----------
export const reports = mysqlTable("reports", {
  id: pk(),
  reporterId: uuid("reporter_id").notNull(),
  targetType: varchar("target_type", { length: 64 }).notNull(),
  targetId: uuid("target_id"),
  reason: text("reason").notNull(),
  status: mysqlEnum("status", REPORT_STATUSES).notNull().default("new"),
  actionTaken: text("action_taken"),
  resolvedBy: uuid("resolved_by"),
  createdAt: createdAt(),
});

export const followUpNotes = mysqlTable("follow_up_notes", {
  id: pk(),
  chapterId: uuid("chapter_id")
    .notNull()
    .references(() => chapters.id, { onDelete: "cascade" }),
  memberId: uuid("member_id").notNull(),
  authorId: uuid("author_id").notNull(),
  noteDate: date("note_date", { mode: "string" }).notNull(),
  outcome: text("outcome"),
  note: text("note").notNull(),
  createdAt: createdAt(),
});

export const appSettings = mysqlTable("app_settings", {
  key: varchar("key", { length: 128 }).primaryKey(),
  value: json("value").notNull(),
});

export const paymentRecords = mysqlTable("payment_records", {
  id: pk(),
  membershipId: uuid("membership_id").references(() => chapterMemberships.id, { onDelete: "set null" }),
  userId: uuid("user_id").notNull(),
  amountCents: int("amount_cents"),
  paidOn: date("paid_on", { mode: "string" }).notNull(),
  method: varchar("method", { length: 64 }),
  note: text("note"),
  recordedBy: uuid("recorded_by"),
  createdAt: createdAt(),
});

export const auditLog = mysqlTable(
  "audit_log",
  {
    id: pk(),
    actorId: uuid("actor_id"),
    action: varchar("action", { length: 128 }).notNull(),
    targetType: varchar("target_type", { length: 64 }),
    targetId: varchar("target_id", { length: 64 }),
    details: json("details"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_created").on(t.createdAt)],
);

// ---------- phase 2 ----------
export const referrals = mysqlTable("referrals", {
  id: pk(),
  chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "set null" }),
  giverId: uuid("giver_id").notNull(),
  receiverId: uuid("receiver_id").notNull(),
  kind: varchar("kind", { length: 64 }).notNull().default("opportunity"),
  summary: text("summary").notNull(),
  clientName: varchar("client_name", { length: 255 }),
  clientContact: varchar("client_contact", { length: 255 }),
  dealValueCents: bigint("deal_value_cents", { mode: "number" }),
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
  lastActivityAt: ts("last_activity_at").notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  createdAt: createdAt(),
});

export const referralNotes = mysqlTable("referral_notes", {
  id: pk(),
  referralId: uuid("referral_id")
    .notNull()
    .references(() => referrals.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const resources = mysqlTable("resources", {
  id: pk(),
  chapterId: uuid("chapter_id").references(() => chapters.id, { onDelete: "cascade" }),
  category: varchar("category", { length: 128 }),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  kind: varchar("kind", { length: 64 }).notNull().default("document"),
  storagePath: text("storage_path"),
  url: text("url"),
  createdBy: uuid("created_by"),
  createdAt: createdAt(),
});
