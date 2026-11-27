import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OrganizationRole } from "@/domain/types";
import { closeLessonRoom, ejectFromLessons, mintLessonToken, readLiveKitConfig } from "./calls.server";

type LessonTokenResult =
  | { ok: true; token: string; url: string; room: string; role: OrganizationRole }
  | { ok: false; reason: "not_configured" | "no_access" | "session" | "lesson_not_open" | "lesson_not_live" | "not_admitted" };

/**
 * Lesson call token. lesson_call_access runs with the caller's identity and checks
 * class role (teacher/student), lesson state and waiting-room admission on the server.
 */
export const requestLessonCallToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lessonId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<LessonTokenResult> => {
    const cfg = readLiveKitConfig();
    if (!cfg) return { ok: false, reason: "not_configured" };
    const { data: u, error: ue } = await context.supabase.auth.getUser();
    if (ue || !u.user || u.user.id !== context.userId) return { ok: false, reason: "session" };
    const { data: rows, error } = await context.supabase.rpc("lesson_call_access", { _lesson: data.lessonId });
    const row = rows?.[0];
    if (error || !row || !row.workspace_id || !row.class_role) return { ok: false, reason: "no_access" };
    if (!row.allowed) {
      const r = row.reason;
      return { ok: false, reason: r === "lesson_not_open" || r === "lesson_not_live" || r === "not_admitted" ? r : "no_access" };
    }
    const { data: prof } = await context.supabase.from("profiles").select("display_name").eq("id", context.userId).maybeSingle();
    const classRole = row.class_role === "teacher" ? "teacher" : "student";
    const t = await mintLessonToken(cfg, {
      workspaceId: row.workspace_id,
      lessonId: data.lessonId,
      userId: context.userId,
      name: prof?.display_name ?? "Pessoa",
      classRole,
    });
    return { ok: true, ...t, role: classRole === "teacher" ? "member" : "guest" };
  });

/** Status change (authorized in set_lesson_status as the caller); ending also closes the media room. */
export const changeLessonStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ lessonId: z.string().uuid(), to: z.enum(["draft", "scheduled", "open", "live", "ended"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_lesson_status", { _lesson: data.lessonId, _to: data.to });
    if (error) throw new Error(error.message);
    if (data.to === "ended") {
      const cfg = readLiveKitConfig();
      const { data: l } = await context.supabase.from("lessons").select("workspace_id").eq("id", data.lessonId).maybeSingle();
      if (cfg && l) await closeLessonRoom(cfg, l.workspace_id, data.lessonId);
    }
    return { status: data.to };
  });

/** Unenrolment (authorized in remove_class_member as the caller) plus forced exit from open/live lesson rooms. */
export const removeClassMemberAndEject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ classId: z.string().uuid(), userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: cls } = await context.supabase.from("classes").select("workspace_id").eq("id", data.classId).maybeSingle();
    if (!cls) throw new Error("forbidden");
    const { data: lessons } = await context.supabase.from("lessons").select("id").eq("class_id", data.classId).in("status", ["open", "live"]);
    const { error } = await context.supabase.rpc("remove_class_member", { _class: data.classId, _user: data.userId });
    if (error) throw new Error(error.message);
    const cfg = readLiveKitConfig();
    if (cfg && lessons?.length) await ejectFromLessons(cfg, cls.workspace_id, lessons.map((l) => l.id), data.userId);
    return { removed: true };
  });
