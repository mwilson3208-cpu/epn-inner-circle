import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/epn/Logo";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in | EPN Inner Circle" },
      { name: "description", content: "Sign in to the EPN Inner Circle, or create an account to apply." },
      { property: "og:title", content: "Sign in | EPN Inner Circle" },
      { property: "og:description", content: "Sign in to the EPN Inner Circle, or create an account to apply." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot" | "check-email";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: "/home", replace: true });
      } else if (mode === "signup") {
        const fullName = String(f.get("full_name") ?? "").trim();
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: fullName } },
        });
        if (error) throw error;
        setMode("check-email");
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Check your email for a link to reset your password.");
        setMode("signin");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === "signin" ? "Sign in" : mode === "signup" ? "Create your account to apply" : mode === "forgot" ? "Reset your password" : "Confirm your email";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10">
      <Logo width={300} />
      <div className="mt-8 w-full max-w-sm rounded-xl border border-border bg-card p-6">
        <p className="eyebrow">Members only</p>
        <h1 className="mt-2 text-2xl">{title}</h1>
        <div className="gold-rule mt-4 mb-6" />

        {mode === "check-email" ? (
          <div className="space-y-4">
            <p className="text-muted-foreground">
              We sent a confirmation link to your email. Open it to finish creating your account, then sign in to submit your application.
            </p>
            <Button variant="outline" className="w-full" onClick={() => setMode("signin")}>
              Back to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {mode === "signup" && (
              <div className="space-y-2">
                <Label htmlFor="full_name">Full name</Label>
                <Input id="full_name" name="full_name" autoComplete="name" required />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            {mode !== "forgot" && (
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  minLength={8}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                />
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Please wait" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
            </Button>
          </form>
        )}

        {mode !== "check-email" && (
          <div className="mt-6 space-y-2 text-sm">
            {mode === "signin" && (
              <>
                <button type="button" className="tap block text-primary hover:text-primary-hover" onClick={() => setMode("forgot")}>
                  Forgot your password?
                </button>
                <p className="text-muted-foreground">
                  Not a member yet?{" "}
                  <button type="button" className="tap text-primary hover:text-primary-hover" onClick={() => setMode("signup")}>
                    Apply
                  </button>
                </p>
              </>
            )}
            {mode !== "signin" && (
              <button type="button" className="tap text-primary hover:text-primary-hover" onClick={() => setMode("signin")}>
                Back to sign in
              </button>
            )}
          </div>
        )}
      </div>
      <p className="mt-6 max-w-sm text-center text-sm text-muted-foreground">
        Membership is by application. Each chapter holds one seat per industry.
      </p>
    </main>
  );
}
