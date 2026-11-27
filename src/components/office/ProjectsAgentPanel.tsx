import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { getProjectAgentStatus, resumeProjectAgentRun, submitProjectAgentRun } from "@/lib/agents.functions";
import { formatInTimeZone } from "@/lib/time";
import { friendlyAgentError, projectAgentOutputSchema, runStatusLabel } from "@/modules/agents/project-agent";
import { membersQuery } from "@/modules/organizations/workspaces";

const field = "mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5";
const btn = "rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-60";
const primary = "rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60";
const taskStatus: Record<string, string> = { todo: "A fazer", doing: "Em andamento", done: "Concluída" };

function addDays(n: number | null) {
  if (n === null) return "";
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function ProjectsAgentPanel({ workspaceId, userId, role, timeZone }: { workspaceId: string; userId: string; role: string; timeZone: string }) {
  const qc = useQueryClient();
  const statusFn = useServerFn(getProjectAgentStatus);
  const submitFn = useServerFn(submitProjectAgentRun);
  const resumeFn = useServerFn(resumeProjectAgentRun);
  const status = useQuery({ queryKey: ["agent-status"], queryFn: () => statusFn(), staleTime: 60_000 });
  const members = useQuery(membersQuery(workspaceId));
  const [msg, setMsg] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string>("");

  const projects = useQuery({
    queryKey: ["projects", workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("id, name").eq("workspace_id", workspaceId).order("created_at");
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => {
    if (!projectId && projects.data?.[0]) setProjectId(projects.data[0].id);
  }, [projects.data, projectId]);

  const docs = useQuery({
    queryKey: ["project-docs", projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const { data, error } = await supabase.from("project_documents").select("id, title").eq("project_id", projectId).order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const tasks = useQuery({
    queryKey: ["tasks", projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const { data, error } = await supabase.from("tasks").select("id, title, status, assignee_id, due_date, source_run_id").eq("project_id", projectId).order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const runs = useQuery({
    queryKey: ["agent-runs", projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agent_runs")
        .select("id, status, attempts, max_attempts, error, result, result_version, approved_version, approved_at, created_at, requested_by, lease_until")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data;
    },
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === "queued" || r.status === "running") ? 3000 : false),
  });
  const quota = useQuery({
    queryKey: ["agent-quota", workspaceId],
    queryFn: async () => (await supabase.from("agent_quotas").select("runs_used, runs_limit").eq("workspace_id", workspaceId).maybeSingle()).data,
  });

  // Runs left behind (tab closed, retryable failure): resume once when the panel opens.
  useEffect(() => {
    const stuck = runs.data?.filter((r) => r.requested_by === userId && (r.status === "queued" || (r.status === "running" && r.lease_until && new Date(r.lease_until) < new Date())));
    stuck?.forEach((r) => void resumeFn({ data: { runId: r.id } }).then(() => qc.invalidateQueries({ queryKey: ["agent-runs", projectId] })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs.data?.map((r) => r.id + r.status).join()]);

  const refreshAll = () => {
    for (const k of [["projects", workspaceId], ["project-docs", projectId], ["tasks", projectId], ["agent-runs", projectId], ["agent-quota", workspaceId]]) void qc.invalidateQueries({ queryKey: k });
  };

  const [newProject, setNewProject] = useState("");
  const createProject = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_project", { _ws: workspaceId, _name: newProject });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => { setNewProject(""); setProjectId(id); refreshAll(); },
    onError: (e) => setMsg(friendlyAgentError(e)),
  });
  const [docTitle, setDocTitle] = useState("");
  const [docBody, setDocBody] = useState("");
  const addDoc = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("add_project_document", { _project: projectId, _title: docTitle, _body: docBody });
      if (error) throw error;
    },
    onSuccess: () => { setDocTitle(""); setDocBody(""); refreshAll(); },
    onError: (e) => setMsg(friendlyAgentError(e)),
  });

  const [briefing, setBriefing] = useState("");
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const submit = useMutation({
    mutationFn: () => submitFn({ data: { projectId, briefing, documentIds: selectedDocs, clientRequestId: requestId } }),
    onSuccess: (r) => {
      if (!r.ok) setMsg(r.error === "not_configured" ? "Agente não configurado." : friendlyAgentError(new Error(r.error)));
      else { setRequestId(crypto.randomUUID()); setBriefing(""); setSelectedDocs([]); setMsg(null); }
      refreshAll();
    },
    onError: () => { setMsg("Falha de rede. Reenviar usa o mesmo pedido e não duplica a execução."); refreshAll(); },
  });

  if (role === "guest") return <p className="mt-3 text-sm">Convidados não têm acesso a projetos.</p>;
  if (status.data && !status.data.configured) return <p className="mt-3 rounded-md border border-dashed border-border p-3 text-sm font-semibold">Agente não configurado</p>;

  const memberName = (id: string | null) => members.data?.find((m) => m.userId === id)?.displayName ?? "—";

  return (
    <div className="mt-3 space-y-4 text-sm">
      <p className="text-xs text-muted-foreground">
        Agente de IA. Propõe tarefas para revisão humana; não envia mensagens nem altera outros sistemas.
        {quota.data ? ` Cota do mês: ${quota.data.runs_used}/${quota.data.runs_limit} execuções.` : ""}
      </p>

      <div>
        <label className="block">
          <span className="text-muted-foreground">Projeto</span>
          <select className={field} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            {projects.data?.length ? null : <option value="">Nenhum projeto</option>}
            {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newProject.trim()) createProject.mutate(); }}>
          <input aria-label="Nome do novo projeto" className={field + " mt-0"} placeholder="Novo projeto" value={newProject} onChange={(e) => setNewProject(e.target.value)} maxLength={120} />
          <button className={btn} disabled={createProject.isPending}>Criar</button>
        </form>
      </div>

      {projectId && (
        <>
          <details className="rounded-md border border-border p-2">
            <summary className="cursor-pointer font-medium">Documentos do projeto ({docs.data?.length ?? 0})</summary>
            <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); addDoc.mutate(); }}>
              <input aria-label="Título do documento" className={field} placeholder="Título" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} maxLength={160} required />
              <textarea aria-label="Conteúdo do documento" className={field} rows={4} placeholder="Cole o texto (até 20.000 caracteres)" value={docBody} onChange={(e) => setDocBody(e.target.value)} maxLength={20000} required />
              <button className={btn} disabled={addDoc.isPending}>Adicionar documento</button>
            </form>
          </details>

          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
            <label className="block">
              <span className="text-muted-foreground">Briefing</span>
              <textarea className={field} rows={4} value={briefing} onChange={(e) => setBriefing(e.target.value)} minLength={10} maxLength={8000} required />
            </label>
            {docs.data && docs.data.length > 0 && (
              <fieldset>
                <legend className="text-muted-foreground">Documentos autorizados para esta análise</legend>
                {docs.data.map((d) => (
                  <label key={d.id} className="mt-1 flex items-center gap-2">
                    <input type="checkbox" checked={selectedDocs.includes(d.id)} onChange={(e) => setSelectedDocs(e.target.checked ? [...selectedDocs, d.id] : selectedDocs.filter((x) => x !== d.id))} />
                    {d.title}
                  </label>
                ))}
              </fieldset>
            )}
            <button className={primary} disabled={submit.isPending || briefing.trim().length < 10}>
              {submit.isPending ? "Agente trabalhando…" : "Gerar proposta"}
            </button>
          </form>

          {msg && <p role="status">{msg}</p>}

          <section aria-label="Execuções do agente" className="space-y-3">
            {runs.data?.map((r) => (
              <RunCard key={r.id} run={r} timeZone={timeZone} members={members.data ?? []} canApprove={r.requested_by === userId || role === "owner" || role === "admin"} onChanged={refreshAll} />
            ))}
          </section>

          <section aria-labelledby="tasks-h">
            <h4 id="tasks-h" className="font-semibold">Tarefas oficiais ({tasks.data?.length ?? 0})</h4>
            <ul className="mt-2 space-y-1">
              {tasks.data?.map((t) => (
                <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border p-2">
                  <div className="min-w-0">
                    <p className="truncate">{t.title}</p>
                    <p className="text-xs text-muted-foreground">{memberName(t.assignee_id)} · {t.due_date ?? "sem prazo"}{t.source_run_id ? " · via agente" : ""}</p>
                  </div>
                  <select aria-label={`Estado de ${t.title}`} className="rounded-md border border-input bg-background px-1 py-1 text-xs" value={t.status}
                    onChange={async (e) => { const { error } = await supabase.rpc("set_task_status", { _task: t.id, _status: e.target.value }); if (error) setMsg(friendlyAgentError(error)); refreshAll(); }}>
                    {Object.entries(taskStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

interface RunRow { id: string; status: string; attempts: number; max_attempts: number; error: string | null; result: unknown; result_version: number; approved_version: number | null; approved_at: string | null; created_at: string }
interface Draft { key: string; include: boolean; title: string; description: string; assigneeId: string; dueDate: string }

function RunCard({ run, timeZone, members, canApprove, onChanged }: { run: RunRow; timeZone: string; members: { userId: string; displayName: string }[]; canApprove: boolean; onChanged: () => void }) {
  const parsed = useMemo(() => projectAgentOutputSchema.safeParse(run.result), [run.result]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!parsed.success) return;
    setDrafts(parsed.data.tasks.map((t) => ({
      key: t.key, include: true, title: t.title, description: t.description,
      assigneeId: members.find((m) => m.displayName === t.suggestedAssignee)?.userId ?? "",
      dueDate: addDays(t.suggestedDueInDays),
    })));
  }, [parsed, members]);
  const approve = useMutation({
    mutationFn: async () => {
      const items = drafts.filter((d) => d.include && d.title.trim()).map(({ key, title, description, assigneeId, dueDate }) => ({ key, title, description, assigneeId, dueDate }));
      const { data, error } = await supabase.rpc("approve_agent_run", { _run: run.id, _version: run.result_version, _items: items });
      if (error) throw error;
      return data;
    },
    onSuccess: (n) => { setMsg(n ? `${n} tarefa(s) criada(s).` : "Já aprovada; nenhuma tarefa duplicada."); onChanged(); },
    onError: (e) => { setMsg(friendlyAgentError(e)); onChanged(); },
  });
  const cancel = async () => {
    const { error } = await supabase.rpc("cancel_agent_run", { _run: run.id });
    if (error) setMsg(friendlyAgentError(error));
    onChanged();
  };
  const set = (i: number, patch: Partial<Draft>) => setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const active = run.status === "queued" || run.status === "running";

  return (
    <article className="rounded-md border border-border p-3">
      <p className="font-medium">
        {runStatusLabel[run.status] ?? run.status} · {formatInTimeZone(run.created_at, timeZone)} · tentativa {run.attempts}/{run.max_attempts}
        {run.approved_at ? " · Aprovada" : ""}
      </p>
      {run.status === "queued" && run.error && <p className="text-xs text-muted-foreground">Nova tentativa agendada após: {run.error}</p>}
      {run.status === "failed" && <p className="text-xs">Erro: {run.error === "not_configured" ? "Agente não configurado" : run.error}</p>}
      {active && <button className={btn + " mt-2"} onClick={() => void cancel()}>Cancelar</button>}
      {run.status === "succeeded" && parsed.success && (
        <div className="mt-2 space-y-2">
          <p>{parsed.data.summary}</p>
          {parsed.data.gaps.length > 0 && (
            <div><p className="font-medium">Lacunas</p><ul className="list-disc pl-5">{parsed.data.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul></div>
          )}
          <p className="font-medium">Tarefas propostas {run.approved_at ? "(aprovadas)" : "— revise antes de aprovar"}</p>
          <ul className="space-y-2">
            {drafts.map((d, i) => (
              <li key={d.key} className="rounded-md border border-border p-2">
                <label className="flex items-center gap-2"><input type="checkbox" checked={d.include} disabled={Boolean(run.approved_at)} onChange={(e) => set(i, { include: e.target.checked })} /> Incluir</label>
                <input aria-label="Título da tarefa" className={field} value={d.title} disabled={Boolean(run.approved_at)} onChange={(e) => set(i, { title: e.target.value })} maxLength={200} />
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <select aria-label="Responsável" className={field} value={d.assigneeId} disabled={Boolean(run.approved_at)} onChange={(e) => set(i, { assigneeId: e.target.value })}>
                    <option value="">Sem responsável</option>
                    {members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}
                  </select>
                  <input aria-label="Prazo" type="date" className={field} value={d.dueDate} disabled={Boolean(run.approved_at)} onChange={(e) => set(i, { dueDate: e.target.value })} />
                </div>
              </li>
            ))}
          </ul>
          {canApprove && !run.approved_at && (
            <button className={primary} disabled={approve.isPending || !drafts.some((d) => d.include)} onClick={() => approve.mutate()}>
              Aprovar e criar tarefas
            </button>
          )}
        </div>
      )}
      {run.status === "succeeded" && !parsed.success && <p className="text-xs">Resultado inválido; não pode ser aprovado.</p>}
      {msg && <p role="status" className="mt-1">{msg}</p>}
    </article>
  );
}
