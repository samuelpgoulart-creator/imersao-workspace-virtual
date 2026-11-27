import { useServerFn } from "@tanstack/react-start";
import { removeMemberAndEject } from "@/lib/calls.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import type { OrganizationRole } from "@/domain/types";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { formatInTimeZone } from "@/lib/time";
import {
  assignableRoles,
  canRemove,
  getActiveWorkspaceId,
  invitationState,
  invitationsQuery,
  membersQuery,
  myWorkspacesQuery,
  roleLabel,
  setActiveWorkspaceId,
} from "@/modules/organizations/workspaces";

export const Route = createFileRoute("/_authenticated/organizacoes")({
  head: () => ({
    meta: [
      { title: "Organizações · Imersão Workspace" },
      { name: "description", content: "Escolha, crie e administre suas organizações." },
      { property: "og:title", content: "Organizações · Imersão Workspace" },
      { property: "og:description", content: "Escolha, crie e administre suas organizações." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Organizations,
});

const btn = "inline-flex items-center justify-center rounded-md border border-border bg-secondary px-3 py-1.5 text-sm font-medium hover:border-primary disabled:opacity-50";
const primary = "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60";
const field = "rounded-md border border-input bg-background px-3 py-1.5 text-sm";

function Organizations() {
  const { userId, email } = Route.useRouteContext();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const orgs = useQuery(myWorkspacesQuery(userId));
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selected || !orgs.data) return;
    const active = getActiveWorkspaceId();
    setSelected(orgs.data.find((o) => o.id === active)?.id ?? orgs.data[0]?.id ?? null);
  }, [orgs.data, selected]);

  const create = useMutation({
    mutationFn: async (n: string) => {
      const { data, error: err } = await supabase.rpc("create_workspace", { _name: n });
      if (err) throw err;
      return data;
    },
    onSuccess: (id) => {
      setName("");
      setSelected(id);
      void qc.invalidateQueries({ queryKey: ["my-workspaces"] });
    },
    onError: (e) => setError(friendlyError(e)),
  });

  async function signOut(scope: "local" | "global") {
    await qc.cancelQueries();
    qc.clear();
    setActiveWorkspaceId(null);
    await supabase.auth.signOut({ scope });
    await navigate({ to: "/entrar", replace: true });
  }

  const current = orgs.data?.find((o) => o.id === selected) ?? null;

  return (
    <div className="min-h-screen">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-6 py-3">
        <p className="min-w-0 truncate">
          <Link to="/" className="font-heading font-semibold">Imersão Workspace</Link>
          <span className="text-muted-foreground"> · Organizações</span>
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="hidden text-sm text-muted-foreground sm:inline">{email}</span>
          <Link to="/administracao" className={btn}>Administração</Link>
          <button type="button" className={btn} onClick={() => void signOut("local")}>Sair</button>
          <button type="button" className={btn} onClick={() => void signOut("global")}>Sair de todos os dispositivos</button>
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-10 px-6 py-10 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section aria-labelledby="orgs-h">
          <h1 id="orgs-h" className="text-2xl">Suas organizações</h1>
          {orgs.isPending && <p role="status" className="mt-4 text-sm text-muted-foreground">Carregando…</p>}
          {orgs.isError && <p role="alert" className="mt-4 text-sm text-primary">{friendlyError(orgs.error)}</p>}
          {orgs.data?.length === 0 && <p className="mt-4 text-sm text-muted-foreground">Você ainda não participa de nenhuma organização. Crie uma ou abra um convite recebido.</p>}
          <ul className="mt-4 space-y-2">
            {orgs.data?.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-pressed={selected === o.id}
                  onClick={() => setSelected(o.id)}
                  className={`w-full rounded-md border px-3 py-2 text-left ${selected === o.id ? "border-primary" : "border-border"}`}
                >
                  <span className="block font-medium">{o.name}</span>
                  <span className="text-xs text-muted-foreground">{roleLabel[o.role]}</span>
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-6 space-y-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setError(null);
              create.mutate(name);
            }}
          >
            <label htmlFor="new-org" className="block text-sm font-medium">Nova organização</label>
            <input id="new-org" className={`${field} w-full`} value={name} minLength={2} maxLength={80} required onChange={(e) => setName(e.target.value)} />
            <button type="submit" className={btn} disabled={create.isPending}>Criar</button>
            {error && <p role="alert" className="text-sm text-primary">{error}</p>}
          </form>
        </section>
        {current && (
          <WorkspaceAdmin
            key={current.id}
            workspaceId={current.id}
            name={current.name}
            role={current.role}
            userId={userId}
            onEnter={() => {
              setActiveWorkspaceId(current.id);
              void navigate({ to: "/escritorio" });
            }}
          />
        )}
      </main>
    </div>
  );
}

