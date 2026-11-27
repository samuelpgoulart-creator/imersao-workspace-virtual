import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent, type ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";
import { exportWorkspace, provisionWorkspace, requestClosure, setWorkspaceStatus } from "@/lib/admin.functions";
import { friendlyError } from "@/lib/errors";
import { DEFAULT_TIME_ZONE, formatInTimeZone } from "@/lib/time";
import { getActiveWorkspaceId } from "@/modules/organizations/workspaces";
import { accentLabel, retentionPolicy, statusLabel, templateLabel, usageLevel } from "@/modules/operations/tenancy";

const btn = "inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary disabled:opacity-50";
const primary = "inline-flex items-center justify-center rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50";
const field = "mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm";

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await (supabase.rpc as unknown as (n: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(name, args);
  if (error) throw error;
  return data;
}

interface Usage { members: number; max_members: number; classes: number; max_classes: number; agent_runs_month: number; agent_runs_limit: number; agent_tokens_month: number; messages_month: number; lessons_month: number }

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4 text-sm">
      <h2 className="text-lg">{title}</h2>
      {children}
    </section>
  );
}

function UsageTable({ wsId }: { wsId: string }) {
  const q = useQuery({
    queryKey: ["usage", wsId],
    queryFn: async () => ((await rpc("workspace_usage", { _ws: wsId })) as Usage[])[0] ?? null,
  });
  const u = q.data;
  if (q.isError) return <p className="text-muted-foreground">{friendlyError(q.error)}</p>;
  if (!u) return <p role="status">Carregando uso…</p>;
  const row = (label: string, used: number, max: number | null) => {
    const lvl = max == null ? "ok" : usageLevel(used, max);
    return (
      <tr className="border-t border-border">
        <td className="py-1">{label}</td>
        <td>{used}{max != null ? ` / ${max}` : ""}</td>
        <td>{lvl === "full" ? "Limite atingido" : lvl === "warn" ? "Acima de 80%" : "Dentro do limite"}</td>
      </tr>
    );
  };
  return (
    <table className="w-full text-left">
      <thead><tr><th className="py-1">Medida</th><th>Uso</th><th>Situação</th></tr></thead>
      <tbody>
        {row("Membros", u.members, u.max_members)}
        {row("Turmas", u.classes, u.max_classes)}
        {row("Execuções do agente (mês)", u.agent_runs_month, u.agent_runs_limit)}
        {row("Tokens de IA (mês)", Number(u.agent_tokens_month), null)}
        {row("Mensagens (mês)", u.messages_month, null)}
        {row("Aulas ao vivo (mês)", u.lessons_month, null)}
      </tbody>
    </table>
  );
}

export function AdminApp() {
  const { userId } = useRouteContext({ from: "/_authenticated" });
  const isOperator = useQuery({
    queryKey: ["is-operator", userId],
    queryFn: async () => Boolean(await rpc("has_role", { _user_id: userId, _role: "platform_admin" })),
  });
  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <p className="min-w-0 truncate"><span className="font-heading font-semibold">Imersão Workspace</span><span className="text-muted-foreground"> · Administração</span></p>
          <Link to="/organizacoes" className={btn}>Organizações</Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-6">
        <h1 className="text-2xl">Administração</h1>
        <OwnOrganization />
        {isOperator.data ? <Platform /> : <p className="text-muted-foreground">A área da plataforma aparece só para operadores autorizados.</p>}
        <Section title="Política de retenção">
          <table className="w-full text-left">
            <thead><tr><th className="py-1">Categoria</th><th>Retenção</th></tr></thead>
            <tbody>{retentionPolicy.map((r) => <tr key={r.category} className="border-t border-border"><td className="py-1">{r.category}</td><td>{r.rule}</td></tr>)}</tbody>
          </table>
        </Section>
      </main>
    </div>
  );
}

