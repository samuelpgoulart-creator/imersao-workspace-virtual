import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { assignGroup, endGroups, setStage, startGroups } from "@/lib/teaching.functions";
import { formatInTimeZone, utcToZonedLocal, zonedLocalToUtc } from "@/lib/time";
import type { WorkspaceContext } from "@/modules/organizations/workspaces";
import { participationMinutes } from "@/modules/teaching/live-policy";

import { CallPanel } from "../office/CallPanel";

const btn = "inline-flex items-center justify-center rounded-md border border-border px-2.5 py-1 text-sm font-medium hover:bg-secondary disabled:opacity-50";
const primary = "inline-flex items-center justify-center rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50";
const field = "mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm";
const POLL = 4_000;

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await (supabase.rpc as unknown as (n: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(name, args);
  if (error) throw error;
  return data;
}

export interface LiveLessonRow {
  id: string;
  title: string;
  status: string;
  chat_mode: "all" | "teachers" | "off";
  groups_active: boolean;
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 rounded-md border border-border p-3">
      <h4 className="font-semibold">{title}</h4>
      {children}
    </section>
  );
}

function useLiveData(lessonId: string, userId: string, isTeacher: boolean) {
  const stage = useQuery({
    queryKey: ["stage", lessonId],
    refetchInterval: POLL,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_stage").select("user_id, kind, granted_at, revoked_at").eq("lesson_id", lessonId);
      if (error) throw error;
      return data ?? [];
    },
  });
  const hands = useQuery({
    queryKey: ["hands", lessonId],
    refetchInterval: POLL,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_hands").select("user_id, raised_at, raise_count").eq("lesson_id", lessonId);
      if (error) throw error;
      return data ?? [];
    },
  });
  const groups = useQuery({
    queryKey: ["groups", lessonId],
    refetchInterval: POLL,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_groups").select("id, name, closed_at").eq("lesson_id", lessonId).is("closed_at", null).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const assignments = useQuery({
    queryKey: ["group-members", lessonId, isTeacher ? "all" : userId],
    refetchInterval: POLL,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_group_members").select("user_id, group_id").eq("lesson_id", lessonId);
      if (error) throw error;
      return data ?? [];
    },
  });
  return { stage, hands, groups, assignments };
}

