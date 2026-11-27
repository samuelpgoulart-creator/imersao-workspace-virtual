import { GatewayError, generateResponse } from "@lovable.dev/ai-gateway";

import { buildProjectAgentInput, parseProjectAgentOutput, PROJECT_AGENT_INSTRUCTIONS, projectAgentJsonSchema } from "@/modules/agents/project-agent";

/** Allowlist of models this agent may use; AGENT_PROJECTS_MODEL picks one. */
const MODELS = ["openai/gpt-6-astra"] as const;
type AgentModel = (typeof MODELS)[number];
export function projectAgentModel(): AgentModel {
  const want = process.env["AGENT_PROJECTS_MODEL"];
  return (MODELS as readonly string[]).includes(want ?? "") ? (want as AgentModel) : MODELS[0];
}
export const isAgentConfigured = () => Boolean(process.env["LOVABLE_API_KEY"]);

export const AGENT_TIMEOUT_MS = 60_000;
const LEASE_SECONDS = 120;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function extractText(res: unknown): string {
  const r = res as { output_text?: string; output?: { type: string; content?: { type: string; text?: string }[] }[] };
  if (typeof r.output_text === "string" && r.output_text) return r.output_text;
  return (r.output ?? [])
    .filter((o) => o.type === "message")
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text")
    .map((c) => c.text ?? "")
    .join("");
}

function classify(e: unknown): { code: string; retryable: boolean } {
  if (e instanceof GatewayError) {
    const name = e.constructor.name;
    if (name === "RateLimitError" || name === "TimeoutError" || name === "NetworkError") return { code: name, retryable: true };
    return { code: name, retryable: false }; // payment/permission/config/refusals: stop
  }
  if (e instanceof Error && e.name === "AbortError") return { code: "timeout", retryable: true };
  return { code: "internal_error", retryable: false };
}

/**
 * Processes one run. Safe to call concurrently or repeatedly: claim_agent_run uses a lease,
 * so only one caller works on it; a crashed or closed caller is recovered after the lease.
 */
export async function processAgentRun(runId: string): Promise<{ status: string }> {
  const db = await admin();
  const { data: claimed, error } = await db.rpc("claim_agent_run", { _run: runId, _lease_seconds: LEASE_SECONDS });
  const run = claimed?.[0];
  if (error || !run) return { status: "not_claimed" };
  const model = projectAgentModel();
  const t0 = Date.now();
  if (!isAgentConfigured()) {
    await db.rpc("fail_agent_run", { _run: run.id, _attempt: run.attempts, _model: model, _error: "not_configured", _retryable: false, _in: 0, _out: 0, _ms: 0 });
    return { status: "failed" };
  }
  // Documents re-checked against the run's own workspace and project (never trust stored ids blindly).
  const [{ data: project }, { data: docs }, { data: mems }] = await Promise.all([
    db.from("projects").select("name").eq("id", run.project_id).eq("workspace_id", run.workspace_id).single(),
    run.document_ids.length
      ? db.from("project_documents").select("title, body").in("id", run.document_ids).eq("project_id", run.project_id).eq("workspace_id", run.workspace_id)
      : Promise.resolve({ data: [] as { title: string; body: string }[] }),
    db.from("memberships").select("user_id").eq("workspace_id", run.workspace_id),
  ]);
  const ids = (mems ?? []).map((m) => m.user_id);
  const { data: profs } = ids.length ? await db.from("profiles").select("display_name").in("id", ids) : { data: [] };
  const input = buildProjectAgentInput({
    projectName: project?.name ?? "Projeto",
    briefing: run.briefing,
    team: (profs ?? []).map((p) => p.display_name),
    documents: docs ?? [],
  });
  let inTok = 0;
  let outTok = 0;
  try {
    const res = await generateResponse(
      {
        model,
        instructions: PROJECT_AGENT_INSTRUCTIONS,
        input,
        text: { format: { type: "json_schema", name: "project_plan", schema: projectAgentJsonSchema, strict: true } },
      },
      { signal: AbortSignal.timeout(AGENT_TIMEOUT_MS), runId: run.id, metadata: { agent: "projects" } },
    );
    const usage = (res as { usage?: { input_tokens?: number; output_tokens?: number } | null }).usage;
    inTok = usage?.input_tokens ?? 0;
    outTok = usage?.output_tokens ?? 0;
    const parsed = parseProjectAgentOutput(extractText(res));
    if (!parsed.ok) {
      const next = await db.rpc("fail_agent_run", { _run: run.id, _attempt: run.attempts, _model: model, _error: parsed.error, _retryable: true, _in: inTok, _out: outTok, _ms: Date.now() - t0 });
      return { status: next.data ?? "failed" };
    }
    await db.rpc("complete_agent_run", { _run: run.id, _attempt: run.attempts, _model: model, _result: parsed.value, _in: inTok, _out: outTok, _ms: Date.now() - t0 });
    return { status: "succeeded" };
  } catch (e) {
    const c = classify(e);
    console.error("project agent failed", run.id, c.code);
    const next = await db.rpc("fail_agent_run", { _run: run.id, _attempt: run.attempts, _model: model, _error: c.code, _retryable: c.retryable, _in: inTok, _out: outTok, _ms: Date.now() - t0 });
    return { status: next.data ?? "failed" };
  }
}

/** Recovers runs whose caller went away: queued, or running with an expired lease. Bounded per call. */
export async function sweepAgentRuns(limit = 3) {
  const db = await admin();
  const now = new Date().toISOString();
  const { data } = await db
    .from("agent_runs")
    .select("id")
    .or(`status.eq.queued,and(status.eq.running,lease_until.lt.${now})`)
    .lt("created_at", new Date(Date.now() - 30_000).toISOString())
    .order("created_at")
    .limit(limit);
  const out: string[] = [];
  for (const r of data ?? []) out.push((await processAgentRun(r.id)).status);
  return out;
}
