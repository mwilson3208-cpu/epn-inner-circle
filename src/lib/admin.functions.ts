import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeIndustryName } from "@/lib/member-industries";
import { z } from "zod";

type AddMemberInput = {
  email: string;
  fullName: string;
  chapterId: string;
  industryId: string;
  newIndustryName?: string;
  businessName?: string;
  phone?: string;
};

export const createMemberAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AddMemberInput) => input)
  .handler(async ({ data, context }) => {
    const email = data.email.trim().toLowerCase();
    const fullName = data.fullName.trim();
    const newIndustryName = data.newIndustryName === undefined ? null : normalizeIndustryName(data.newIndustryName);
    if (!/^\S+@\S+\.\S+$/.test(email) || !fullName || !data.chapterId || (!data.industryId && newIndustryName === null)) {
      throw new Error("Enter a full name, valid email, chapter, and industry seat.");
    }
    if (newIndustryName === "") throw new Error("New industry name is required.");
    const { data: isAdmin, error: adminError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "epn_admin",
    });
    if (adminError) throw adminError;
    if (newIndustryName !== null && !isAdmin) throw new Error("EPN Administrator access required to add an industry.");
    if (!isAdmin) {
      const { data: leads, error: leaderError } = await context.supabase.rpc("is_chapter_leader", {
        _uid: context.userId,
        _chapter: data.chapterId,
      });
      if (leaderError) throw leaderError;
      if (!leads) throw new Error("You do not manage this chapter.");
    }

    const { data: industryId, error: industryError } = await context.supabase.rpc("resolve_member_industry", {
      _chapter: data.chapterId,
      ...(data.industryId ? { _industry: data.industryId } : {}),
      ...(newIndustryName !== null ? { _name: newIndustryName } : {}),
    });
    if (industryError) throw new Error(industryError.message);
    if (!industryId) throw new Error("Choose an open industry seat.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const password = `${crypto.randomUUID()}Aa1`;
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError) throw createError;
    if (!created.user) throw new Error("The account could not be created.");

    if (data.businessName !== undefined || data.phone !== undefined) {
      const { error: profileError } = await supabaseAdmin.from("profiles").update({
        ...(data.businessName !== undefined ? { business_name: data.businessName.trim() } : {}),
        ...(data.phone !== undefined ? { phone: data.phone.trim() } : {}),
      }).eq("id", created.user.id);
      if (profileError) {
        await supabaseAdmin.auth.admin.deleteUser(created.user.id);
        throw new Error(profileError.message);
      }
    }

    const { error: assignError } = await context.supabase.rpc("admin_assign_open_member", {
      _user: created.user.id,
      _chapter: data.chapterId,
      _industry: industryId,
    });
    if (assignError) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      throw new Error(assignError.message);
    }
    return { userId: created.user.id, emailSent: false };
  });

// Expose only matches for the proposed import, never the account directory.
export const checkMemberImportEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { emails: string[]; chapterIds: string[] }) => z.object({
    emails: z.array(z.string().max(320)).max(500),
    chapterIds: z.array(z.string().uuid()).min(1).max(500),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "epn_admin" });
    if (error) throw error;
    if (!isAdmin) {
      for (const chapter of new Set(data.chapterIds)) {
        const { data: leads, error: leaderError } = await context.supabase.rpc("is_chapter_leader", { _uid: context.userId, _chapter: chapter });
        if (leaderError) throw leaderError;
        if (!leads) throw new Error("You do not manage this chapter.");
      }
    }
    const requested = new Set(data.emails.map((email) => email.trim().toLowerCase()));
    const matches: string[] = [];
    if (!isAdmin) {
      // Chapter Leaders only learn about accounts they can already see (their own chapters' members).
      const { data: visible, error: profileError } = await context.supabase.from("profiles").select("email").not("email", "is", null);
      if (profileError) throw profileError;
      for (const row of visible ?? []) {
        const email = row.email?.toLowerCase();
        if (email && requested.has(email)) matches.push(email);
      }
      return matches;
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    for (let page = 1; ; page += 1) {
      const { data: accounts, error: accountError } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      if (accountError) throw accountError;
      for (const account of accounts.users) {
        const email = account.email?.toLowerCase();
        if (email && requested.has(email)) matches.push(email);
      }
      if (accounts.users.length < 1000) break;
    }
    return matches;
  });

export const deleteFormerMemberAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: adminError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "epn_admin",
    });
    if (adminError) throw adminError;
    if (!isAdmin) throw new Error("EPN Administrator access required.");

    const { error: deleteDataError } = await context.supabase.rpc("delete_former_member_personal_data", { _user: data.userId });
    if (deleteDataError) throw deleteDataError;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: deleteUserError } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (deleteUserError) throw deleteUserError;
    return { deleted: true };
  });