export function LiveLesson({ lesson, isTeacher, userId, ctx, nameOf, tz, classId }: {
  lesson: LiveLessonRow; isTeacher: boolean; userId: string; ctx: WorkspaceContext; nameOf: (id: string) => string; tz: string; classId: string;
}) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const { stage, hands, groups, assignments } = useLiveData(lesson.id, userId, isTeacher);
  const activeStage = new Map((stage.data ?? []).filter((s) => !s.revoked_at).map((s) => [s.user_id, s.kind]));
  const myGroup = (assignments.data ?? []).find((a) => a.user_id === userId)?.group_id ?? null;
  const groupName = (id: string | null) => (id ? groups.data?.find((g) => g.id === id)?.name ?? "Grupo" : "Plenário");
  const [teacherRoom, setTeacherRoom] = useState<string | null>(null);
  const room = isTeacher ? (groups.data?.some((g) => g.id === teacherRoom) ? teacherRoom : null) : myGroup;
  const myStage = activeStage.get(userId);

  // Remount the call panel when the destination or publish rights change; after the first, auto-connect.
  const callKey = `${room ?? "plenary"}:${isTeacher ? "t" : myStage ?? "none"}`;
  const firstKey = useRef(callKey);
  const autoJoin = firstKey.current !== callKey;
  const refresh = () => ["stage", "hands", "groups", "group-members"].forEach((k) => void qc.invalidateQueries({ queryKey: [k, lesson.id] }));
  const run = (p: Promise<unknown>, ok?: string) => p.then(() => { refresh(); if (ok) setMsg(ok); }).catch((e: unknown) => setMsg(friendlyError(e)));

  return (
    <div className="space-y-3">
      <Box title={`Sala atual: ${groupName(room)}`}>
        {!isTeacher && (
          <p className="text-sm text-muted-foreground">
            {room ? "Você está no seu grupo: microfone e câmera liberados para o grupo." : myStage ? `Você está no palco (${myStage === "presenter" ? "apresentador" : "fala concedida"}). Ligue microfone ou câmera quando quiser.` : "Você está assistindo. Levante a mão para pedir a fala."}
          </p>
        )}
        {isTeacher && groups.data && groups.data.length > 0 && (
          <label className="block max-w-xs text-sm">Visitar sala
            <select value={room ?? ""} onChange={(e) => setTeacherRoom(e.target.value || null)} className={field}>
              <option value="">Plenário</option>
              {groups.data.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
        )}
        <CallPanel
          key={callKey}
          workspaceId={ctx.workspaceId}
          role={ctx.role}
          defaultRoomKey="main_hall"
          lesson={{ lessonId: lesson.id, title: `${lesson.title} · ${groupName(room)}`, canShare: isTeacher || myStage === "presenter", groupId: room, autoJoin }}
        />
      </Box>

      {!isTeacher && <StudentHand lessonId={lesson.id} raised={Boolean(hands.data?.find((h) => h.user_id === userId)?.raised_at)} onDone={run} />}
      {isTeacher && <StagePanel lessonId={lesson.id} classId={classId} nameOf={nameOf} activeStage={activeStage} hands={hands.data ?? []} run={run} />}
      {isTeacher && <GroupsPanel lesson={lesson} classId={classId} nameOf={nameOf} groups={groups.data ?? []} assignments={assignments.data ?? []} run={run} />}
      <Chat lesson={lesson} isTeacher={isTeacher} userId={userId} nameOf={nameOf} tz={tz} groups={groups.data ?? []} myGroup={myGroup} onMsg={setMsg} />
      <Polls lessonId={lesson.id} isTeacher={isTeacher} userId={userId} />
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}

function StudentHand({ lessonId, raised, onDone }: { lessonId: string; raised: boolean; onDone: (p: Promise<unknown>, ok?: string) => void }) {
  return (
    <Box title="Pedir a fala">
      <p className="text-sm">{raised ? "Mão levantada — aguardando o professor." : "Mão abaixada."}</p>
      <button type="button" className={raised ? "inline-flex rounded-md border border-border px-3 py-1.5 text-sm font-medium" : primary} aria-pressed={raised} onClick={() => onDone(rpc("set_hand", { _lesson: lessonId, _raised: !raised }))}>
        {raised ? "Abaixar a mão" : "Levantar a mão"}
      </button>
    </Box>
  );
}

function useAdmittedStudents(lessonId: string, classId: string) {
  return useQuery({
    queryKey: ["admitted", lessonId, classId],
    refetchInterval: POLL,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_attendance").select("user_id").eq("lesson_id", lessonId).eq("status", "admitted");
      if (error) throw error;
      return (data ?? []).map((r) => r.user_id);
    },
  });
}

function StagePanel({ lessonId, classId, nameOf, activeStage, hands, run }: {
  lessonId: string; classId: string; nameOf: (id: string) => string; activeStage: Map<string, string>;
  hands: { user_id: string; raised_at: string | null }[]; run: (p: Promise<unknown>, ok?: string) => void;
}) {
  const stageFn = useServerFn(setStage);
  const admitted = useAdmittedStudents(lessonId, classId);
  const raised = new Set(hands.filter((h) => h.raised_at).map((h) => h.user_id));
  const people = [...(admitted.data ?? [])].sort((a, b) => Number(raised.has(b)) - Number(raised.has(a)));
  const set = (u: string, kind: "presenter" | "speaker" | null, ok: string) => run(stageFn({ data: { lessonId, userId: u, kind } }), ok);
  return (
    <Box title="Palco, mãos levantadas e fala">
      <p className="text-xs text-muted-foreground">Conceder libera o aluno para ligar microfone/câmera por conta própria; o professor nunca liga dispositivos de outra pessoa. Suspender interrompe a publicação.</p>
      {people.length === 0 && <p className="text-sm text-muted-foreground">Nenhum aluno admitido.</p>}
      <ul className="divide-y divide-border rounded-md border border-border text-sm">
        {people.map((u) => {
          const st = activeStage.get(u);
          return (
            <li key={u} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2">
              <span className="min-w-0 truncate">
                {nameOf(u)}{raised.has(u) ? " · ✋ mão levantada" : ""}{st ? ` · ${st === "presenter" ? "Apresentador" : "Com a fala"}` : ""}
              </span>
              <span className="flex shrink-0 flex-wrap justify-end gap-1">
                {st !== "speaker" && <button type="button" className={btn} onClick={() => set(u, "speaker", "Fala concedida.")}>Conceder fala</button>}
                {st !== "presenter" && <button type="button" className={btn} onClick={() => set(u, "presenter", "Apresentador definido.")}>Tornar apresentador</button>}
                {st && <button type="button" className={btn} onClick={() => set(u, null, "Publicação suspensa.")}>Suspender</button>}
              </span>
            </li>
          );
        })}
      </ul>
    </Box>
  );
}

