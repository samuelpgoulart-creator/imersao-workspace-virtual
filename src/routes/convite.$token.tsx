import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { setActiveWorkspaceId } from "@/modules/organizations/workspaces";

export const Route = createFileRoute("/convite/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Convite · Imersão Workspace" },
      { name: "description", content: "Aceite um convite para uma organização no Imersão Workspace." },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Convite · Imersão Workspace" },
      { property: "og:description", content: "Aceite um convite para uma organização." },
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
      {email && (
        <>
          <p className="mt-4">Você está conectado como <strong>{email}</strong>.</p>
          <button type="button" disabled={busy} onClick={() => void accept()} className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60">
            {busy ? "Aceitando…" : "Aceitar convite"}
          </button>
          {error && <p role="alert" className="mt-4 text-sm text-primary">{error}</p>}
        </>
      )}
    </main>
  );
}
