/** Mirrors set_lesson_status in the database (the backend is the authority). */
export type LessonStatus = "draft" | "scheduled" | "open" | "live" | "ended";

export const lessonTransitions: Record<LessonStatus, readonly LessonStatus[]> = {
  draft: ["scheduled"],
  scheduled: ["draft", "open"],
  open: ["scheduled", "live", "ended"],
  live: ["ended"],
  ended: [],
};

export function canTransition(from: LessonStatus, to: LessonStatus, hasStart: boolean): boolean {
  if (!lessonTransitions[from].includes(to)) return false;
  return to !== "scheduled" || hasStart;
}

export const lessonStatusLabel: Record<LessonStatus, string> = {
  draft: "Rascunho",
  scheduled: "Agendada",
  open: "Aberta (sala de espera)",
  live: "Ao vivo",
  ended: "Encerrada",
};

export const transitionActionLabel: Record<LessonStatus, string> = {
  draft: "Voltar para rascunho",
  scheduled: "Agendar",
  open: "Abrir sala de espera",
  live: "Iniciar ao vivo",
  ended: "Encerrar aula",
};

export type EntryStatus = "waiting" | "admitted" | "denied";

export function selectFeaturedLesson<
  T extends {
    status: LessonStatus;
    starts_at: string | null;
    ends_at: string | null;
    late_join: boolean;
  },
>(lessons: readonly T[], now: number): T | undefined {
  const priority = (lesson: T) => {
    if (lesson.status === "live") return lesson.late_join ? 0 : 2;
    if (lesson.status === "open") return 1;
    if (
      lesson.status === "scheduled" &&
      ((lesson.starts_at && Date.parse(lesson.starts_at) >= now) ||
        (lesson.ends_at && Date.parse(lesson.ends_at) > now))
    )
      return 3;
    return 4;
  };
  const start = (lesson: T) => (lesson.starts_at ? Date.parse(lesson.starts_at) : Infinity);

  return lessons
    .filter((lesson) => priority(lesson) < 4)
    .sort((a, b) => priority(a) - priority(b) || start(a) - start(b))[0];
}

/** Mirrors request_lesson_entry: what a student gets when asking to enter. */
export function entryOutcome(
  lesson: { status: LessonStatus; admissionMode: "waiting_room" | "direct"; lateJoin: boolean },
  current: EntryStatus | null,
): EntryStatus | "not_open" | "late_entry_closed" {
  if (lesson.status !== "open" && lesson.status !== "live") return "not_open";
  if (current === "admitted" || current === "denied") return current;
  if (lesson.status === "live" && !lesson.lateJoin) return "late_entry_closed";
  return lesson.admissionMode === "direct" ? "admitted" : "waiting";
}
