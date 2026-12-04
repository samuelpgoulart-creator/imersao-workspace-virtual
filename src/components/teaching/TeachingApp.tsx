import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouteContext } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, BriefcaseBusiness, CalendarDays, DoorOpen, GraduationCap, Map as MapIcon, Settings2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { changeLessonStatus, removeClassMemberAndEject } from "@/lib/teaching.functions";
import { friendlyError } from "@/lib/errors";
import { DEFAULT_TIME_ZONE, formatInTimeZone, zonedLocalToUtc } from "@/lib/time";
import { getActiveWorkspaceId, membersQuery, myWorkspacesQuery, setActiveWorkspaceId, workspaceContextQuery, type Member, type WorkspaceContext } from "@/modules/organizations/workspaces";
import { canTransition, lessonStatusLabel, lessonTransitions, selectFeaturedLesson, transitionActionLabel, type LessonStatus } from "@/modules/teaching/lesson-state";

import { CallPanel } from "../office/CallPanel";
import { LessonMetrics, LiveLesson } from "./LiveLesson";
import { TeachingCampus, TeachingRooms } from "./TeachingCampus";

const btn = "inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary disabled:opacity-50";
const primary = "inline-flex items-center justify-center rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50";
const field = "mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm";
export const TIME_ZONES = ["America/Sao_Paulo", "America/Manaus", "America/Noronha", "America/Rio_Branco", "Europe/Lisbon", "UTC"] as const;

type ClassRole = "teacher" | "student";
interface ClassRow { id: string; name: string; time_zone: string; course_id: string; course: { title: string } | null }
interface LessonRow {
  id: string; class_id: string; title: string; description: string; starts_at: string | null; ends_at: string | null;
  status: LessonStatus; admission_mode: "waiting_room" | "direct"; late_join: boolean; live_at: string | null; ended_at: string | null;
  chat_mode: "all" | "teachers" | "off"; groups_active: boolean;
}
const lessonFields = "id, class_id, title, description, starts_at, ends_at, status, admission_mode, late_join, live_at, ended_at, chat_mode, groups_active";

const teachingSections = [
  { id: "map", label: "Mapa", icon: MapIcon },
  { id: "rooms", label: "Salas", icon: DoorOpen },
  { id: "classes", label: "Turmas", icon: GraduationCap },
  { id: "admin", label: "Gestão", icon: Settings2 },
] as const;
type TeachingSection = (typeof teachingSections)[number]["id"];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border p-4">
      <h2 className="text-lg">{title}</h2>
      <div className="mt-3 space-y-3 text-sm">{children}</div>
    </section>
  );
}

function useRpc<A>(fn: (a: A) => Promise<unknown>, invalidate: unknown[][]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => invalidate.forEach((k) => void qc.invalidateQueries({ queryKey: k })),
  });
}

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await (supabase.rpc as unknown as (n: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(name, args);
  if (error) throw error;
  return data;
}

export function TeachingApp() {
  const { userId } = useRouteContext({ from: "/_authenticated" });
  const [activeId, setActiveId] = useState(() => getActiveWorkspaceId());
  const ctx = useQuery({ ...workspaceContextQuery(activeId ?? "none"), enabled: Boolean(activeId), refetchInterval: 60_000 });
  const profile = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("display_name, appearance_key, avatar_config").eq("id", userId).single();
      if (error) throw error;
      return data;
    },
  });
  if (!activeId || ctx.isError) {
    if (ctx.isError) setActiveWorkspaceId(null);
    return (
      <TeachingWorkspacePicker userId={userId} onSelect={(workspaceId) => {
        setActiveWorkspaceId(workspaceId);
        if (workspaceId === activeId) void ctx.refetch();
        else setActiveId(workspaceId);
      }} />
    );
  }
  if (!ctx.data || !profile.data) return <p role="status" className="p-6 text-muted-foreground">Carregando…</p>;
  return <TeachingShell key={ctx.data.workspaceId} ctx={ctx.data} userId={userId} profile={profile.data} onChangeWorkspace={() => setActiveId(null)} />;
}

function TeachingWorkspacePicker({ userId, onSelect }: { userId: string; onSelect: (id: string) => void }) {
  const workspaces = useQuery(myWorkspacesQuery(userId));
  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <GraduationCap className="mb-4 size-7 text-primary" aria-hidden="true" />
      <h1 className="text-2xl">Escolha uma organização para acessar o Ensino</h1>
      {workspaces.isPending && <p role="status" className="mt-4 text-muted-foreground">Buscando suas organizações…</p>}
      {workspaces.isError && <p role="alert" className="mt-4 text-primary">{friendlyError(workspaces.error)}</p>}
      {workspaces.data?.length === 0 && (
        <p className="mt-4 text-muted-foreground">Aceite o convite da sua instituição para acessar o Ensino.</p>
      )}
      <ul className="mt-5 grid gap-2">
        {workspaces.data?.map((workspace) => (
          <li key={workspace.id}>
            <button type="button" className={`${btn} min-h-12 w-full justify-between gap-3 text-left`} onClick={() => onSelect(workspace.id)}>
              {workspace.name}
              <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
            </button>
          </li>
        ))}
      </ul>
      <Link to="/organizacoes" className={`${btn} mt-5`}>Ver organizações</Link>
    </main>
  );
}

