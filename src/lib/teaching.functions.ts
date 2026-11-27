import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { OrganizationRole } from "@/domain/types";
import { lessonRoomName } from "@/modules/media/call-policy";
import { closeRooms, ejectFromRooms, mintLessonToken, readLiveKitConfig, updatePublishPermission } from "./calls.server";

type Reason = "not_configured" | "no_access" | "session" | "lesson_not_open" | "lesson_not_live" | "not_admitted" | "wrong_room" | "no_group";
type LessonTokenResult = { ok: true; token: string; url: string; room: string; role: OrganizationRole } | { ok: false; reason: Reason };
const known: Reason[] = ["lesson_not_open", "lesson_not_live", "not_admitted", "wrong_room", "no_group"];

/**
 * Lesson call token for the plenary (groupId null) or a group room. lesson_room_access runs with the
 * caller's identity and decides room access and publish rights; the room name is derived here.
 */
export const requestLessonCallToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lessonId: z.string().uuid(), groupId: z.string().uuid().nullable().optional() }).parse(d))
  .handler(async ({ data, context }): Promise<LessonTokenResult> => {
    const cfg = readLiveKitConfig();
    if (!cfg) return { ok: false, reason: "not_configured" };
    const { data: u, error: ue } = await context.supabase.auth.getUser();
    if (ue || !u.user || u.user.id !== context.userId) return { ok: false, reason: "session" };
    const groupId = data.groupId ?? null;
    const { data: rows, error } = await context.supabase.rpc("lesson_room_access", { _lesson: data.lessonId, _group: groupId as string });
    const row = rows?.[0];
    if (error || !row || !row.workspace_id || !row.class_role) return { ok: false, reason: "no_access" };
    if (!row.allowed) return { ok: false, reason: known.includes(row.reason as Reason) ? (row.reason as Reason) : "no_access" };
    const { data: prof } = await context.supabase.from("profiles").select("display_name").eq("id", context.userId).maybeSingle();
    const t = await mintLessonToken(cfg, {
      room: lessonRoomName(row.workspace_id, data.lessonId, groupId),
      userId: context.userId,
      name: prof?.display_name ?? "Pessoa",
      classRole: row.class_role,
      canPublish: row.can_publish,
      canScreen: row.can_screen,
    });
    return { ok: true, ...t, role: row.can_screen ? "member" : "guest" };
  });

async function lessonWorkspace(sb: { from: (t: "lessons") => any }, lessonId: string): Promise<string | null> {
  const { data } = await sb.from("lessons").select("workspace_id").eq("id", lessonId).maybeSingle();
  return (data?.workspace_id as string | undefined) ?? null;
}

/** Status change (authorized in set_lesson_status); ending closes the plenary and any group rooms. */
export const changeLessonStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lessonId: z.string().uuid(), to: z.enum(["draft", "scheduled", "open", "live", "ended"]) }).parse(d))
  .handler(async ({ data, context }) => {
    let groups: string[] = [];
    if (data.to === "ended") {
      const { data: g } = await context.supabase.rpc("end_lesson_groups", { _lesson: data.lessonId });
      groups = g ?? [];
    }
    const { error } = await context.supabase.rpc("set_lesson_status", { _lesson: data.lessonId, _to: data.to });
    if (error) throw new Error(error.message);
    if (data.to === "ended") {
      const cfg = readLiveKitConfig();
      const ws = await lessonWorkspace(context.supabase, data.lessonId);
      if (cfg && ws) await closeRooms(cfg, [lessonRoomName(ws, data.lessonId), ...groups.map((g) => lessonRoomName(ws, data.lessonId, g))]);
    }
    return { status: data.to };
  });

/** Unenrolment plus forced exit from open/live lesson rooms (plenary and groups). */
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
    if (cfg && lessons?.length) {
      const ids = lessons.map((l) => l.id);
      const { data: gs } = await context.supabase.from("lesson_groups").select("id, lesson_id").in("lesson_id", ids).is("closed_at", null);
      const rooms = [...ids.map((id) => lessonRoomName(cls.workspace_id, id)), ...(gs ?? []).map((g) => lessonRoomName(cls.workspace_id, g.lesson_id, g.id))];
      await ejectFromRooms(cfg, rooms, data.userId);
    }
    return { removed: true };
  });

/** Grant (presenter/speaker) or suspend (null) stage rights, then sync the live plenary permission. */
export const setStage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lessonId: z.string().uuid(), userId: z.string().uuid(), kind: z.enum(["presenter", "speaker"]).nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_stage", { _lesson: data.lessonId, _user: data.userId, _kind: data.kind as string });
    if (error) throw new Error(error.message);
    const cfg = readLiveKitConfig();
    const ws = await lessonWorkspace(context.supabase, data.lessonId);
    if (cfg && ws) {
      await updatePublishPermission(cfg, lessonRoomName(ws, data.lessonId), data.userId, {
        canPublish: data.kind !== null,
        canScreen: data.kind === "presenter",
      });
    }
    return { ok: true };
  });

/** Moves a student (null = plenary) and removes them from the previous room so no tracks leak. */
export const assignGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lessonId: z.string().uuid(), userId: z.string().uuid(), groupId: z.string().uuid().nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: prev, error } = await context.supabase.rpc("assign_lesson_group", { _lesson: data.lessonId, _user: data.userId, _group: data.groupId as string });
    if (error) throw new Error(error.message);
    const cfg = readLiveKitConfig();
    const ws = await lessonWorkspace(context.supabase, data.lessonId);
    if (cfg && ws && (prev ?? null) !== data.groupId) await ejectFromRooms(cfg, [lessonRoomName(ws, data.lessonId, prev ?? null)], data.userId);
    return { ok: true };
  });

export const startGroups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lessonId: z.string().uuid(), names: z.array(z.string().min(1).max(60)).min(1).max(12) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("start_lesson_groups", { _lesson: data.lessonId, _names: data.names });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Ends the group activity: closes every group room; students return to the plenary. */
export const endGroups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ lessonId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: ids, error } = await context.supabase.rpc("end_lesson_groups", { _lesson: data.lessonId });
    if (error) throw new Error(error.message);
    const cfg = readLiveKitConfig();
    const ws = await lessonWorkspace(context.supabase, data.lessonId);
    if (cfg && ws && ids?.length) await closeRooms(cfg, ids.map((g) => lessonRoomName(ws, data.lessonId, g)));
    return { ok: true };
  });
