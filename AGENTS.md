This app no longer uses Lovable or Supabase. It runs on Hostinger (Node.js) with MySQL.
The original Lovable export is kept for reference in docs/lovable-original/.

## Project rules
- Members-only app: public routes are only /auth and /reset-password; everything else lives under `_authenticated/`, and approved-member screens under `_authenticated/_member/` (its gate redirects applicants to /status).
- Privacy is enforced on the server: every server function checks access with src/server/permissions.ts before reading or writing member data. Never rely on hiding UI alone. MySQL has no row-level security, so a missing check is a data leak.
- Server-only code lives in src/server/ (the build blocks browser imports from there). Server functions in src/lib/*.functions.ts load it with dynamic imports inside handlers.
- Admin actions keep the names of the original database functions and are called with rpc("name", args) from src/lib/actions.functions.ts.
- When the chapter directory is built, peers must see other members with hidden contact fields masked; full profiles are for self, leaders, and admins.
- Demo rows carry `is_demo` (demo users use `@demo.epn.local`) so `remove_demo_data()` can delete them.
- Logo and monogram are files in public/ (see src/components/epn/Logo.tsx).
- Member creation resolves industries through an authenticated database function before creating accounts, then assigns through a locked open-seat check; this keeps seat-race protection with row locks inside one transaction.
- CSV imports parse and preview in the browser and call the same member-creation function per eligible row; account checks return only matching submitted emails after verifying chapter-management scope, preserving privacy and row-level failure isolation.
