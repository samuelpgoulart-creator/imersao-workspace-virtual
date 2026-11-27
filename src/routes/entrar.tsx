import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { useEffect, useState, type FormEvent } from "react";

import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { rememberNext, safeNextPath, takeNext } from "@/lib/auth-redirect";
import { friendlyError } from "@/lib/errors";

export const Route = createFileRoute("/entrar")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => {
    const next = safeNextPath(s["next"]);
    return next ? { next } : {};
  },
  head: () => ({
    meta: [
      { title: "Entrar · Imersão Workspace" },
      { name: "description", content: "Entre ou crie sua conta no Imersão Workspace." },
      { property: "og:title", content: "Entrar · Imersão Workspace" },
      { property: "og:description", content: "Entre ou crie sua conta no Imersão Workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignIn,
});

const field = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const provider =
  "inline-flex w-full items-center justify-center gap-2 rounded-md border border-border bg-secondary px-4 py-2 text-sm font-medium hover:border-primary";

function SignIn() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Returning from OAuth or already signed in: go to the remembered page.
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        const next = search.next ?? takeNext() ?? "/organizacoes";
        void navigate({ to: next, replace: true });
      }
    });
  }, [navigate, search.next]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === "signin") {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
        await navigate({ to: search.next ?? "/organizacoes", replace: true });
      } else {
        const redirect = new URL("/entrar", window.location.origin);
        if (search.next) redirect.searchParams.set("next", search.next);
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirect.toString(), data: { display_name: name.trim().slice(0, 40) } },
        });
        if (err) throw err;
        if (!data.session) setInfo("Enviamos um link de confirmação para seu e-mail. Confirme para entrar.");
        else await navigate({ to: search.next ?? "/organizacoes", replace: true });
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function social(p: "google" | "lovable") {
    setError(null);
    rememberNext(search.next ?? null);
    const result = await lovable.auth.signInWithOAuth(p, { redirect_uri: window.location.origin + "/entrar" });
    if (result.error) {
      setError("Não foi possível entrar com este provedor.");
      return;
    }
    if (result.redirected) return;
    await navigate({ to: takeNext() ?? "/organizacoes", replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border px-6 py-4">
        <span className="font-heading font-semibold">Imersão Workspace</span>
        <span className="text-muted-foreground"> · Imersão Virtual</span>
      </header>
      <main className="mx-auto w-full max-w-sm flex-1 px-6 py-12">
        <h1 className="text-3xl">{mode === "signin" ? "Entrar" : "Criar conta"}</h1>
        <div className="mt-6 space-y-2">
          <button type="button" className="inline-flex w-full items-center justify-center gap-[10px] rounded-md border border-[#8E918F] bg-[#131314] px-3 py-2 text-sm font-medium text-[#E3E3E3]" onClick={() => void social("google")}>
            <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
            Continuar com Google
          </button>
          <button type="button" className={provider} onClick={() => void social("lovable")}>
            <LovableMark className="size-[18px]" />
            Continuar com Lovable
          </button>
        </div>
        <p className="my-6 text-center text-xs text-muted-foreground">ou com e-mail</p>
        <form onSubmit={submit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label htmlFor="su-name" className="text-sm font-medium">Nome exibido</label>
              <input id="su-name" className={field} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          <div>
            <label htmlFor="email" className="text-sm font-medium">E-mail</label>
            <input id="email" type="email" autoComplete="email" className={field} value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="password" className="text-sm font-medium">Senha</label>
            <input
              id="password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              minLength={8}
              className={field}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p role="alert" className="text-sm text-primary">{error}</p>}
          {info && <p role="status" className="text-sm">{info}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-60">
            {busy ? "Aguarde…" : mode === "signin" ? "Entrar" : "Criar conta"}
          </button>
        </form>
        <button type="button" className="mt-4 text-sm underline" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
          {mode === "signin" ? "Não tem conta? Criar conta" : "Já tem conta? Entrar"}
        </button>
      </main>
    </div>
  );
}
