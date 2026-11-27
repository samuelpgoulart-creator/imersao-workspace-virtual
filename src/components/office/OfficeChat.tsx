import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { formatInTimeZone } from "@/lib/time";
import type { Member } from "@/modules/organizations/workspaces";

interface ChatMessage {
  id: string;
  author_id: string;
  client_id: string;
  body: string;
  created_at: string;
}
interface Pending {
  clientId: string;
  body: string;
  state: "sending" | "failed";
  error?: string;
}

const PAGE = 30;
const MAX_LEN = 2000;

export function OfficeChat({ channelId, userId, members, timeZone }: { channelId: string; userId: string; members: Member[] | undefined; timeZone: string }) {
  const qc = useQueryClient();
  const queryKey = useMemo(() => ["chat", channelId] as const, [channelId]);
  const [live, setLive] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [text, setText] = useState("");
  const logRef = useRef<HTMLOListElement>(null);

  const history = useInfiniteQuery({
    queryKey,
    initialPageParam: null as null | { createdAt: string; id: string },
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from("messages")
        .select("id, author_id, client_id, body, created_at")
        .eq("channel_id", channelId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(PAGE);
      if (pageParam) {
        q = q.or(`created_at.lt."${pageParam.createdAt}",and(created_at.eq."${pageParam.createdAt}",id.lt.${pageParam.id})`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    getNextPageParam: (lastPage) => {
      const tail = lastPage.at(-1);
      return lastPage.length < PAGE || !tail ? undefined : { createdAt: tail.created_at, id: tail.id };
    },
  });

  // New rows arrive through postgres_changes (RLS-checked per subscriber). Missed events are not
  // replayed, so a reconnect refetches the newest page.
  useEffect(() => {
    let subscribedBefore = false;
    const ch = supabase
      .channel(`chat-${channelId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `channel_id=eq.${channelId}` }, (p) => {
        const m = p.new as ChatMessage;
        setLive((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        setPending((prev) => prev.filter((x) => !(m.author_id === userId && x.clientId === m.client_id)));
      })
      .subscribe((st) => {
        if (st !== "SUBSCRIBED") return;
        if (subscribedBefore) {
          setLive([]);
          void qc.invalidateQueries({ queryKey });
        }
        subscribedBefore = true;
      });
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [channelId, userId, qc, queryKey]);

  const messages = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const page of history.data?.pages ?? []) for (const m of page) map.set(m.id, m);
    for (const m of live) map.set(m.id, m);
    return [...map.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  }, [history.data, live]);

  const names = useMemo(() => new Map((members ?? []).map((m) => [m.userId, m.displayName])), [members]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending.length]);

  async function send(clientId: string, body: string) {
    setPending((prev) => [...prev.filter((p) => p.clientId !== clientId), { clientId, body, state: "sending" }]);
    const { data, error } = await supabase.rpc("send_message", { _channel_id: channelId, _client_id: clientId, _body: body });
    const row = data?.[0];
    if (error || !row) {
      setPending((prev) => prev.map((p) => (p.clientId === clientId ? { ...p, state: "failed", error: friendlyError(error) } : p)));
      return;
    }
    setLive((prev) => (prev.some((x) => x.id === row.id) ? prev : [...prev, row]));
    setPending((prev) => prev.filter((p) => p.clientId !== clientId));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    void send(crypto.randomUUID(), body.slice(0, MAX_LEN));
  }

  return (
    <section aria-labelledby="chat-h" className="mt-6">
      <h3 id="chat-h" className="text-base">Chat do escritório</h3>
      {history.hasNextPage && (
        <button type="button" className="mt-2 text-xs underline" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
          {history.isFetchingNextPage ? "Carregando…" : "Carregar mensagens anteriores"}
        </button>
      )}
      {history.isError && <p role="alert" className="mt-2 text-xs text-primary">Não foi possível carregar o histórico.</p>}
      <ol ref={logRef} role="log" aria-live="polite" aria-label="Mensagens" className="mt-2 max-h-72 space-y-2 overflow-y-auto rounded-md border border-border p-3 text-sm">
        {history.isPending && <li className="text-muted-foreground">Carregando…</li>}
        {!history.isPending && messages.length === 0 && pending.length === 0 && <li className="text-muted-foreground">Nenhuma mensagem ainda.</li>}
        {messages.map((m) => (
          <li key={m.id}>
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">{m.author_id === userId ? "Você" : (names.get(m.author_id) ?? "Ex-participante")}</strong> · {formatInTimeZone(m.created_at, timeZone, { timeStyle: "short" })}
            </p>
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
          </li>
        ))}
        {pending.map((p) => (
          <li key={p.clientId} className="opacity-80">
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">Você</strong> · {p.state === "sending" ? "enviando…" : `não enviada — ${p.error ?? ""}`}
            </p>
            <p className="whitespace-pre-wrap break-words">{p.body}</p>
            {p.state === "failed" && (
              <button type="button" className="text-xs underline" onClick={() => void send(p.clientId, p.body)}>
                Tentar de novo
              </button>
            )}
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <label htmlFor="chat-input" className="sr-only">Mensagem</label>
        <input
          id="chat-input"
          className="min-w-0 rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          value={text}
          maxLength={MAX_LEN}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          placeholder="Escreva uma mensagem"
        />
        <button type="submit" className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground" disabled={!text.trim()}>
          Enviar
        </button>
      </form>
    </section>
  );
}
