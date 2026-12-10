import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  Home, Users, MessagesSquare, Mail, Target, CalendarDays, HandHelping, Megaphone,
  Menu, User, Bell, Receipt, ScrollText, Flag, LogOut, ShieldCheck,
} from "lucide-react";
import { signOut as serverSignOut } from "@/lib/auth.functions";
import { meQuery, isLeaderOrAdmin } from "@/lib/session";
import { Logo, Monogram } from "./Logo";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NavItem = { to: string; label: string; icon: typeof Home };

export const MEMBER_NAV: NavItem[] = [
  { to: "/home", label: "My Inner Circle", icon: Home },
  { to: "/chapter", label: "Chapter", icon: Users },
  { to: "/chat", label: "Chat", icon: MessagesSquare },
  { to: "/messages", label: "Messages", icon: Mail },
  { to: "/accountability", label: "Accountability", icon: Target },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/requests", label: "Requests", icon: HandHelping },
  { to: "/announcements", label: "Announcements", icon: Megaphone },
];

const PROFILE_NAV: NavItem[] = [
  { to: "/profile", label: "My profile", icon: User },
  { to: "/notifications", label: "Notification settings", icon: Bell },
  { to: "/billing", label: "Billing", icon: Receipt },
  { to: "/standards", label: "Community standards", icon: ScrollText },
  { to: "/report", label: "Report a concern", icon: Flag },
];

const TABS: NavItem[] = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/chat", label: "Chat", icon: MessagesSquare },
  { to: "/messages", label: "Messages", icon: Mail },
  { to: "/accountability", label: "Accountability", icon: Target },
];

const linkBase =
  "tap flex items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground";
const linkActive = "bg-card text-primary hover:text-primary";

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useSuspenseQuery(meQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const showAdmin = me ? isLeaderOrAdmin(me.roles) : false;

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await serverSignOut();
    navigate({ to: "/auth", replace: true });
  }

  const initials = (me?.fullName || me?.email || "?").split(/\s+/).filter((s) => /^[A-Za-z]/.test(s)).map((s) => s[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="px-3 pt-4">
          <Logo width={220} />
        </div>
        <div className="gold-rule mx-5 my-3" />
        <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3">
          {MEMBER_NAV.map((n) => (
            <Link key={n.to} to={n.to} className={linkBase} activeProps={{ className: linkActive }}>
              <n.icon className="size-5" aria-hidden />
              {n.label}
            </Link>
          ))}
          {showAdmin && (
            <>
              <p className="eyebrow px-3 pt-5 pb-1">Admin</p>
              <Link to="/admin" className={linkBase} activeProps={{ className: linkActive }}>
                <ShieldCheck className="size-5" aria-hidden />
                Admin
              </Link>
            </>
          )}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <DropdownMenu>
            <DropdownMenuTrigger className="tap flex w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-card">
              <MemberAvatar userId={me?.userId} version={me?.photoVersion} initials={initials} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{me?.fullName || me?.email}</span>
                <span className="block truncate text-xs text-muted-foreground">{me?.chapterName ?? "No chapter yet"}</span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {PROFILE_NAV.map((n) => (
                <DropdownMenuItem key={n.to} asChild>
                  <Link to={n.to} className="tap flex items-center gap-2">
                    <n.icon className="size-4" aria-hidden />
                    {n.label}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={signOut} className="tap flex items-center gap-2">
                <LogOut className="size-4" aria-hidden />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background px-4 py-2 md:hidden">
        <Link to="/home" aria-label="My Inner Circle" className="tap flex items-center">
          <Monogram size={36} />
        </Link>
        <span className="eyebrow">{me?.chapterName ?? "The Inner Circle"}</span>
        <Link to="/profile" aria-label="My profile" className="tap flex items-center">
          <MemberAvatar userId={me?.userId} version={me?.photoVersion} initials={initials} />
        </Link>
      </header>

      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 md:px-10 md:pt-10 md:pb-12">{children}</main>

      {/* Mobile bottom tabs */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className="tap flex flex-col items-center justify-center gap-1 py-2 text-[11px] text-muted-foreground"
            activeProps={{ className: "text-primary" }}
          >
            <t.icon className="size-5" aria-hidden />
            {t.label}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="tap flex flex-col items-center justify-center gap-1 py-2 text-[11px] text-muted-foreground"
        >
          <Menu className="size-5" aria-hidden />
          More
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto border-border bg-background">
          <SheetHeader>
            <SheetTitle className="eyebrow text-left">More</SheetTitle>
          </SheetHeader>
          <div className="mt-2 space-y-1" onClick={() => setMoreOpen(false)}>
            {MEMBER_NAV.filter((n) => !TABS.some((t) => t.to === n.to)).map((n) => (
              <Link key={n.to} to={n.to} className={linkBase}>
                <n.icon className="size-5" aria-hidden />
                {n.label}
              </Link>
            ))}
            {showAdmin && (
              <Link to="/admin" className={linkBase}>
                <ShieldCheck className="size-5" aria-hidden />
                Admin
              </Link>
            )}
            <div className="gold-rule my-3" />
            {PROFILE_NAV.map((n) => (
              <Link key={n.to} to={n.to} className={linkBase}>
                <n.icon className="size-5" aria-hidden />
                {n.label}
              </Link>
            ))}
            <button type="button" onClick={signOut} className={`${linkBase} w-full`}>
              <LogOut className="size-5" aria-hidden />
              Sign out
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function MemberAvatar({ userId, version, initials }: { userId: string | undefined; version: number | null | undefined; initials: string }) {
  if (userId && version) {
    return <img src={`/api/avatar/${userId}?v=${version}`} alt="" className="size-9 shrink-0 rounded-full border border-primary object-cover" />;
  }
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary text-xs font-semibold text-primary" aria-hidden>
      {initials}
    </span>
  );
}