function WorkspaceAdmin({ workspaceId, name, role, userId, onEnter }: { workspaceId: string; name: string; role: OrganizationRole; userId: string; onEnter: () => void }) {
  const qc = useQueryClient();
  const members = useQuery(membersQuery(workspaceId));
  const isManager = role === "owner" || role === "admin";
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["members", workspaceId] });
    void qc.invalidateQueries({ queryKey: ["invitations", workspaceId] });
  };
  const setRole = useMutation({
    mutationFn: async (v: { id: string; role: OrganizationRole }) => {
      const { error } = await supabase.rpc("set_member_role", { _membership_id: v.id, _role: v.role });
      if (error) throw error;
    },
    onSuccess: () => { setMsg("Papel atualizado."); refresh(); },
    onError: (e) => setMsg(friendlyError(e)),
  });
  const removeAndEject = useServerFn(removeMemberAndEject);
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await removeAndEject({ data: { membershipId: id } });
    },
    onSuccess: () => { setMsg("Acesso removido."); refresh(); },
    onError: (e) => setMsg(friendlyError(e)),
  });
  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("leave_workspace", { _ws: workspaceId });
      if (error) throw error;
    },
    onSuccess: () => {
      if (getActiveWorkspaceId() === workspaceId) setActiveWorkspaceId(null);
      void qc.invalidateQueries({ queryKey: ["my-workspaces"] });
    },
    onError: (e) => setMsg(friendlyError(e)),
  });

  return (
    <section aria-labelledby="ws-h" className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h2 id="ws-h" className="min-w-0 truncate text-2xl">{name}</h2>
        <button type="button" className={primary} onClick={onEnter}>Entrar no escritório</button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Seu papel: {roleLabel[role]}</p>
      {msg && <p role="status" className="mt-3 text-sm">{msg}</p>}

      <h3 className="mt-8 text-lg">Pessoas</h3>
      {members.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando…</p>}
      <ul className="mt-3 divide-y divide-border rounded-md border border-border">
        {members.data?.map((m) => {
          const self = m.userId === userId;
          const options = assignableRoles(role, m.role, self);
          return (
            <li key={m.membershipId} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <p className="truncate font-medium">{m.displayName}{self && <span className="text-muted-foreground"> (você)</span>}</p>
                <p className="text-xs text-muted-foreground">{roleLabel[m.role]}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {options.length > 0 && (
                  <label className="flex items-center gap-2 text-sm">
                    <span className="sr-only">Papel de {m.displayName}</span>
                    <select className={field} value={m.role} onChange={(e) => setRole.mutate({ id: m.membershipId, role: e.target.value as OrganizationRole })}>
                      {!options.includes(m.role) && <option value={m.role}>{roleLabel[m.role]}</option>}
                      {options.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
                    </select>
                  </label>
                )}
                {canRemove(role, m.role, self) && (
                  <button
                    type="button"
                    className={btn}
                    onClick={() => {
                      if (window.confirm(`Remover o acesso de ${m.displayName}?`)) remove.mutate(m.membershipId);
                    }}
                  >
                    Remover acesso
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {isManager && <Invitations workspaceId={workspaceId} role={role} />}
      {role !== "owner" && (
        <button type="button" className={`${btn} mt-8`} onClick={() => window.confirm("Sair desta organização?") && leave.mutate()}>
          Sair desta organização
        </button>
      )}
    </section>
  );
}

function Invitations({ workspaceId, role }: { workspaceId: string; role: OrganizationRole }) {
  const qc = useQueryClient();
  const invites = useQuery(invitationsQuery(workspaceId));
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrganizationRole>("member");
  const [days, setDays] = useState(7);
  const [link, setLink] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const roles: OrganizationRole[] = role === "owner" ? ["admin", "member", "guest"] : ["member", "guest"];

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_invitation", { _ws: workspaceId, _email: email, _role: inviteRole, _ttl_hours: days * 24 });
      if (error) throw error;
      const token = data?.[0]?.token;
      if (!token) throw new Error("forbidden");
      return `${window.location.origin}/convite/${token}`;
    },
    onSuccess: (url) => {
      setLink(url);
      setEmail("");
      void qc.invalidateQueries({ queryKey: ["invitations", workspaceId] });
    },
    onError: (e) => setErr(friendlyError(e)),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("revoke_invitation", { _invitation_id: id });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["invitations", workspaceId] }),
    onError: (e) => setErr(friendlyError(e)),
  });

  return (
    <>
      <h3 className="mt-8 text-lg">Convites</h3>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setErr(null);
          setLink(null);
          create.mutate();
        }}
      >
        <label className="text-sm">E-mail da pessoa
          <input type="email" required className={`${field} mt-1 w-full`} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm">Papel
          <select className={`${field} mt-1 block`} value={inviteRole} onChange={(e) => setInviteRole(e.target.value as OrganizationRole)}>
            {roles.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
          </select>
        </label>
        <label className="text-sm">Validade
          <select className={`${field} mt-1 block`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={1}>1 dia</option>
            <option value={7}>7 dias</option>
            <option value={30}>30 dias</option>
          </select>
        </label>
        <button type="submit" className={btn} disabled={create.isPending}>Criar convite</button>
      </form>
      {err && <p role="alert" className="mt-2 text-sm text-primary">{err}</p>}
      {link && (
        <div role="status" className="mt-3 rounded-md border border-primary p-3 text-sm">
          <p>Link do convite (aparece só agora; envie para a pessoa). Ele só funciona para o e-mail convidado.</p>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input readOnly aria-label="Link do convite" className={`${field} min-w-0`} value={link} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className={btn} onClick={() => void navigator.clipboard.writeText(link)}>Copiar</button>
          </div>
        </div>
      )}
      <ul className="mt-3 divide-y divide-border rounded-md border border-border text-sm">
        {invites.data?.length === 0 && <li className="px-4 py-3 text-muted-foreground">Nenhum convite.</li>}
        {invites.data?.map((i) => {
          const state = invitationState(i);
          return (
            <li key={i.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <p className="truncate">{i.email} · {roleLabel[i.role as OrganizationRole]}</p>
                <p className="text-xs text-muted-foreground">{state} · expira em {formatInTimeZone(i.expires_at)}</p>
              </div>
              {state === "Ativo" && <button type="button" className={btn} onClick={() => revoke.mutate(i.id)}>Revogar</button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
