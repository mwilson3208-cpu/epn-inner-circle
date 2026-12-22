// One entry point for every admin / leader action. The browser calls rpc("action_name", args),
// the server checks the input shape, then runs the matching action in a transaction.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/middleware";
import { ADMIN_SEAT } from "@/lib/member-industries";

const id = z.string().uuid();
const optId = id.nullish();
// An industry seat, or the reusable Admin seat.
const seat = z.union([id, z.literal(ADMIN_SEAT)]);
const text = z.string().max(20_000);
const optText = text.nullish();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const actionSchemas = {
  add_application_note: z.object({ _application: id, _body: text }),
  add_follow_up_note: z.object({ _chapter: id, _member: id, _date: date, _outcome: optText, _note: text }),
  admin_assign_open_member: z.object({ _user: id, _chapter: id, _industry: seat }),
  admin_change_member_industry: z.object({ _membership: id, _industry: seat }),
  admin_set_member_proxy: z.object({ _membership: id, _proxy_for: id.nullable(), _industry: seat.nullable() }),
  admin_engagement: z.object({ _chapter: id }),
  admin_move_member: z.object({ _membership: id, _to_chapter: id, _to_industry: seat }),
  admin_record_payment: z.object({
    _membership: id,
    _amount_cents: z.number().int(),
    _paid_on: date,
    _method: optText,
    _note: optText,
  }),
  admin_remove_member: z.object({ _membership: id, _reason: text }),
  admin_set_membership: z.object({ _membership: id, _status: z.enum(["active", "paused", "ended"]) }),
  admin_set_payment: z.object({
    _membership: id,
    _status: z.enum(["active", "past_due", "canceled", "paused", "complimentary"]),
    _renewal: date.nullish(),
  }),
  admin_set_role: z.object({
    _user: id,
    _role: z.enum(["applicant", "member", "chapter_leader", "epn_admin"]),
    _assign: z.boolean(),
    _chapter: optId,
  }),
  admin_update_report: z.object({
    _report: id,
    _status: z.enum(["new", "reviewing", "resolved"]),
    _action: z.string().max(32),
    _member: optId,
  }),
  confirm_partner_period: z.object({ _period: id }),
  create_partner_period: z.object({ _chapter: id, _starts: date, _ends: date, _groups: z.array(z.array(id).max(3)).max(500) }),
  delete_former_member_personal_data: z.object({ _user: id }),
  export_former_member_data: z.object({ _user: id }),
  mark_event_attendance: z.object({ _event: id, _user: id, _status: z.enum(["present", "absent", "excused"]) }),
  publish_standard: z.object({ _kind: z.enum(["confidentiality", "community"]), _body: text }),
  remove_demo_data: z.object({}).passthrough(),
  resolve_member_industry: z.object({ _chapter: id, _industry: optId, _name: z.string().max(255).nullish() }),
  review_application: z.object({
    _application: id,
    _decision: z.enum(["under_review", "more_info", "waitlisted", "approved", "declined"]),
    _note: optText,
  }),
  save_chapter: z.object({
    _id: optId,
    _name: z.string().max(255),
    _area: optText,
    _status: z.enum(["forming", "open", "full", "paused"]),
    _schedule: optText,
    _location: optText,
    _timezone: z.string().max(64),
    _capacity: z.number().int(),
    _price_cents: z.number().int().nullish(),
    _billing_period: z.string().max(64).nullish(),
  }),
  save_email_template: z.object({ _key: z.string().max(128), _subject: z.string().max(255), _body: text }),
  save_follow_up_settings: z.object({
    _days_without_signin: z.number().int(),
    _missed_checkins: z.number().int(),
    _missed_meetings: z.number().int(),
  }),
  save_industry: z.object({ _id: optId, _name: z.string().max(255), _merged_into: optId }),
  set_industry_seat: z.object({
    _seat: id,
    _status: z.enum(["open", "reserved", "occupied"]),
    _application: optId,
    _until: z.string().max(40).nullish(),
  }),
  has_role: z.object({ _user_id: id, _role: z.enum(["applicant", "member", "chapter_leader", "epn_admin"]) }),
  is_chapter_leader: z.object({ _uid: id, _chapter: id }),
} as const;

export type ActionName = keyof typeof actionSchemas;

