import { createFileRoute } from "@tanstack/react-router";

/** Public liveness/readiness for uptime monitors. Returns no private data. */
export const Route = createFileRoute("/api/public/health")({
  server: {
    handlers: {
      GET: async () => {
        const started = Date.now();
        let db = "ok";
        try {
          const url = process.env["SUPABASE_URL"];
          const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
          if (!url || !key) db = "unconfigured";
          else {
            const r = await fetch(`${url}/rest/v1/`, { headers: { apikey: key }, signal: AbortSignal.timeout(3000) });
            if (!r.ok && r.status !== 401 && r.status !== 404) db = "degraded";
          }
        } catch {
          db = "down";
        }
        const calls = process.env["LIVEKIT_URL"] ? "configured" : "unconfigured";
        const status = db === "ok" ? 200 : 503;
        return Response.json({ status: db === "ok" ? "ok" : "degraded", db, calls, ms: Date.now() - started }, { status, headers: { "cache-control": "no-store" } });
      },
    },
  },
});
