import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { resetPassword } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/epn/Logo";

export const Route = createFileRoute("/reset-password")({
  validateSearch: z.object({ token: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Set a new password | EPN Inner Circle" },
      { name: "description", content: "Choose a new password for your EPN Inner Circle account." },
      { property: "og:title", content: "Set a new password | EPN Inner Circle" },
      { property: "og:description", content: "Choose a new password for your EPN Inner Circle account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { token } = Route.useSearch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    setBusy(true);
    setError(null);
    try {
      await resetPassword({ data: { token: token ?? "", password } });
    } catch (err) {
      setBusy(false);
      return setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    }
    setBusy(false);
    queryClient.clear();
    toast.success("Your password has been updated.");
    navigate({ to: "/home", replace: true });
  }

  if (!token) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10">
        <Logo width={260} />
        <div className="mt-8 w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6">
          <h1 className="text-2xl">This link is not complete</h1>
          <p className="text-muted-foreground">Open the link from your email again, or ask for a new one from the sign-in page.</p>
          <Button className="w-full" asChild><Link to="/auth">Back to sign in</Link></Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10">
      <Logo width={260} />
      <form onSubmit={onSubmit} className="mt-8 w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6">
        <h1 className="text-2xl">Set a new password</h1>
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <Input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Saving" : "Save password"}
        </Button>
      </form>
    </main>
  );
}