function TeachingShell({ ctx, userId, profile, onChangeWorkspace }: {
  ctx: WorkspaceContext;
  userId: string;
  profile: { display_name: string; appearance_key: string; avatar_config: unknown };
  onChangeWorkspace: () => void;
}) {
  const isAdmin = ctx.role === "owner" || ctx.role === "admin";
  const members = useQuery(membersQuery(ctx.workspaceId));
  const [classId, setClassId] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [viewTz, setViewTz] = useState<string | null>(null);
  const [section, setSection] = useState<TeachingSection>("map");
  const [mapEnabled, setMapEnabled] = useState(true);
  const [hasWebGL, setHasWebGL] = useState<boolean | null>(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  const showMap = mapEnabled && hasWebGL !== false && !sceneFailed;
  const activeSection = section === "map" && !showMap ? "rooms" : section;
  const mapVisible = showMap && (activeSection === "map" || activeSection === "rooms");

  const classes = useQuery({
    queryKey: ["classes", ctx.workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name, time_zone, course_id, course:courses(title)").eq("workspace_id", ctx.workspaceId).order("created_at");
      if (error) throw error;
      return (data ?? []) as ClassRow[];
    },
  });
  const myRoles = useQuery({
    queryKey: ["my-class-roles", ctx.workspaceId, userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("class_members").select("class_id, role").eq("workspace_id", ctx.workspaceId).eq("user_id", userId);
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.class_id, r.role as ClassRole]));
    },
  });

  const cls = classes.data?.find((c) => c.id === classId) ?? null;
  const tz = viewTz ?? cls?.time_zone ?? ctx.timeZone ?? DEFAULT_TIME_ZONE;
  const studentClasses = (classes.data ?? []).filter((c) => myRoles.data?.get(c.id) === "student");
  const studentClassIds = studentClasses.map((c) => c.id).sort();
  const studentLessons = useQuery({
    queryKey: ["student-upcoming-lessons", ctx.workspaceId, userId, studentClassIds],
    enabled: studentClassIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lessons")
        .select(lessonFields)
        .in("class_id", studentClassIds)
        .in("status", ["scheduled", "open", "live"])
        .order("starts_at", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return (data ?? []) as LessonRow[];
    },
    refetchInterval: 10_000,
  });
  const featured = selectFeaturedLesson(studentLessons.data ?? [], Date.now());
  const featuredClass = studentClasses.find((c) => c.id === featured?.class_id);
  const openFeaturedLesson = () => {
    if (!featured || !featuredClass) return;
    setClassId(featuredClass.id);
    setLessonId(featured.id);
    setViewTz(null);
    setSection("classes");
    if (activeSection === "classes" && lessonId === featured.id) document.getElementById("lesson-h")?.focus();
  };

  return (
    <div data-map={mapVisible} className="office-shell relative isolate grid h-dvh min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      <header className="office-surface relative z-20 mx-2 mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl px-3 py-1.5 sm:mx-4 sm:mt-3 sm:max-w-[calc(100%-2rem)] sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link to="/" aria-label="SmartPlace" className="hidden shrink-0 sm:block">
            <img src="/smartplace-logo.png" alt="" className="w-26" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base">Ensino</h1>
            <p className="truncate text-xs text-muted-foreground" title={ctx.name}>{ctx.name}</p>
          </div>
        </div>
        <nav aria-label="Atalhos do Ensino" className="flex min-w-0 items-center gap-0.5 sm:gap-1">
          {hasWebGL === true && (
            <button type="button" aria-pressed={showMap} aria-controls="teaching-map" aria-label="Mapa 3D" title="Mapa 3D" className={`${btn} min-h-10 gap-1.5 px-2 aria-pressed:bg-secondary`} onClick={() => {
              if (!showMap) setSection("map");
              setMapEnabled(!showMap);
              setSceneFailed(false);
            }}><MapIcon aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Mapa 3D</span></button>
          )}
          <Link to="/escritorio" aria-label="Escritório" title="Escritório" className={`${btn} min-h-10 gap-1.5 px-2`}><BriefcaseBusiness aria-hidden="true" className="size-4" /><span className="hidden sm:inline">Escritório</span></Link>
          <button type="button" className={`${btn} min-h-10 px-2`} onClick={onChangeWorkspace}><span className="sm:hidden">Trocar org.</span><span className="hidden sm:inline">Trocar organização</span></button>
        </nav>
      </header>
      <main className="relative min-h-0 min-w-0">
        <section id="teaching-map" aria-label="Campus 3D" hidden={!mapVisible} className={`absolute inset-x-0 top-0 overflow-hidden ${activeSection === "rooms" ? "bottom-[42%] lg:bottom-0" : "bottom-0"}`}>
          <TeachingCampus displayName={profile.display_name} appearanceKey={profile.appearance_key} avatarConfig={profile.avatar_config} visible={mapVisible && hasWebGL === true} onWebGL={setHasWebGL} onFailure={setSceneFailed} />
        </section>
        {activeSection === "map" && hasWebGL === null && <p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">Preparando campus…</p>}
        {activeSection === "map" && featured && featuredClass && (
          <button type="button" className="office-surface absolute left-2 top-2 z-10 flex max-w-[calc(100%-9.5rem)] items-center gap-2 rounded-2xl px-3 py-2 text-left text-sm hover:text-primary sm:left-4 sm:top-3" onClick={openFeaturedLesson}>
            <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 truncate">{featured.status === "live" ? "Aula ao vivo" : featured.status === "open" ? "Entrada aberta" : "Próxima aula"} · {featured.title}</span>
          </button>
        )}
        <section aria-label="Salas" hidden={activeSection !== "rooms"} className={`office-surface absolute z-10 min-w-0 overflow-auto rounded-2xl p-3 sm:p-4 ${mapVisible ? "inset-x-2 bottom-2 top-[59%] lg:left-auto lg:right-4 lg:top-16 lg:w-80" : "inset-x-2 bottom-2 top-2 mx-auto max-w-3xl sm:inset-x-4"}`}>
          <h2 className="mb-2 text-base">Salas do campus</h2>
          {!showMap && <p role="status" className="mb-3 text-sm text-muted-foreground">{sceneFailed ? "O campus 3D foi interrompido. Use Mapa 3D para tentar novamente." : hasWebGL === false ? "3D indisponível neste navegador. Você pode escolher a sala no Modo direto." : "Modo direto"}</p>}
          <TeachingRooms onArrival={() => setSection(showMap ? "map" : "rooms")} />
        </section>
        {isAdmin && (
          <div hidden={activeSection !== "admin"} className="absolute inset-0 min-w-0 overflow-auto overscroll-contain px-3 py-3 sm:px-4">
            <div className="mx-auto max-w-6xl"><AdminStructure ctx={ctx} classes={classes.data ?? []} members={members.data ?? []} /></div>
          </div>
        )}
        <div hidden={activeSection !== "classes"} className="absolute inset-0 min-w-0 overflow-auto overscroll-contain px-3 py-3 sm:px-4">
          <div className="mx-auto grid max-w-6xl min-w-0 gap-4 wrap-anywhere">
            {featured && featuredClass && (
              <StudentNextLesson lesson={featured} cls={featuredClass} onOpen={openFeaturedLesson} />
            )}
            {studentClassIds.length > 0 && !featured && (
              <p role="status" className="text-sm text-muted-foreground">
                {studentLessons.isPending
                  ? "Buscando a próxima aula…"
                  : studentLessons.isError
                    ? "Não foi possível consultar a próxima aula. Você pode acessar suas turmas abaixo."
                    : "Nenhuma aula aberta, ao vivo ou agendada nas suas turmas."}
              </p>
            )}

            <Section title="Minhas turmas">
              {classes.isPending && <p role="status">Carregando turmas…</p>}
              {classes.data?.length === 0 && <p className="text-muted-foreground">Nenhuma turma disponível para você.</p>}
              <ul className="grid gap-2 sm:grid-cols-2">
                {classes.data?.map((c) => {
                  const r = myRoles.data?.get(c.id);
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        aria-pressed={classId === c.id}
                        onClick={() => { setClassId(c.id); setLessonId(null); setViewTz(null); }}
                        className={`w-full rounded-md border p-3 text-left ${classId === c.id ? "border-primary" : "border-border"}`}
                      >
                        <span className="block font-medium">{c.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {c.course?.title} · {r === "teacher" ? "Você é professor" : r === "student" ? "Você é aluno" : "Gestão institucional"} · Fuso {c.time_zone}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Section>

            {cls && (
              <ClassView
                key={cls.id}
                cls={cls}
                role={myRoles.data?.get(cls.id) ?? null}
                tz={tz}
                onTz={setViewTz}
                lessonId={lessonId}
                onLesson={setLessonId}
                members={members.data ?? []}
                ctx={ctx}
                userId={userId}
              />
            )}
          </div>
        </div>
      </main>
      <nav aria-label="Navegação do Ensino" className="office-surface relative z-20 mx-auto mb-2 flex max-w-[calc(100%-1rem)] gap-0.5 rounded-2xl p-1 sm:mb-3 sm:gap-1 sm:p-1.5">
        {teachingSections.filter(({ id }) => id !== "admin" || isAdmin).map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" disabled={id === "map" && !showMap} aria-pressed={activeSection === id} className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1.5 text-xs font-medium hover:bg-secondary aria-pressed:bg-primary/15 aria-pressed:text-primary disabled:opacity-45 sm:flex-row sm:gap-2 sm:px-4" onClick={() => setSection(id)}>
            <Icon aria-hidden="true" className="size-4 shrink-0" />{label}
          </button>
        ))}
      </nav>
    </div>
  );
}

function StudentNextLesson({ lesson, cls, onOpen }: { lesson: LessonRow; cls: ClassRow; onOpen: () => void }) {
  const isLive = lesson.status === "live";
  const isOpen = lesson.status === "open";
  const waiting = lesson.admission_mode === "waiting_room";
  const heading = isLive ? "Aula ao vivo" : isOpen ? "Entrada aberta" : "Próxima aula";
  const action = isOpen && waiting ? "Ir para a sala de espera" : "Abrir aula";

  return (
    <section aria-labelledby="student-next-lesson" className="grid gap-4 rounded-2xl border border-primary/35 bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
      <div>
        <h2 id="student-next-lesson" className="flex items-center gap-2 text-sm font-semibold text-primary">
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
          {heading}
        </h2>
        <p className="mt-2 font-heading text-xl font-semibold sm:text-2xl">{lesson.title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{[cls.course?.title, cls.name].filter(Boolean).join(" · ")}</p>
        {lesson.starts_at && (
          <p className="mt-2 text-sm">
            <time dateTime={lesson.starts_at}>{formatInTimeZone(lesson.starts_at, cls.time_zone, { dateStyle: "long", timeStyle: "short" })}</time>
            <span className="text-muted-foreground"> · Horário da turma</span>
          </p>
        )}
      </div>
      <button type="button" className={`${primary} min-h-11 gap-2`} onClick={onOpen}>
        {action}
        <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
      </button>
    </section>
  );
}

function AdminStructure({ ctx, classes, members }: { ctx: WorkspaceContext; classes: ClassRow[]; members: Member[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const courses = useQuery({
    queryKey: ["courses", ctx.workspaceId],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("id, title").eq("workspace_id", ctx.workspaceId).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [enrollClass, setEnrollClass] = useState("");
  const enrolled = useQuery({
    queryKey: ["class-members", enrollClass],
    enabled: Boolean(enrollClass),
    queryFn: async () => {
      const { data, error } = await supabase.from("class_members").select("user_id, role").eq("class_id", enrollClass);
      if (error) throw error;
      return data ?? [];
    },
  });
  const createCourse = useRpc((a: { title: string; desc: string }) => rpc("create_course", { _ws: ctx.workspaceId, _title: a.title, _description: a.desc }), [["courses", ctx.workspaceId]]);
  const createClass = useRpc((a: { course: string; name: string; tz: string }) => rpc("create_class", { _course: a.course, _name: a.name, _time_zone: a.tz }), [["classes", ctx.workspaceId]]);
  const enroll = useRpc((a: { user: string; role: ClassRole }) => rpc("set_class_member", { _class: enrollClass, _user: a.user, _role: a.role }), [["class-members", enrollClass], ["my-class-roles"]]);
  const removeFn = useServerFn(removeClassMemberAndEject);
  const unenroll = useRpc((user: string) => removeFn({ data: { classId: enrollClass, userId: user } }), [["class-members", enrollClass], ["my-class-roles"]]);
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.displayName ?? "Pessoa";
  const run = (p: Promise<unknown>, ok: string) => p.then(() => setMsg(ok)).catch((e: unknown) => setMsg(friendlyError(e)));

  return (
    <Section title="Estrutura institucional (administradores)">
      <p className="text-muted-foreground">Administradores gerenciam cursos, turmas e matrículas. Para ver materiais e entregas é preciso ser professor da turma.</p>
      <div className="grid gap-4 md:grid-cols-3">
        <form
          className="space-y-2"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const form = e.currentTarget;
            void run(createCourse.mutateAsync({ title: String(f.get("title")), desc: String(f.get("desc") ?? "") }).then(() => form.reset()), "Curso criado.");
          }}
        >
          <h3 className="font-semibold">Novo curso</h3>
          <label className="block">Título<input name="title" required maxLength={160} className={field} /></label>
          <label className="block">Descrição<textarea name="desc" maxLength={4000} className={field} /></label>
          <button className={primary} disabled={createCourse.isPending}>Criar curso</button>
        </form>
        <form
          className="space-y-2"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const form = e.currentTarget;
            void run(createClass.mutateAsync({ course: String(f.get("course")), name: String(f.get("name")), tz: String(f.get("tz")) }).then(() => form.reset()), "Turma criada.");
          }}
        >
          <h3 className="font-semibold">Nova turma</h3>
          <label className="block">Curso
            <select name="course" required className={field}>
              {courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className="block">Nome<input name="name" required maxLength={120} className={field} /></label>
          <label className="block">Fuso da turma
            <select name="tz" defaultValue={DEFAULT_TIME_ZONE} className={field}>
              {TIME_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </label>
          <button className={primary} disabled={createClass.isPending || !courses.data?.length}>Criar turma</button>
        </form>
        <div className="space-y-2">
          <h3 className="font-semibold">Matrículas e professores</h3>
          <label className="block">Turma
            <select value={enrollClass} onChange={(e) => setEnrollClass(e.target.value)} className={field}>
              <option value="">Selecione…</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          {enrollClass && (
            <form
              className="space-y-2"
              onSubmit={(e: FormEvent<HTMLFormElement>) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(enroll.mutateAsync({ user: String(f.get("user")), role: String(f.get("role")) as ClassRole }), "Participação salva.");
              }}
            >
              <label className="block">Pessoa
                <select name="user" required className={field}>
                  {members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}
                </select>
              </label>
              <label className="block">Papel na turma
                <select name="role" className={field}>
                  <option value="student">Aluno</option>
                  <option value="teacher">Professor</option>
                </select>
              </label>
              <button className={primary} disabled={enroll.isPending}>Salvar</button>
            </form>
          )}
          {enrolled.data && (
            <ul className="divide-y divide-border rounded-md border border-border">
              {enrolled.data.length === 0 && <li className="p-2 text-muted-foreground">Ninguém matriculado.</li>}
              {enrolled.data.map((m) => (
                <li key={m.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2">
                  <span className="min-w-0 truncate">{nameOf(m.user_id)} · {m.role === "teacher" ? "Professor" : "Aluno"}</span>
                  <button type="button" className={btn} onClick={() => void run(unenroll.mutateAsync(m.user_id), "Removido da turma.")}>Remover</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {msg && <p role="status">{msg}</p>}
    </Section>
  );
}

function ClassView(p: {
  cls: ClassRow; role: ClassRole | null; tz: string; onTz: (z: string) => void; lessonId: string | null; onLesson: (id: string) => void;
  members: Member[]; ctx: WorkspaceContext; userId: string;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const lessons = useQuery({
    queryKey: ["lessons", p.cls.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("lessons").select(lessonFields).eq("class_id", p.cls.id).order("starts_at", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return (data ?? []) as LessonRow[];
    },
    refetchInterval: 10_000,
  });
  const create = useRpc(
    (a: { title: string; desc: string; starts: string | null; ends: string | null }) =>
      rpc("create_lesson", { _class: p.cls.id, _title: a.title, _description: a.desc, _starts: a.starts, _ends: a.ends }),
    [["lessons", p.cls.id]],
  );
  const lesson = lessons.data?.find((l) => l.id === p.lessonId) ?? null;
  const fmt = (iso: string | null) => (iso ? formatInTimeZone(iso, p.tz) : "sem horário");

  return (
    <Section title={p.cls.name}>
      <label className="block max-w-xs">Exibir horários no fuso
        <select value={p.tz} onChange={(e) => p.onTz(e.target.value)} className={field}>
          {Array.from(new Set([p.cls.time_zone, ...TIME_ZONES])).map((z) => <option key={z} value={z}>{z}{z === p.cls.time_zone ? " (da turma)" : ""}</option>)}
        </select>
      </label>
      <h3 className="font-semibold">Aulas</h3>
      {lessons.data?.length === 0 && <p className="text-muted-foreground">Nenhuma aula {p.role === "student" ? "publicada" : "criada"}.</p>}
      <ul className="divide-y divide-border rounded-md border border-border">
        {lessons.data?.map((l) => (
          <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2">
            <span className="min-w-0">
              <span className="block truncate font-medium">{l.title}</span>
              <span className="block text-xs text-muted-foreground">{fmt(l.starts_at)} · {lessonStatusLabel[l.status]}</span>
            </span>
            <button type="button" className={btn} aria-pressed={p.lessonId === l.id} onClick={() => p.onLesson(l.id)}>Abrir</button>
          </li>
        ))}
      </ul>
      {p.role === "teacher" && (
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const form = e.currentTarget;
            const s = String(f.get("starts") ?? "");
            const en = String(f.get("ends") ?? "");
            create
              .mutateAsync({
                title: String(f.get("title")),
                desc: String(f.get("desc") ?? ""),
                starts: s ? zonedLocalToUtc(s, p.cls.time_zone) : null,
                ends: en ? zonedLocalToUtc(en, p.cls.time_zone) : null,
              })
              .then(() => { form.reset(); setMsg("Aula criada como rascunho."); })
              .catch((err: unknown) => setMsg(friendlyError(err)));
          }}
        >
          <h4 className="font-semibold sm:col-span-2">Nova aula</h4>
          <label className="block sm:col-span-2">Título<input name="title" required maxLength={160} className={field} /></label>
          <label className="block sm:col-span-2">Descrição<textarea name="desc" maxLength={4000} className={field} /></label>
          <label className="block">Início ({p.cls.time_zone})<input name="starts" type="datetime-local" className={field} /></label>
          <label className="block">Término ({p.cls.time_zone})<input name="ends" type="datetime-local" className={field} /></label>
          <button className={`${primary} sm:col-span-2 sm:justify-self-start`} disabled={create.isPending}>Criar aula</button>
        </form>
      )}
      {msg && <p role="status">{msg}</p>}
      {lesson && <LessonView key={lesson.id} lesson={lesson} role={p.role} tz={p.tz} classId={p.cls.id} members={p.members} ctx={p.ctx} userId={p.userId} />}
    </Section>
  );
}

function LessonView({ lesson, role, tz, classId, members, ctx, userId }: { lesson: LessonRow; role: ClassRole | null; tz: string; classId: string; members: Member[]; ctx: WorkspaceContext; userId: string }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);
  const statusFn = useServerFn(changeLessonStatus);
  const isTeacher = role === "teacher";
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (role === "student") titleRef.current?.focus();
  }, [lesson.id, role]);
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.displayName ?? "Pessoa";
  const refresh = () => void qc.invalidateQueries({ queryKey: ["lessons", classId] });
  const run = (pr: Promise<unknown>, ok?: string) => pr.then(() => ok && setMsg(ok)).catch((e: unknown) => setMsg(friendlyError(e)));
  const fmt = (iso: string | null) => (iso ? formatInTimeZone(iso, tz) : "—");

  return (
    <article aria-labelledby="lesson-h" className="space-y-4 rounded-md border border-primary/40 p-4">
      <header>
        <h3 ref={titleRef} id="lesson-h" tabIndex={-1} className="text-lg">{lesson.title}</h3>
        <p className="text-muted-foreground">
          Estado: <strong>{lessonStatusLabel[lesson.status]}</strong> · Início {fmt(lesson.starts_at)} · Término {fmt(lesson.ends_at)} · Fuso {tz}
        </p>
        {lesson.description && <p className="mt-1 whitespace-pre-wrap">{lesson.description}</p>}
      </header>

      {!role && <p className="text-muted-foreground">Você gerencia a estrutura desta turma, mas não é professor dela: materiais, entregas e sala de espera não ficam visíveis.</p>}

      {isTeacher && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {lessonTransitions[lesson.status].map((to) => (
              <button
                key={to}
                type="button"
                className={to === "live" ? primary : btn}
                disabled={!canTransition(lesson.status, to, Boolean(lesson.starts_at))}
                onClick={() => void run(statusFn({ data: { lessonId: lesson.id, to } }).then(refresh), `Aula: ${lessonStatusLabel[to]}.`)}
              >
                {transitionActionLabel[to]}
              </button>
            ))}
          </div>
          {lesson.status !== "ended" && (
            <LessonSettings lesson={lesson} onDone={(m) => { setMsg(m); refresh(); }} />
          )}
        </div>
      )}

      {msg && <p role="status">{msg}</p>}

      {role === "student" && <StudentEntry lesson={lesson} userId={userId} ctx={ctx} nameOf={nameOf} tz={tz} classId={classId} />}
      {role && <Materials lessonId={lesson.id} isTeacher={isTeacher} />}
      {role && <Activities lesson={lesson} isTeacher={isTeacher} nameOf={nameOf} userId={userId} />}
      {isTeacher && (lesson.status === "open" || lesson.status === "live") && <WaitingRoom lesson={lesson} classId={classId} nameOf={nameOf} />}
      {isTeacher && lesson.status === "live" && <LiveLesson lesson={lesson} isTeacher userId={userId} ctx={ctx} nameOf={nameOf} tz={tz} classId={classId} />}
      {isTeacher && (lesson.status === "live" || lesson.status === "ended") && (
        <details>
          <summary className="cursor-pointer font-semibold">Relatório da aula (participação e aprendizagem)</summary>
          <div className="mt-2"><LessonMetrics lessonId={lesson.id} classId={classId} nameOf={nameOf} tz={tz} /></div>
        </details>
      )}
      {isTeacher && lesson.status === "open" && (
        <div>
          <h4 className="font-semibold">Chamada da aula</h4>
          <CallPanel workspaceId={ctx.workspaceId} role={ctx.role} defaultRoomKey="main_hall" lesson={{ lessonId: lesson.id, title: lesson.title, canShare: true }} />
        </div>
      )}
    </article>
  );
}

function LessonSettings({ lesson, onDone }: { lesson: LessonRow; onDone: (m: string) => void }) {
  const [admission, setAdmission] = useState(lesson.admission_mode);
  const [late, setLate] = useState(lesson.late_join);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        rpc("update_lesson_settings", { _lesson: lesson.id, _starts: lesson.starts_at, _ends: lesson.ends_at, _admission: admission, _late_join: late })
          .then(() => onDone("Configurações da aula salvas."))
          .catch((err: unknown) => onDone(friendlyError(err)));
      }}
    >
      <label className="block">Entrada
        <select value={admission} onChange={(e) => setAdmission(e.target.value as typeof admission)} className={field}>
          <option value="waiting_room">Sala de espera (professor admite)</option>
          <option value="direct">Direta para matriculados</option>
        </select>
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} /> Permitir entrada após o início
      </label>
      <button className={btn}>Salvar entrada</button>
    </form>
  );
}

function Materials({ lessonId, isTeacher }: { lessonId: string; isTeacher: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["materials", lessonId],
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_materials").select("id, title, body, released_at").eq("lesson_id", lessonId).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 15_000,
  });
  const add = useRpc((a: { title: string; body: string }) => rpc("add_lesson_material", { _lesson: lessonId, _title: a.title, _body: a.body }), [["materials", lessonId]]);
  const release = useRpc((a: { id: string; on: boolean }) => rpc("set_content_released", { _kind: "material", _id: a.id, _released: a.on }), [["materials", lessonId]]);
  return (
    <div className="space-y-2">
      <h4 className="font-semibold">Materiais</h4>
      {q.data?.length === 0 && <p className="text-muted-foreground">{isTeacher ? "Nenhum material." : "Nenhum material liberado."}</p>}
      <ul className="space-y-2">
        {q.data?.map((m) => (
          <li key={m.id} className="rounded-md border border-border p-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <p className="min-w-0 truncate font-medium">{m.title}{isTeacher && <span className="ml-2 text-xs text-muted-foreground">{m.released_at ? "Liberado" : "Não liberado"}</span>}</p>
              {isTeacher && (
                <button type="button" className={btn} onClick={() => release.mutate({ id: m.id, on: !m.released_at }, { onError: (e) => setMsg(friendlyError(e)) })}>
                  {m.released_at ? "Recolher" : "Liberar"}
                </button>
              )}
            </div>
            <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ul>
      {isTeacher && (
        <form
          className="space-y-2"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const form = e.currentTarget;
            add.mutateAsync({ title: String(f.get("title")), body: String(f.get("body")) }).then(() => form.reset()).catch((err: unknown) => setMsg(friendlyError(err)));
          }}
        >
          <label className="block">Título do material<input name="title" required maxLength={160} className={field} /></label>
          <label className="block">Conteúdo (texto)<textarea name="body" required maxLength={20000} rows={3} className={field} /></label>
          <button className={btn} disabled={add.isPending}>Adicionar material (não liberado)</button>
        </form>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}

function Activities({ lesson, isTeacher, nameOf, userId }: { lesson: LessonRow; isTeacher: boolean; nameOf: (id: string) => string; userId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const acts = useQuery({
    queryKey: ["activities", lesson.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_activities").select("id, prompt, released_at").eq("lesson_id", lesson.id).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 15_000,
  });
  const ids = (acts.data ?? []).map((a) => a.id);
  const subs = useQuery({
    queryKey: ["submissions", lesson.id, ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("activity_submissions").select("id, activity_id, student_id, body, updated_at, feedback, feedback_at").in("activity_id", ids);
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 10_000,
  });
  const add = useRpc((prompt: string) => rpc("add_lesson_activity", { _lesson: lesson.id, _prompt: prompt }), [["activities", lesson.id]]);
  const release = useRpc((a: { id: string; on: boolean }) => rpc("set_content_released", { _kind: "activity", _id: a.id, _released: a.on }), [["activities", lesson.id]]);
  const submit = useRpc((a: { id: string; body: string }) => rpc("submit_activity_answer", { _activity: a.id, _body: a.body }), [["submissions", lesson.id]]);
  const feedback = useRpc((a: { id: string; text: string }) => rpc("give_submission_feedback", { _submission: a.id, _feedback: a.text }), [["submissions", lesson.id]]);
  const canAnswer = lesson.status === "open" || lesson.status === "live";

  return (
    <div className="space-y-2">
      <h4 className="font-semibold">Atividades</h4>
      {acts.data?.length === 0 && <p className="text-muted-foreground">{isTeacher ? "Nenhuma atividade." : "Nenhuma atividade liberada."}</p>}
      <ul className="space-y-3">
        {acts.data?.map((a) => {
          const mine = subs.data?.find((s) => s.activity_id === a.id && s.student_id === userId);
          const all = subs.data?.filter((s) => s.activity_id === a.id) ?? [];
          return (
            <li key={a.id} className="space-y-2 rounded-md border border-border p-2">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <p className="min-w-0 whitespace-pre-wrap">{a.prompt}{isTeacher && <span className="ml-2 text-xs text-muted-foreground">{a.released_at ? "Liberada" : "Não liberada"}</span>}</p>
                {isTeacher && (
                  <button type="button" className={btn} onClick={() => release.mutate({ id: a.id, on: !a.released_at }, { onError: (e) => setMsg(friendlyError(e)) })}>
                    {a.released_at ? "Recolher" : "Liberar"}
                  </button>
                )}
              </div>
              {isTeacher ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">{all.length} resposta(s)</p>
                  {all.map((s) => (
                    <div key={s.id} className="rounded-md bg-secondary p-2">
                      <p className="font-medium">{nameOf(s.student_id)}</p>
                      <p className="whitespace-pre-wrap">{s.body}</p>
                      {s.feedback ? (
                        <p className="mt-1"><span className="font-medium">Seu feedback:</span> {s.feedback}</p>
                      ) : (
                        <form
                          className="mt-2 flex flex-wrap gap-2"
                          onSubmit={(e: FormEvent<HTMLFormElement>) => {
                            e.preventDefault();
                            const text = String(new FormData(e.currentTarget).get("fb"));
                            feedback.mutateAsync({ id: s.id, text }).then(() => setMsg("Feedback enviado.")).catch((err: unknown) => setMsg(friendlyError(err)));
                          }}
                        >
                          <label className="sr-only" htmlFor={`fb-${s.id}`}>Feedback para {nameOf(s.student_id)}</label>
                          <input id={`fb-${s.id}`} name="fb" required maxLength={4000} className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-1.5" />
                          <button className={btn}>Enviar feedback</button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {mine?.feedback ? (
                    <>
                      <p><span className="font-medium">Sua resposta:</span> {mine.body}</p>
                      <p><span className="font-medium">Feedback do professor:</span> {mine.feedback}</p>
                    </>
                  ) : (
                    <form
                      className="space-y-2"
                      onSubmit={(e: FormEvent<HTMLFormElement>) => {
                        e.preventDefault();
                        const body = String(new FormData(e.currentTarget).get("answer"));
                        submit.mutateAsync({ id: a.id, body }).then(() => setMsg("Resposta entregue.")).catch((err: unknown) => setMsg(friendlyError(err)));
                      }}
                    >
                      <label className="block">Sua resposta
                        <textarea name="answer" required maxLength={10000} rows={3} defaultValue={mine?.body ?? ""} disabled={!canAnswer} className={field} />
                      </label>
                      {mine && <p className="text-xs text-muted-foreground">Entregue · aguardando feedback (você pode reenviar até lá).</p>}
                      {!canAnswer && <p className="text-xs text-muted-foreground">Entregas ficam abertas enquanto a aula está aberta ou ao vivo.</p>}
                      <button className={primary} disabled={!canAnswer || submit.isPending}>{mine ? "Reenviar resposta" : "Entregar resposta"}</button>
                    </form>
                  )}
                </div>
              )}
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
            add.mutateAsync(String(new FormData(form).get("prompt"))).then(() => form.reset()).catch((err: unknown) => setMsg(friendlyError(err)));
          }}
        >
          <label className="block">Nova atividade textual (enunciado)<textarea name="prompt" required maxLength={4000} rows={2} className={field} /></label>
          <button className={btn} disabled={add.isPending}>Adicionar atividade (não liberada)</button>
        </form>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}

const attendanceLabel: Record<string, string> = { waiting: "Aguardando", admitted: "Admitido", denied: "Recusado" };

function WaitingRoom({ lesson, classId, nameOf }: { lesson: LessonRow; classId: string; nameOf: (id: string) => string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const att = useQuery({
    queryKey: ["attendance", lesson.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_attendance").select("user_id, status, requested_at, invited_by").eq("lesson_id", lesson.id);
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 5_000,
  });
  const students = useQuery({
    queryKey: ["class-students", classId],
    queryFn: async () => {
      const { data, error } = await supabase.from("class_members").select("user_id").eq("class_id", classId).eq("role", "student");
      if (error) throw error;
      return (data ?? []).map((r) => r.user_id);
    },
  });
  const set = useRpc((a: { user: string; status: "admitted" | "denied" }) => rpc("set_lesson_admission", { _lesson: lesson.id, _user: a.user, _status: a.status }), [["attendance", lesson.id]]);
  const byUser = new Map((att.data ?? []).map((a) => [a.user_id, a]));
  return (
    <div className="space-y-2">
      <h4 className="font-semibold">Sala de espera e convites</h4>
      <p className="text-xs text-muted-foreground">
        {lesson.admission_mode === "direct" ? "Entrada direta para matriculados." : "Alunos aguardam sua admissão."} {lesson.late_join ? "Entrada após o início permitida." : "Entrada após o início fechada (exceto já admitidos, que podem reconectar)."}
      </p>
      <ul className="divide-y divide-border rounded-md border border-border">
        {students.data?.length === 0 && <li className="p-2 text-muted-foreground">Nenhum aluno matriculado.</li>}
        {students.data?.map((u) => {
          const a = byUser.get(u);
          return (
            <li key={u} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2">
              <span className="min-w-0 truncate">{nameOf(u)} · {a ? attendanceLabel[a.status] : "Ainda não pediu entrada"}</span>
              <span className="flex shrink-0 gap-1">
                {a?.status !== "admitted" && (
                  <button type="button" className={btn} onClick={() => set.mutate({ user: u, status: "admitted" }, { onError: (e) => setMsg(friendlyError(e)) })}>
                    {a ? "Admitir" : "Convidar"}
                  </button>
                )}
                {a && a.status !== "denied" && (
                  <button type="button" className={btn} onClick={() => set.mutate({ user: u, status: "denied" }, { onError: (e) => setMsg(friendlyError(e)) })}>Recusar</button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}

function StudentEntry({ lesson, userId, ctx, nameOf, tz, classId }: { lesson: LessonRow; userId: string; ctx: WorkspaceContext; nameOf: (id: string) => string; tz: string; classId: string }) {
  const qc = useQueryClient();
  const open = lesson.status === "open" || lesson.status === "live";
  const attendanceKey = ["my-attendance", lesson.id, userId];
  const mine = useQuery({
    queryKey: attendanceKey,
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("lesson_attendance").select("status").eq("lesson_id", lesson.id).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return (data?.status ?? null) as "waiting" | "admitted" | "denied" | null;
    },
    refetchInterval: 5_000,
  });
  const request = useMutation({
    mutationFn: () => rpc("request_lesson_entry", { _lesson: lesson.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: attendanceKey }),
  });
  // Reconnection: an admitted student re-confirms presence on load (server keeps admission).
  useEffect(() => {
    if (open && mine.data === "admitted") void rpc("request_lesson_entry", { _lesson: lesson.id }).catch(() => undefined);
  }, [open, mine.data, lesson.id]);
  if (!open) {
    return <p className="text-muted-foreground">{lesson.status === "ended" ? "Aula encerrada." : "A entrada abre quando o professor abrir a sala de espera."}</p>;
  }
  const status = mine.data;
  const waitingRoom = lesson.admission_mode === "waiting_room";
  return (
    <section aria-label={waitingRoom ? "Sala de espera" : "Entrada na aula"} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <h4 className="text-base">{waitingRoom ? "Sala de espera" : "Entrada na aula"}</h4>
      {mine.isPending ? (
        <p role="status" className="text-muted-foreground">Verificando sua entrada…</p>
      ) : mine.isError && status === undefined ? (
        <div className="space-y-2">
          <p role="alert">Não foi possível consultar sua entrada.</p>
          <button type="button" className={btn} onClick={() => void mine.refetch()}>Tentar novamente</button>
        </div>
      ) : status === "admitted" ? (
        <>
          <p role="status">Você foi admitido. {lesson.status === "live" ? "A aula está ao vivo." : "Aguarde o professor iniciar ao vivo."}</p>
          {lesson.status === "live" && <LiveLesson lesson={lesson} isTeacher={false} userId={userId} ctx={ctx} nameOf={nameOf} tz={tz} classId={classId} />}
        </>
      ) : status === "waiting" ? (
        <p role="status"><strong>Você está na sala de espera.</strong> Aguarde o professor autorizar sua entrada.</p>
      ) : status === "denied" ? (
        <p role="status">Sua entrada não foi aceita nesta aula.</p>
      ) : lesson.status === "live" && !lesson.late_join ? (
        <p role="status">A aula já começou e a entrada tardia está fechada.</p>
      ) : (
        <button
          type="button"
          className={`${primary} min-h-11`}
          disabled={request.isPending}
          onClick={() => request.mutate()}
        >
          {request.isPending ? "Enviando…" : waitingRoom ? "Pedir entrada" : "Entrar na aula"}
        </button>
      )}
      {request.isError && <p role="alert" className="text-primary">{friendlyError(request.error)}</p>}
    </section>
  );
}