function GroupsPanel({ lesson, classId, nameOf, groups, assignments, run }: {
  lesson: LiveLessonRow; classId: string; nameOf: (id: string) => string; groups: { id: string; name: string }[];
  assignments: { user_id: string; group_id: string }[]; run: (p: Promise<unknown>, ok?: string) => void;
}) {
  const startFn = useServerFn(startGroups);
  const endFn = useServerFn(endGroups);
  const assignFn = useServerFn(assignGroup);
  const admitted = useAdmittedStudents(lesson.id, classId);
  const [count, setCount] = useState(2);
  const byUser = new Map(assignments.map((a) => [a.user_id, a.group_id]));
  if (!lesson.groups_active) {
    return (
      <Box title="Grupos">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            const names = Array.from({ length: count }, (_, i) => `Grupo ${String.fromCharCode(65 + i)}`);
            run(startFn({ data: { lessonId: lesson.id, names } }), "Grupos criados. Distribua os alunos.");
          }}
        >
          <label className="block text-sm">Quantidade
            <input type="number" min={1} max={12} value={count} onChange={(e) => setCount(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} className={field} />
          </label>
          <button className={primary}>Formar grupos</button>
        </form>
      </Box>
    );
  }
  return (
    <Box title="Grupos em andamento">
      <p className="text-xs text-muted-foreground">Cada grupo tem sala de mídia e chat próprios. Ao mover, o aluno sai da sala anterior antes de entrar na nova.</p>
      <ul className="divide-y divide-border rounded-md border border-border text-sm">
        {(admitted.data ?? []).map((u) => (
          <li key={u} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2">
            <span className="min-w-0 truncate">{nameOf(u)}</span>
            <label className="shrink-0">
              <span className="sr-only">Sala de {nameOf(u)}</span>
              <select
                value={byUser.get(u) ?? ""}
                onChange={(e) => run(assignFn({ data: { lessonId: lesson.id, userId: u, groupId: e.target.value || null } }))}
                className="rounded-md border border-input bg-background px-2 py-1"
              >
                <option value="">Plenário</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" className={primary} onClick={() => run(endFn({ data: { lessonId: lesson.id } }), "Atividade em grupo encerrada. Todos voltaram ao plenário.")}>
        Encerrar grupos e voltar ao plenário
      </button>
    </Box>
  );
}

function Chat({ lesson, isTeacher, userId, nameOf, tz, groups, myGroup, onMsg }: {
  lesson: LiveLessonRow; isTeacher: boolean; userId: string; nameOf: (id: string) => string; tz: string;
  groups: { id: string; name: string }[]; myGroup: string | null; onMsg: (m: string) => void;
}) {
  const qc = useQueryClient();
  const [channel, setChannel] = useState<string | null>(null);
  const target = isTeacher ? (groups.some((g) => g.id === channel) ? channel : null) : channel === myGroup ? myGroup : null;
  const msgs = useQuery({
    queryKey: ["lesson-chat", lesson.id, target],
    refetchInterval: POLL,
    queryFn: async () => {
      let q = supabase.from("lesson_messages").select("id, author_id, body, created_at").eq("lesson_id", lesson.id).order("created_at", { ascending: false }).limit(50);
      q = target ? q.eq("group_id", target) : q.is("group_id", null);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });
  const canSend = isTeacher || (target ? true : lesson.chat_mode === "all");
  const modeLabel = { all: "Todos podem escrever", teachers: "Só professores escrevem", off: "Chat desligado" }[lesson.chat_mode];
  return (
    <Box title="Chat da aula">
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="block">Canal
          <select value={target ?? ""} onChange={(e) => setChannel(e.target.value || null)} className={field}>
            <option value="">Plenário</option>
            {isTeacher ? groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>) : myGroup && <option value={myGroup}>{groups.find((g) => g.id === myGroup)?.name ?? "Meu grupo"}</option>}
          </select>
        </label>
        {isTeacher ? (
          <label className="block">Modo do chat do plenário
            <select value={lesson.chat_mode} onChange={(e) => rpc("set_lesson_chat_mode", { _lesson: lesson.id, _mode: e.target.value }).then(() => qc.invalidateQueries({ queryKey: ["lessons"] })).catch((err: unknown) => onMsg(friendlyError(err)))} className={field}>
              <option value="all">Todos podem escrever</option>
              <option value="teachers">Só professores escrevem</option>
              <option value="off">Desligado para alunos</option>
            </select>
          </label>
        ) : (
          <p className="text-xs text-muted-foreground">Plenário: {modeLabel}</p>
        )}
      </div>
      <ol aria-live="polite" className="max-h-60 space-y-1 overflow-y-auto rounded-md border border-border p-2 text-sm">
        {msgs.data?.length === 0 && <li className="text-muted-foreground">Sem mensagens.</li>}
        {msgs.data?.map((m) => (
          <li key={m.id}>
            <span className="font-medium">{m.author_id === userId ? "Você" : nameOf(m.author_id)}</span>{" "}
            <span className="text-xs text-muted-foreground">{formatInTimeZone(m.created_at, tz, { timeStyle: "short" })}</span>
            <p className="whitespace-pre-wrap break-words">{m.body}</p>
          </li>
        ))}
      </ol>
      {canSend ? (
        <form
          className="flex gap-2"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const form = e.currentTarget;
            const body = String(new FormData(form).get("body") ?? "");
            rpc("send_lesson_message", { _lesson: lesson.id, _group: target, _client_id: crypto.randomUUID(), _body: body })
              .then(() => { form.reset(); void qc.invalidateQueries({ queryKey: ["lesson-chat", lesson.id, target] }); })
              .catch((err: unknown) => onMsg(friendlyError(err)));
          }}
        >
          <label className="sr-only" htmlFor="lesson-chat-input">Mensagem</label>
          <input id="lesson-chat-input" name="body" required maxLength={2000} className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-1.5 text-sm" />
          <button className={primary}>Enviar</button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">O professor fechou o chat do plenário para alunos.</p>
      )}
    </Box>
  );
}