function OwnOrganization() {
  const qc = useQueryClient();
  const [wsId] = useState(() => getActiveWorkspaceId());
  const [msg, setMsg] = useState<string | null>(null);
  const exportFn = useServerFn(exportWorkspace);
  const closeFn = useServerFn(requestClosure);
  const ws = useQuery({
    queryKey: ["ws-admin", wsId],
    enabled: Boolean(wsId),
    queryFn: async () => {
      const { data, error } = await supabase.from("workspaces").select("id, name, display_name, accent_key, enabled_modes, status, template_key, purge_after").eq("id", wsId!).maybeSingle();
      if (error) throw error;
      const { data: role } = await supabase.from("memberships").select("role").eq("workspace_id", wsId!).eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "").maybeSingle();
      return data ? { ...data, myRole: role?.role ?? null } : null;
    },
  });
  if (!wsId) return <Section title="Sua organização"><p>Selecione uma organização em <Link to="/organizacoes" className="underline">Organizações</Link>.</p></Section>;
  const w = ws.data;
  if (!w) return <Section title="Sua organização"><p className="text-muted-foreground">{ws.isPending ? "Carregando…" : "Sem acesso administrativo a esta organização."}</p></Section>;
  const isOwner = w.myRole === "owner";
  if (!isOwner && w.myRole !== "admin") return <Section title="Sua organização"><p className="text-muted-foreground">Apenas donos e administradores veem esta área.</p></Section>;
  const reload = () => void qc.invalidateQueries({ queryKey: ["ws-admin", wsId] });
  return (
    <Section title={`Sua organização: ${w.display_name ?? w.name}`}>
      <p>Estado: <strong>{statusLabel[w.status] ?? w.status}</strong> · Modelo: {templateLabel[w.template_key] ?? w.template_key} · Modos ativos: {w.enabled_modes.map((m) => (m === "work" ? "Trabalho" : "Ensino")).join(", ")} (definidos pelo plano)</p>
      {w.status === "offboarding" && w.purge_after && <p role="status">Desligamento solicitado. Acesso bloqueado; expurgo a partir de {formatInTimeZone(w.purge_after, DEFAULT_TIME_ZONE)}.</p>}
      {w.status === "active" && <UsageTable wsId={wsId} />}
      {isOwner && w.status === "active" && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            rpc("update_workspace_branding", { _ws: wsId, _display_name: String(f.get("dn") ?? ""), _accent: String(f.get("accent")) }).then(() => { setMsg("Personalização salva."); reload(); }).catch((err: unknown) => setMsg(friendlyError(err)));
          }}
        >
          <label className="block">Nome de exibição<input name="dn" defaultValue={w.display_name ?? ""} maxLength={80} className={field} /></label>
          <label className="block">Cor de destaque (paleta da marca)
            <select name="accent" defaultValue={w.accent_key} className={field}>
              {Object.entries(accentLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <button className={btn}>Salvar personalização</button>
        </form>
      )}
      {isOwner && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btn}
            onClick={() =>
              exportFn({ data: { workspaceId: wsId } })
                .then(({ json }) => {
                  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `exportacao-${w.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  setMsg("Exportação gerada (dados desta organização apenas).");
                })
                .catch((err: unknown) => setMsg(friendlyError(err)))
            }
          >
            Exportar dados da organização
          </button>
          {w.status === "offboarding" && (
            <button type="button" className={btn} onClick={() => rpc("cancel_workspace_closure", { _ws: wsId }).then(() => { setMsg("Desligamento cancelado."); reload(); }).catch((err: unknown) => setMsg(friendlyError(err)))}>
              Cancelar desligamento
            </button>
          )}
        </div>
      )}
      {isOwner && w.status === "active" && (
        <details>
          <summary className="cursor-pointer font-semibold">Desligar organização</summary>
          <form
            className="mt-2 space-y-2"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("confirm") ?? "");
              closeFn({ data: { workspaceId: wsId, confirmName: name } }).then(() => { setMsg("Desligamento solicitado."); reload(); }).catch((err: unknown) => setMsg(friendlyError(err)));
            }}
          >
            <p>O acesso de todos é bloqueado na hora e as chamadas são encerradas. Os dados ficam 30 dias para exportação ou cancelamento e depois podem ser expurgados. Cópias em backups diários expiram em até cerca de 14 dias após o expurgo.</p>
            <label className="block">Digite o nome exato da organização para confirmar<input name="confirm" required className={field} /></label>
            <button className={btn}>Solicitar desligamento</button>
          </form>
        </details>
      )}
      {msg && <p role="status">{msg}</p>}
    </Section>
  );
}

function Platform() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const provisionFn = useServerFn(provisionWorkspace);
  const statusFn = useServerFn(setWorkspaceStatus);
  const orgs = useQuery({
    queryKey: ["platform-orgs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("workspaces").select("id, name, status, template_key, enabled_modes, purge_after, created_at, plan:workspace_plans(max_members, max_classes, agent_runs_month, billing_note)").order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const audit = useQuery({
    queryKey: ["platform-audit"],
    queryFn: async () => {
      const { data, error } = await supabase.from("admin_audit").select("id, workspace_id, action, created_at").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });
  const reload = () => { void qc.invalidateQueries({ queryKey: ["platform-orgs"] }); void qc.invalidateQueries({ queryKey: ["platform-audit"] }); };
  const run = (p: Promise<unknown>, ok: string) => p.then(() => { setMsg(ok); reload(); }).catch((e: unknown) => setMsg(friendlyError(e)));
  return (
    <Section title="Plataforma (operadores)">
      <p className="text-muted-foreground">Piloto com cobrança manual: os limites abaixo são aplicados pelo servidor; nada é cobrado automaticamente.</p>
      <form
        className="grid gap-2 sm:grid-cols-4"
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          provisionFn({ data: { name: String(f.get("name")), template: String(f.get("tpl")) as "work", ownerEmail: String(f.get("email")), timeZone: String(f.get("tz")) } })
            .then((r) => {
              form.reset();
              setInvite(`${window.location.origin}/convite/${r.ownerToken}`);
              setMsg("Organização provisionada. Envie o convite ao dono (válido por 7 dias, só para o e-mail informado).");
              reload();
            })
            .catch((err: unknown) => setMsg(friendlyError(err)));
        }}
      >
        <h3 className="font-semibold sm:col-span-4">Provisionar organização</h3>
        <label className="block">Nome<input name="name" required maxLength={120} className={field} /></label>
        <label className="block">Modelo
          <select name="tpl" className={field}>{Object.entries(templateLabel).filter(([k]) => k !== "custom").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="block">E-mail do dono<input name="email" type="email" required className={field} /></label>
        <label className="block">Fuso<input name="tz" defaultValue={DEFAULT_TIME_ZONE} required className={field} /></label>
        <button className={`${primary} sm:col-span-4 sm:justify-self-start`}>Provisionar</button>
      </form>
      {invite && <p className="break-all rounded-md border border-border p-2">Convite do dono: <code>{invite}</code></p>}

      <ul className="space-y-3">
        {orgs.data?.map((o) => {
          const plan = Array.isArray(o.plan) ? o.plan[0] : o.plan;
          return (
            <li key={o.id} className="space-y-2 rounded-md border border-border p-3">
              <p className="font-medium">{o.name} · {statusLabel[o.status] ?? o.status} · {templateLabel[o.template_key] ?? o.template_key}</p>
              {o.status === "active" && <UsageTable wsId={o.id} />}
              {plan && (
                <form
                  className="grid gap-2 sm:grid-cols-6"
                  onSubmit={(e: FormEvent<HTMLFormElement>) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    const modes = ["work", "teaching"].filter((m) => f.get(`mode-${m}`));
                    void run(rpc("set_workspace_plan", { _ws: o.id, _members: Number(f.get("m")), _classes: Number(f.get("c")), _runs: Number(f.get("r")), _modes: modes, _note: String(f.get("note") ?? "") }), "Plano atualizado.");
                  }}
                >
                  <label className="block">Membros<input name="m" type="number" min={1} defaultValue={plan.max_members} className={field} /></label>
                  <label className="block">Turmas<input name="c" type="number" min={0} defaultValue={plan.max_classes} className={field} /></label>
                  <label className="block">Agente/mês<input name="r" type="number" min={0} defaultValue={plan.agent_runs_month} className={field} /></label>
                  <fieldset className="block"><legend>Modos</legend>
                    <label className="mr-2"><input type="checkbox" name="mode-work" defaultChecked={o.enabled_modes.includes("work")} /> Trabalho</label>
                    <label><input type="checkbox" name="mode-teaching" defaultChecked={o.enabled_modes.includes("teaching")} /> Ensino</label>
                  </fieldset>
                  <label className="block sm:col-span-2">Nota de cobrança manual<input name="note" defaultValue={plan.billing_note} maxLength={500} className={field} /></label>
                  <button className={`${btn} sm:justify-self-start`}>Salvar plano</button>
                </form>
              )}
              <div className="flex flex-wrap gap-2">
                {o.status === "active" && <button type="button" className={btn} onClick={() => void run(statusFn({ data: { workspaceId: o.id, status: "suspended" } }), "Organização suspensa; chamadas encerradas.")}>Suspender</button>}
                {o.status === "suspended" && <button type="button" className={btn} onClick={() => void run(statusFn({ data: { workspaceId: o.id, status: "active" } }), "Organização reativada.")}>Reativar</button>}
                {o.status === "offboarding" && (
                  <button
                    type="button"
                    className={btn}
                    disabled={!o.purge_after || new Date(o.purge_after).getTime() > Date.now()}
                    onClick={() => { if (window.confirm(`Expurgar definitivamente "${o.name}"? Esta ação não pode ser desfeita no banco ativo.`)) void run(rpc("purge_workspace", { _ws: o.id }), "Organização expurgada do banco ativo."); }}
                  >
                    Expurgar {o.purge_after ? `(a partir de ${formatInTimeZone(o.purge_after, DEFAULT_TIME_ZONE, { dateStyle: "short" })})` : ""}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <details>
        <summary className="cursor-pointer font-semibold">Auditoria recente</summary>
        <ul className="mt-2 space-y-1">
          {audit.data?.map((a) => <li key={a.id}>{formatInTimeZone(a.created_at, DEFAULT_TIME_ZONE)} · {a.action} · {a.workspace_id ?? "—"}</li>)}
        </ul>
      </details>
      {msg && <p role="status">{msg}</p>}
    </Section>
  );
}
