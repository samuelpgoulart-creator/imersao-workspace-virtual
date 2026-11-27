import { createFileRoute } from "@tanstack/react-router";

import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Durable worker sweep (pg_cron): recovers queued runs and expired leases. Cron secret required. */
export const Route = createFileRoute("/api/public/agent-worker")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { sweepAgentRuns } = await import("@/lib/agents.server");
        const results = await sweepAgentRuns(3);
        return Response.json({ processed: results.length });
      },
    },
  },
});