function Polls({ lessonId, isTeacher, userId }: { lessonId: string; isTeacher: boolean; userId: string }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const polls = useQuery({
    queryKey: ["polls", lessonId],
    refetchInterval: POLL,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_polls").select("id, question, options, status").eq("lesson_id", lessonId).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const ids = (polls.data ?? []).map((p) => p.id);
  const votes = useQuery({
    queryKey: ["poll-votes", lessonId, ids.join(",")],
    enabled: ids.length > 0,
    refetchInterval: POLL,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_poll_votes").select("poll_id, user_id, option_index").in("poll_id", ids);
      if (error) throw error;
      return data ?? [];
    },
  });
  const inv = () => { void qc.invalidateQueries({ queryKey: ["polls", lessonId] }); void qc.invalidateQueries({ queryKey: ["poll-votes", lessonId] }); };
  return (
    <Box title="Enquetes">
      {polls.data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma enquete.</p>}
      <ul className="space-y-2 text-sm">
        {polls.data?.map((p) => {
          const vs = (votes.data ?? []).filter((v) => v.poll_id === p.id);
          const mine = vs.find((v) => v.user_id === userId);
          const showResults = isTeacher || p.status === "closed";
          return (
            <li key={p.id} className="rounded-md border border-border p-2">
              <p className="font-medium">{p.question} <span className="text-xs text-muted-foreground">({p.status === "open" ? "Aberta" : "Encerrada"})</span></p>
              <ul className="mt-1 space-y-1">
                {p.options.map((o, i) => {
                  const n = vs.filter((v) => v.option_index === i).length;
                  return (
                    <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <span className="min-w-0">{o}{mine?.option_index === i ? " · seu voto" : ""}</span>
                      {showResults ? <span>{n} voto(s)</span> : !mine && p.status === "open" && !isTeacher && (
                        <button type="button" className={btn} onClick={() => rpc("vote_lesson_poll", { _poll: p.id, _option: i }).then(inv).catch((e: unknown) => setMsg(friendlyError(e)))}>Votar</button>
                      )}
                    </li>
                  );
                })}
              </ul>
              {isTeacher && p.status === "open" && (
                <button type="button" className={`${btn} mt-2`} onClick={() => rpc("close_lesson_poll", { _poll: p.id }).then(inv).catch((e: unknown) => setMsg(friendlyError(e)))}>Encerrar enquete</button>
              )}
              {!isTeacher && mine && p.status === "open" && <p className="mt-1 text-xs text-muted-foreground">Voto registrado. O resultado aparece quando o professor encerrar.</p>}
            </li>
          );
        })}
      </ul>
      {isTeacher && (
        <form
          className="space-y-2"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            const options = String(f.get("options") ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
            rpc("create_lesson_poll", { _lesson: lessonId, _question: String(f.get("q")), _options: options })
              .then(() => { form.reset(); inv(); })
              .catch((err: unknown) => setMsg(friendlyError(err)));
          }}
        >
          <label className="block text-sm">Pergunta<input name="q" required maxLength={300} className={field} /></label>
          <label className="block text-sm">Opções (uma por linha, 2 a 6)<textarea name="options" required rows={3} className={field} /></label>
          <button className={btn}>Abrir enquete</button>
        </form>
      )}
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </Box>
  );
}

