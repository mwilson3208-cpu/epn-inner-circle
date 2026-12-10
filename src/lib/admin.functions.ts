import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/middleware";
import type { AddMemberInput } from "@/server/members";

export const createMemberAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((input: AddMemberInput) =>
    z
      .object({
        email: z.string().max(320),
        fullName: z.string().max(255),
        chapterId: z.string().max(36),
        industryId: z.string().max(36),
        newIndustryName: z.string().max(255).optional(),
        businessName: z.string().max(255).optional(),
        phone: z.string().max(64).optional(),
        proxyFor: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { createMemberAccountCore } = await import("@/server/members");
    return createMemberAccountCore(context.db, context.user.id, data);
  });

// Expose only matches for the proposed import, never the account directory.
export const checkMemberImportEmails = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((input: { emails: string[]; chapterIds: string[] }) =>
    z
      .object({
        emails: z.array(z.string().max(320)).max(500),
        chapterIds: z.array(z.string().uuid()).min(1).max(500),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { checkImportEmailsCore } = await import("@/server/members");
    return checkImportEmailsCore(context.db, context.user.id, data);
  });

export const deleteFormerMemberAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((input: { userId: string }) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { deleteFormerMember } = await import("@/server/actions");
    await context.db.transaction((tx) => deleteFormerMember(tx, context.user.id, { _user: data.userId }));
    return { deleted: true };
  });

export const inviteAdmin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator((input: { fullName: string; email: string }) =>
    z.object({ fullName: z.string().max(255), email: z.string().max(320) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { inviteAdminCore } = await import("@/server/members");
    return inviteAdminCore(context.db, context.user.id, data);
  });
