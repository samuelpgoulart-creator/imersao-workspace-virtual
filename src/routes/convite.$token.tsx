import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { CallPanel } from "@/components/office/CallPanel";
import { pilotCallRooms } from "@/modules/media/pilot";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { setActiveWorkspaceId } from "@/modules/organizations/workspaces";

export const Route = createFileRoute("/convite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Convite · Imersão Workspace" },
      { name: "description", content: "Aceite um convite privado para uma organização ou chamada no Imersão Workspace." },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Convite · Imersão Workspace" },
      { property: "og:description", content: "Convite privado para organização ou chamada autorizada." },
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
          <p className="mt-4">Entre ou crie sua conta com o e-mail que recebeu o convite.</p>
          <Link to="/entrar" search={{ next: `/convite/${token}` }} className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">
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
