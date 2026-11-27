import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isAgentConfigured, processAgentRun, projectAgentModel } from "./agents.server";

export const getProjectAgentStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ configured: isAgentConfigured(), model: projectAgentModel() }));

/** Enqueue (idempotent by clientRequestId, quota reserved in the DB as the caller), then process. */
export const submitProjectAgentRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        projectId: z.string().uuid(),
        briefing: z.string().trim().min(10).max(8000),
        documentIds: z.array(z.string().uuid()).max(10),
        clientRequestId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!isAgentConfigured()) return { ok: false as const, error: "not_configured" };
    const { data: runId, error } = await context.supabase.rpc("enqueue_project_agent_run", {
      _project: data.projectId,
      _briefing: data.briefing,
      _document_ids: data.documentIds,
      _client_request_id: data.clientRequestId,
    });
    if (error || !runId) return { ok: false as const, error: error?.message ?? "failed" };
    const r = await processAgentRun(runId);
    return { ok: true as const, runId, status: r.status };
  });

/** Resume a run the caller can see (e.g. after closing the tab or a retryable failure). */
export const resumeProjectAgentRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ runId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: run } = await context.supabase.from("agent_runs").select("id").eq("id", data.runId).maybeSingle();
    if (!run) return { status: "forbidden" };
    return processAgentRun(run.id);
  });
