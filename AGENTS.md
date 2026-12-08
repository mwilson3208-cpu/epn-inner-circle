<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Members-only app: public routes are only /auth and /reset-password; everything else lives under `_authenticated/`, and approved-member screens under `_authenticated/_member/` (its gate redirects applicants to /status).
- Privacy is enforced in the database with RLS via SECURITY DEFINER helpers (`can_access_chapter`, `can_read_conversation`, `can_view_owned`, etc.); never rely on hiding UI alone.
- Peers read other members only through `chapter_directory()` which masks hidden contact fields; the `profiles` table itself is readable only by self, leaders, and admins.
- Demo rows carry `is_demo` (demo users use `@demo.epn.local`) so `remove_demo_data()` can delete them.
- Logo and monogram are CDN asset pointers in src/assets; favicon/app icons are real files in public/.
- Member creation resolves industries through an authenticated database function before creating accounts, then assigns through a locked open-seat check; this keeps industry permissions and seat-race protection in the database.
- CSV imports parse and preview in the browser and call the same member-creation function per eligible row; account checks return only matching submitted emails after verifying chapter-management scope, preserving privacy and row-level failure isolation.
