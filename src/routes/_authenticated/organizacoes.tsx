import { useServerFn } from "@tanstack/react-start";
import { revokeInvitationAndEject, removeMemberAndEject } from "@/lib/calls.functions";
import { sendInvitationEmail } from "@/lib/invitation-email.functions";
import { getBillingStatus, openBillingPortal, reconcileBilling, startCheckout } from "@/lib/billing.functions";
import { BILLING_PLAN, GRACE_DAYS, billingStatusLabel, formatBRL, monthlyTotalCents, seatsValid } from "@/modules/operations/billing";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { pilotCallRooms } from "@/modules/media/pilot";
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
      { title: "Organizações · SmartPlace" },
      { name: "description", content: "Escolha, crie e administre suas organizações no SmartPlace." },
      { property: "og:title", content: "Organizações · SmartPlace" },
      { property: "og:description", content: "Escolha, crie e administre suas organizações no SmartPlace." },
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
      const { data, error: err } = await supabase.rpc("create_workspace_with_compact_office", { _name: n });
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
          <Link to="/" className="font-heading font-semibold">SmartPlace</Link>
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
      {isManager && <Billing workspaceId={workspaceId} />}
      {isManager && <Invitations key={workspaceId} workspaceId={workspaceId} role={role} />}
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
  const revokeFn = useServerFn(revokeInvitationAndEject);
  const sendFn = useServerFn(sendInvitationEmail);
  const [destination, setDestination] = useState("");
  const [inviteRole, setInviteRole] = useState<OrganizationRole>("member");
  const [days, setDays] = useState(7);
  const [created, setCreated] = useState<{ invitationId: string; token: string; link: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const roles: OrganizationRole[] = role === "owner" ? ["admin", "member", "guest"] : ["member", "guest"];

  const send = useMutation({
    mutationFn: (invite: { invitationId: string; token: string }) =>
      sendFn({ data: { invitationId: invite.invitationId, token: invite.token } }),
  });
  const create = useMutation({
    mutationFn: async (_sendEmail: boolean) => {
      const { data, error } = destination
        ? await supabase.rpc("create_room_invitation", { _ws: workspaceId, _email: email, _room: destination, _ttl_hours: days * 24 })
        : await supabase.rpc("create_invitation", { _ws: workspaceId, _email: email, _role: inviteRole, _ttl_hours: days * 24 });
      if (error) throw error;
      const invite = data?.[0];
      if (!invite?.token) throw new Error("forbidden");
      return {
        invitationId: invite.invitation_id,
        token: invite.token,
        link: `${window.location.origin}/convite/${invite.token}`,
      };
    },
    onSuccess: (invite, shouldEmail) => {
      setCreated(invite);
      setEmail("");
      void qc.invalidateQueries({ queryKey: ["invitations", workspaceId] });
      if (shouldEmail) send.mutate(invite);
    },
    onError: (e) => setErr(friendlyError(e)),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      await revokeFn({ data: { invitationId: id } });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["invitations", workspaceId] }),
    onError: (e) => setErr(friendlyError(e)),
  });
  const busy = create.isPending || send.isPending;
  const emailStatus = send.isError ? "failed" : send.data;

  return (
    <>
      <h3 className="mt-8 text-lg">Convites</h3>
      <form
        className="mt-3 grid gap-3 sm:grid-cols-2 sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (busy) return;
          setErr(null);
          setCreated(null);
          send.reset();
          const submitter = (e.nativeEvent as SubmitEvent).submitter;
          create.mutate(submitter?.getAttribute("value") !== "link");
        }}
      >
        <label className="text-sm">E-mail da pessoa
          <input type="email" required className={`${field} mt-1 w-full`} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="text-sm">Destino
          <select className={`${field} mt-1 block max-w-full`} value={destination} onChange={(e) => setDestination(e.target.value)}>
            <option value="">Organização inteira</option>
            {pilotCallRooms.map((room) => <option key={room.key} value={room.key}>Somente chamada · {room.name}</option>)}
          </select>
        </label>
        <label className="text-sm">Papel
          <select className={`${field} mt-1 block`} disabled={Boolean(destination)} value={destination ? "guest" : inviteRole} onChange={(e) => setInviteRole(e.target.value as OrganizationRole)}>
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
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={busy}>Criar e enviar por e-mail</Button>
          <Button variant="outline" type="submit" value="link" disabled={busy}>Só gerar link</Button>
        </div>
      </form>
      {err && <p role="alert" className="mt-2 text-sm text-primary">{err}</p>}
      {created && (
        <div role="status" className="mt-3 rounded-md border border-primary p-3 text-sm">
          {send.isPending && <p>Enviando o convite…</p>}
          {emailStatus === "sent" && <p>O serviço de e-mail aceitou o envio do convite.</p>}
          {emailStatus === "not_configured" && <p>O envio por e-mail ainda não está configurado. Copie o link para enviar manualmente.</p>}
          {emailStatus === "failed" && <p>O convite foi criado. Não foi possível confirmar o envio por e-mail.</p>}
          {emailStatus === "unavailable" && <p>O envio requer um convite válido e acesso à administração da organização.</p>}
          <p>Link individual do convite. Use apenas com a pessoa convidada.</p>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input readOnly aria-label="Link do convite" className={`${field} min-w-0`} value={created.link} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className={btn} onClick={() => void navigator.clipboard.writeText(created.link)}>Copiar</button>
          </div>
          {emailStatus === "failed" && (
            <Button className="mt-2" type="button" variant="outline" disabled={busy} onClick={() => send.mutate(created)}>
              Tentar envio novamente
            </Button>
          )}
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
                <p className="text-xs text-muted-foreground">{state} · {i.destination_room_key ? `Somente chamada: ${pilotCallRooms.find((r) => r.key === i.destination_room_key)?.name ?? i.destination_room_key}` : "Organização inteira"} · expira em {formatInTimeZone(i.expires_at)}</p>
              </div>
              {!i.revoked_at && new Date(i.expires_at).getTime() > Date.now() && <Button variant="outline" type="button" disabled={revoke.isPending} onClick={() => revoke.mutate(i.id)}>Revogar</Button>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const billingReason: Record<string, string> = {
  not_configured: "A cobrança ainda não está configurada.",
  forbidden: "Somente o dono da organização pode fazer isso.",
  seats_below_members: "O número de vagas precisa cobrir todas as pessoas da organização.",
  already_subscribed: "Já existe uma assinatura. Use “Gerenciar assinatura”.",
  no_customer: "Esta organização ainda não tem assinatura.",
  portal_unavailable: "O portal de assinatura ainda não está ativado na Stripe.",
  provider_error: "A Stripe não respondeu. Tente novamente em instantes.",
};
const reconcileText: Record<string, string> = {
  plan_active: "Assinatura conferida com a Stripe: ativa.",
  reactivated: "Pagamento confirmado: organização reativada.",
  grace: `Pagamento em atraso: carência de ${GRACE_DAYS} dias em andamento.`,
  suspended_delinquent: "Carência encerrada: organização suspensa até o pagamento.",
  plan_frozen: "Assinatura encerrada: novas pessoas ficam bloqueadas; nada foi apagado.",
  no_customer: "Ainda não há assinatura para conferir.",
  no_subscription: "Nenhuma assinatura encontrada na Stripe.",
  none: "Conferido com a Stripe.",
  not_configured: "A cobrança ainda não está configurada.",
  provider_error: "A Stripe não respondeu. Tente novamente em instantes.",
};

function Billing({ workspaceId }: { workspaceId: string }) {
  const qc = useQueryClient();
  const fetchStatus = useServerFn(getBillingStatus);
  const checkout = useServerFn(startCheckout);
  const portal = useServerFn(openBillingPortal);
  const reconcile = useServerFn(reconcileBilling);
  const returned = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("assinatura") === "retorno";
  const status = useQuery({
    queryKey: ["billing", workspaceId],
    queryFn: () => fetchStatus({ data: { workspaceId } }),
    refetchInterval: returned ? 5000 : false,
  });
  const [seats, setSeats] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const v = status.data;
  const seatCount = seats ?? Math.max(1, v?.members ?? 1);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["billing", workspaceId] });

  const goCheckout = useMutation({
    mutationFn: () => checkout({ data: { workspaceId, seats: seatCount } }),
    onSuccess: (r) => {
      if (r.ok) window.open(r.url, "_blank", "noopener");
      else setMsg(billingReason[r.reason] ?? "Não foi possível abrir o pagamento.");
    },
    onError: (e) => setMsg(friendlyError(e)),
  });
  const goPortal = useMutation({
    mutationFn: () => portal({ data: { workspaceId } }),
    onSuccess: (r) => {
      if (r.ok) window.open(r.url, "_blank", "noopener");
      else setMsg(billingReason[r.reason] ?? "Não foi possível abrir o portal.");
    },
    onError: (e) => setMsg(friendlyError(e)),
  });
  const check = useMutation({
    mutationFn: () => reconcile({ data: { workspaceId } }),
    onSuccess: (r) => { setMsg(reconcileText[r.effect] ?? "Conferido com a Stripe."); refresh(); },
    onError: (e) => setMsg(friendlyError(e)),
  });

  const sub = v?.subscription ?? null;
  const live = sub && !["canceled", "incomplete_expired"].includes(sub.status);

  return (
    <section aria-labelledby="billing-h" className="mt-8">
      <h3 id="billing-h" className="text-lg">Assinatura</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {BILLING_PLAN.label}: {formatBRL(BILLING_PLAN.unitAmountCents)} por pessoa por mês. Uma vaga = uma pessoa na organização.
      </p>
      {status.isPending && <p role="status" className="mt-3 text-sm text-muted-foreground">Carregando…</p>}
      {status.isError && <p role="alert" className="mt-3 text-sm text-primary">{friendlyError(status.error)}</p>}
      {v && !v.configured && <p className="mt-3 text-sm">Cobrança pendente de configuração.</p>}
      {v && v.configured && (
        <div className="mt-3 space-y-3 rounded-md border border-border p-4 text-sm">
          {sub?.environment === "sandbox" && <p className="font-medium">Modo de teste da Stripe — nenhum pagamento real.</p>}
          {!v.webhookConfigured && <p>Confirmação automática de pagamentos ainda não configurada; use “Conferir com a Stripe”.</p>}
          {returned && !live && <p role="status">Processando pagamento… o plano muda só quando a Stripe confirmar.</p>}
          {sub ? (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">Situação</dt><dd>{billingStatusLabel[sub.status] ?? sub.status}</dd>
              <dt className="text-muted-foreground">Vagas</dt><dd>{sub.seats} ({formatBRL(monthlyTotalCents(sub.seats))}/mês) · {v.members} em uso</dd>
              {sub.currentPeriodEnd && (<><dt className="text-muted-foreground">{sub.cancelAtPeriodEnd ? "Termina em" : "Renova em"}</dt><dd>{formatInTimeZone(sub.currentPeriodEnd)}</dd></>)}
              {sub.graceUntil && (<><dt className="text-muted-foreground">Carência até</dt><dd>{formatInTimeZone(sub.graceUntil)} — depois a organização é suspensa, sem apagar dados.</dd></>)}
              {sub.suspendedByBilling && (<><dt className="text-muted-foreground">Acesso</dt><dd>Suspenso por falta de pagamento; volta ao pagar.</dd></>)}
            </dl>
          ) : (
            <p>Sem assinatura ativa. {v.members} {v.members === 1 ? "pessoa" : "pessoas"} na organização.</p>
          )}
          {msg && <p role="status">{msg}</p>}
          {v.canManage ? (
            <div className="flex flex-wrap items-end gap-2">
              {!live && (
                <>
                  <label className="text-sm">Vagas
                    <input type="number" min={Math.max(1, v.members)} max={10000} className={`${field} mt-1 block w-24`} value={seatCount} onChange={(e) => setSeats(Number(e.target.value))} />
                  </label>
                  <button type="button" className={primary} disabled={goCheckout.isPending || !seatsValid(seatCount, v.members)} onClick={() => { setMsg(null); goCheckout.mutate(); }}>
                    Assinar · {formatBRL(monthlyTotalCents(seatCount))}/mês
                  </button>
                </>
              )}
              {sub && <button type="button" className={btn} disabled={goPortal.isPending} onClick={() => { setMsg(null); goPortal.mutate(); }}>Gerenciar assinatura</button>}
              <button type="button" className={btn} disabled={check.isPending} onClick={() => { setMsg(null); check.mutate(); }}>Conferir com a Stripe</button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <p className="text-muted-foreground">Somente o dono assina ou altera a assinatura.</p>
              <button type="button" className={btn} disabled={check.isPending} onClick={() => { setMsg(null); check.mutate(); }}>Conferir com a Stripe</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
