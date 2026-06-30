import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/img/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        // path is everything after /api/public/img/
        const prefix = "/api/public/img/";
        const idx = url.pathname.indexOf(prefix);
        if (idx === -1) return new Response("Not found", { status: 404 });
        const path = decodeURIComponent(url.pathname.slice(idx + prefix.length));
        if (!path || path.includes("..")) return new Response("Not found", { status: 404 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage
          .from("profile-pictures")
          .download(path);
        if (error || !data) return new Response("Not found", { status: 404 });

        const ext = path.split(".").pop()?.toLowerCase() ?? "";
        const ct =
          ext === "png" ? "image/png" :
          ext === "jpg" || ext === "jpeg" ? "image/jpeg" :
          ext === "webp" ? "image/webp" :
          ext === "gif" ? "image/gif" :
          (data as Blob).type || "application/octet-stream";

        const buf = await (data as Blob).arrayBuffer();
        return new Response(buf, {
          status: 200,
          headers: {
            "content-type": ct,
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  },
});