export const runAction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((input: { name: ActionName; args: Record<string, unknown> }) =>
    z.object({ name: z.string().max(64), args: z.record(z.unknown()).default({}) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const schema = actionSchemas[data.name as ActionName];
    if (!schema) throw new Error("Unknown action");
    const parsed = schema.safeParse(data.args);
    if (!parsed.success) throw new Error("Some of the details were not valid. Check the form and try again.");
    const args = parsed.data as never;
    const act = await import("@/server/actions");
    const perm = await import("@/server/permissions");
    const { toWire } = await import("@/server/wire");
    const { db, user } = context;
    const uid = user.id;
    const tx = <T,>(fn: (t: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>) => db.transaction(fn);
    const a = args as Record<string, string>;
    let result: unknown = null;
    switch (data.name as ActionName) {
      case "add_application_note": result = await tx((t) => act.addApplicationNote(t, uid, args)); break;
      case "add_follow_up_note": result = await tx((t) => act.addFollowUpNote(t, uid, args)); break;
      case "admin_assign_open_member": result = await tx((t) => act.adminAssignOpenMember(t, uid, args)); break;
      case "admin_change_member_industry": result = await tx((t) => act.adminChangeMemberIndustry(t, uid, args)); break;
      case "admin_set_member_proxy": result = await tx((t) => act.adminSetMemberProxy(t, uid, args)); break;
      case "admin_engagement": result = await act.adminEngagement(db, uid, args); break;
      case "admin_move_member": result = await tx((t) => act.adminMoveMember(t, uid, args)); break;
      case "admin_record_payment": result = await tx((t) => act.adminRecordPayment(t, uid, args)); break;
      case "admin_remove_member": result = await tx((t) => act.adminRemoveMember(t, uid, args)); break;
      case "admin_set_membership": result = await tx((t) => act.adminSetMembership(t, uid, args)); break;
      case "admin_set_payment": result = await tx((t) => act.adminSetPayment(t, uid, args)); break;
      case "admin_set_role": result = await tx((t) => act.adminSetRole(t, uid, args)); break;
      case "admin_update_report": result = await tx((t) => act.adminUpdateReport(t, uid, args)); break;
      case "confirm_partner_period": result = await tx((t) => act.confirmPartnerPeriod(t, uid, args)); break;
      case "create_partner_period": result = await tx((t) => act.createPartnerPeriod(t, uid, args)); break;
      case "delete_former_member_personal_data": result = await tx((t) => act.deleteFormerMember(t, uid, args)); break;
      case "export_former_member_data": result = await act.exportFormerMemberData(db, uid, args); break;
      case "mark_event_attendance": result = await tx((t) => act.markEventAttendance(t, uid, args)); break;
      case "publish_standard": result = await tx((t) => act.publishStandard(t, uid, args)); break;
      case "remove_demo_data": result = await tx((t) => act.removeDemoData(t, uid)); break;
      case "resolve_member_industry": result = await tx((t) => act.resolveMemberIndustry(t, uid, args)); break;
      case "review_application": result = await tx((t) => act.reviewApplication(t, uid, args)); break;
      case "save_chapter": result = await tx((t) => act.saveChapter(t, uid, args)); break;
      case "save_email_template": result = await tx((t) => act.saveEmailTemplate(t, uid, args)); break;
      case "save_follow_up_settings": result = await tx((t) => act.saveFollowUpSettings(t, uid, args)); break;
      case "save_industry": result = await tx((t) => act.saveIndustry(t, uid, args)); break;
      case "set_industry_seat": result = await tx((t) => act.setIndustrySeat(t, uid, args)); break;
      // Read-only checks. Only answer about yourself unless you are an admin.
      case "has_role": {
        if (a["_user_id"] !== uid && !(await perm.isAdmin(db, uid))) throw new Error("Not allowed");
        result = await perm.hasRole(db, a["_user_id"]!, a["_role"] as "member");
        break;
      }
      case "is_chapter_leader": {
        if (a["_uid"] !== uid && !(await perm.isAdmin(db, uid))) throw new Error("Not allowed");
        result = await perm.isChapterLeader(db, a["_uid"]!, a["_chapter"]!);
        break;
      }
    }
    return toWire(result) as never;
  });

/**
 * Supabase-style helper so the screens keep their `{ data, error }` handling:
 *   const { data, error } = await rpc("review_application", { ... })
 */
export async function rpc<T = unknown>(
  name: ActionName,
  args: Record<string, unknown> = {},
): Promise<{ data: T | null; error: { message: string } | null }> {
  try {
    const data = (await runAction({ data: { name, args } })) as T;
    return { data, error: null };
  } catch (err) {
    return { data: null, error: { message: err instanceof Error ? err.message : "Something went wrong. Try again." } };
  }
}