/** Teacher-only report. Participation and learning are shown separately; camera/connection are never attention. */
export function LessonMetrics({ lessonId, classId, nameOf, tz }: { lessonId: string; classId: string; nameOf: (id: string) => string; tz: string }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const data = useQuery({
    queryKey: ["lesson-metrics", lessonId],
    refetchInterval: 15_000,
    queryFn: async () => {
      const [students, intervals, hands, stage, acts, polls] = await Promise.all([
        supabase.from("class_members").select("user_id").eq("class_id", classId).eq("role", "student"),
        supabase.from("lesson_presence_intervals").select("id, user_id, room, joined_at, left_at, source, superseded_by, correction_reason").eq("lesson_id", lessonId).order("joined_at"),
        supabase.from("lesson_hands").select("user_id, raise_count").eq("lesson_id", lessonId),
        supabase.from("lesson_stage").select("user_id").eq("lesson_id", lessonId),
        supabase.from("lesson_activities").select("id").eq("lesson_id", lessonId),
        supabase.from("lesson_polls").select("id").eq("lesson_id", lessonId),
      ]);
      const actIds = (acts.data ?? []).map((a) => a.id);
      const pollIds = (polls.data ?? []).map((p) => p.id);
      const [subs, votes] = await Promise.all([
        actIds.length ? supabase.from("activity_submissions").select("student_id, feedback_at").in("activity_id", actIds) : Promise.resolve({ data: [] as { student_id: string; feedback_at: string | null }[] }),
        pollIds.length ? supabase.from("lesson_poll_votes").select("user_id").in("poll_id", pollIds) : Promise.resolve({ data: [] as { user_id: string }[] }),
      ]);
      return {
        students: (students.data ?? []).map((s) => s.user_id),
        intervals: intervals.data ?? [],
        hands: hands.data ?? [],
        stage: stage.data ?? [],
        subs: subs.data ?? [],
        votes: votes.data ?? [],
        activities: actIds.length,
        polls: pollIds.length,
      };
    },
  });
  useEffect(() => setMsg(null), [lessonId]);
  const d = data.data;
  if (!d) return <p role="status" className="text-sm text-muted-foreground">Carregando relatório…</p>;
  return (
    <div className="space-y-3">
      <Box title="Participação (presença registrada pelo serviço de chamadas)">
        <p className="text-xs text-muted-foreground">Tempo conectado à aula ou aos grupos, segundo eventos do servidor de mídia. Não mede atenção; câmera ligada não conta como prova.</p>
        <table className="w-full text-left text-sm">
          <thead><tr><th className="py-1">Aluno</th><th>Minutos</th><th>Mãos</th><th>Falas</th></tr></thead>
          <tbody>
            {d.students.map((u) => (
              <tr key={u} className="border-t border-border">
                <td className="py-1">{nameOf(u)}</td>
                <td>{participationMinutes(d.intervals.filter((i) => i.user_id === u))}</td>
                <td>{d.hands.find((h) => h.user_id === u)?.raise_count ?? 0}</td>
                <td>{d.stage.filter((s) => s.user_id === u).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details className="text-sm">
          <summary>Intervalos e correções</summary>
          <ul className="mt-2 space-y-1">
            {d.intervals.length === 0 && <li className="text-muted-foreground">Nenhum evento recebido. Verifique se o aviso de eventos do serviço de chamadas está configurado.</li>}
            {d.intervals.map((i) => (
              <li key={i.id} className={i.superseded_by ? "text-muted-foreground line-through" : ""}>
                {nameOf(i.user_id)} · {formatInTimeZone(i.joined_at, tz, { timeStyle: "short" })}–{i.left_at ? formatInTimeZone(i.left_at, tz, { timeStyle: "short" }) : "em andamento"}
                {i.source === "correction" ? ` · correção: ${i.correction_reason}` : ""}{i.superseded_by ? " (substituído)" : ""}
              </li>
            ))}
          </ul>
          <form
            className="mt-2 grid gap-2 sm:grid-cols-2"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const day = utcToZonedLocal(new Date().toISOString(), tz).slice(0, 10);
              const toIso = (hhmm: string) => (hhmm ? zonedLocalToUtc(`${day}T${hhmm}`, tz) : null);
              rpc("correct_presence", {
                _lesson: lessonId, _user: String(f.get("user")), _joined: toIso(String(f.get("from"))), _left: toIso(String(f.get("to"))),
                _reason: String(f.get("reason")), _supersedes: String(f.get("supersedes") || "") || null,
              })
                .then(() => { form.reset(); setMsg("Correção registrada com autor e motivo."); void qc.invalidateQueries({ queryKey: ["lesson-metrics", lessonId] }); })
                .catch((err: unknown) => setMsg(friendlyError(err)));
            }}
          >
            <p className="font-medium sm:col-span-2">Corrigir presença (fica auditada)</p>
            <label className="block">Aluno<select name="user" className={field}>{d.students.map((u) => <option key={u} value={u}>{nameOf(u)}</option>)}</select></label>
            <label className="block">Substitui intervalo
              <select name="supersedes" className={field}>
                <option value="">Nenhum (acrescentar)</option>
                {d.intervals.filter((i) => !i.superseded_by).map((i) => <option key={i.id} value={i.id}>{nameOf(i.user_id)} {formatInTimeZone(i.joined_at, tz, { timeStyle: "short" })}</option>)}
              </select>
            </label>
            <label className="block">Início (hoje, fuso {tz})<input name="from" type="time" required className={field} /></label>
            <label className="block">Fim<input name="to" type="time" className={field} /></label>
            <label className="block sm:col-span-2">Motivo<input name="reason" required minLength={3} maxLength={500} className={field} /></label>
            <button className={`${btn} sm:justify-self-start`}>Registrar correção</button>
          </form>
        </details>
      </Box>
      <Box title="Aprendizagem">
        <table className="w-full text-left text-sm">
          <thead><tr><th className="py-1">Aluno</th><th>Atividades entregues ({d.activities})</th><th>Com feedback</th><th>Enquetes respondidas ({d.polls})</th></tr></thead>
          <tbody>
            {d.students.map((u) => {
              const s = d.subs.filter((x) => x.student_id === u);
              return (
                <tr key={u} className="border-t border-border">
                  <td className="py-1">{nameOf(u)}</td>
                  <td>{s.length}</td>
                  <td>{s.filter((x) => x.feedback_at).length}</td>
                  <td>{d.votes.filter((v) => v.user_id === u).length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Box>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}
