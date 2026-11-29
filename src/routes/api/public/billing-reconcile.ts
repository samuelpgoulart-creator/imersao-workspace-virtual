import { createFileRoute } from "@tanstack/react-router";

import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Scheduled billing sweep (cron secret required): suspends orgs whose 7-day grace ended, then re-syncs delinquent ones. */
export const Route = createFileRoute("/api/public/billing-reconcile")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { enforceGrace } = await import("@/lib/billing.server");
        const suspended = await enforceGrace();
        return Response.json({ suspended });
      },
    },
  },
});
