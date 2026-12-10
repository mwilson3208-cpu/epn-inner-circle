// Serves profile photos from the database. Only signed-in, approved members (and the owner) can see them.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/avatar/$userId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { ensureMigrated } = await import("@/server/db/migrate");
        const { getDb } = await import("@/server/db");
        const { currentUser } = await import("@/server/auth/session");
        const { readPhoto } = await import("@/server/profile");
        await ensureMigrated();
        const db = getDb();
        const viewer = await currentUser(db);
        if (!viewer) return new Response("Sign in required", { status: 401 });
        if (!/^[0-9a-f-]{36}$/i.test(params.userId)) return new Response("Not found", { status: 404 });
        const photo = await readPhoto(db, viewer.id, params.userId);
        if (!photo) return new Response("Not found", { status: 404 });
        return new Response(new Uint8Array(photo.data), {
          headers: {
            "Content-Type": photo.mime,
            "Cache-Control": "private, max-age=86400",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
