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
