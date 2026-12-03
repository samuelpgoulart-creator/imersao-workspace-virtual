import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { CallPanel } from "@/components/office/CallPanel";
import { pilotCallRooms } from "@/modules/media/pilot";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { guestEnter } from "@/lib/guest.functions";
import { setActiveWorkspaceId } from "@/modules/organizations/workspaces";

export const Route = createFileRoute("/convite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Convite · SmartPlace" },
      { name: "description", content: "Aceite um convite privado para uma organização ou chamada no SmartPlace." },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Convite · SmartPlace" },
      { property: "og:description", content: "Convite privado do SmartPlace para organização ou chamada autorizada." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Invite,
});

function Invite() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [call, setCall] = useState<{ workspaceId: string; roomKey: string } | null>(null);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  const [guestName, setGuestName] = useState("");

  async function enterGuest(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await guestEnter({ data: { token, name: guestName.trim() } });
      if (!r.ok) {
        setError(
          r.reason === "account_exists"
            ? "Este e-mail já tem conta. Use “Entrar para aceitar”."
            : r.reason === "invalid"
              ? "Este convite não permite entrada rápida ou expirou."
              : "Não foi possível entrar agora. Tente novamente.",
        );
        return;
      }
      const { error: se } = await supabase.auth.setSession({ access_token: r.accessToken, refresh_token: r.refreshToken });
      if (se) throw se;
      const { data } = await supabase.auth.getUser();
      setEmail(data.user?.email ?? null);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.rpc("accept_invitation", { _token: token });
    setBusy(false);
    if (err || !data) {
      setError(friendlyError(err));
      return;
    }
    const { data: destinations, error: destinationError } = await supabase.rpc("my_invitation_destination", { _token: token });
    const destination = destinations?.[0];
    if (destinationError || !destination) { setError("Não foi possível confirmar o destino do convite."); return; }
    if (destination.room_key) {
      setCall({ workspaceId: destination.workspace_id, roomKey: destination.room_key });
      return;
    }
    setActiveWorkspaceId(data);
    await navigate({ to: "/escritorio" });
  }

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-3xl">Convite</h1>
      {email === undefined && <p role="status" className="mt-4 text-muted-foreground">Carregando…</p>}
      {email === null && (
        <>
          <form onSubmit={(e) => void enterGuest(e)} className="mt-4 space-y-3 rounded-md border border-border p-4">
            <h2 className="text-lg">Entrada rápida de convidado</h2>
            <p className="text-sm text-muted-foreground">Para convites de chamada: informe seu nome e entre sem criar senha.</p>
            <label htmlFor="guest-name" className="block text-sm font-medium">Seu nome</label>
            <input id="guest-name" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={guestName} minLength={2} maxLength={40} onChange={(e) => setGuestName(e.target.value)} required />
            <Button type="submit" disabled={busy}>{busy ? "Entrando…" : "Entrar como convidado"}</Button>
            {error && <p role="alert" className="text-sm text-primary">{error}</p>}
          </form>
          <p className="mt-6 text-sm">Já tem conta ou recebeu convite para a organização?</p>
          <Link to="/entrar" search={{ next: `/convite/${token}` }} className="mt-2 inline-flex rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">
            Entrar para aceitar
          </Link>
        </>
      )}
      {call && <div className="mt-6"><CallPanel workspaceId={call.workspaceId} role="guest" defaultRoomKey={call.roomKey} roomOptions={pilotCallRooms.filter((r) => r.key === call.roomKey)} /></div>}
      {email && !call && (
        <>
          <p className="mt-4">Você está conectado como <strong>{email}</strong>.</p>
          <Button type="button" disabled={busy} onClick={() => void accept()} className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60">
            {busy ? "Aceitando…" : "Aceitar convite"}
          </Button>
          {error && <p role="alert" className="mt-4 text-sm text-primary">{error}</p>}
        </>
      )}
    </main>
  );
}
