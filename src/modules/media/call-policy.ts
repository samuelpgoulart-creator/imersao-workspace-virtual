import type { OrganizationRole } from "@/domain/types";
import { officeV1 } from "@/modules/spaces/office-v1";
import { pilotCallRooms } from "./pilot";

/** Call rooms are exactly the rooms of the versioned office layout; no arbitrary names. */
export const callRoomKeys = [...new Set([...officeV1.rooms.map((r) => r.key), ...pilotCallRooms.map((r) => r.key)])];

export function isCallRoomKey(key: string): boolean {
  return callRoomKeys.includes(key);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Server-derived LiveKit room name: one provider room per workspace + office room (media isolation). */
export function liveKitRoomName(workspaceId: string, roomKey: string): string {
  if (!UUID.test(workspaceId)) throw new Error("invalid_workspace");
  if (!isCallRoomKey(roomKey)) throw new Error("invalid_room");
  return `ws_${workspaceId.toLowerCase()}__${roomKey}`;
}

export type PublishSource = "microphone" | "camera" | "screen_share" | "screen_share_audio";

export interface CallGrants {
  canPublish: boolean;
  canSubscribe: boolean;
  canPublishData: boolean;
  canPublishSources: PublishSource[];
}

/** Provider-enforced publish rules. Guests may talk and show camera but not share screen. */
export function callGrantsForRole(role: OrganizationRole): CallGrants {
  const base: PublishSource[] = ["microphone", "camera"];
  return {
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
    canPublishSources: role === "guest" ? base : [...base, "screen_share", "screen_share_audio"],
  };
}

export const canShareScreen = (role: OrganizationRole) => role !== "guest";

/** Short-lived tokens; revocation also ejects actively (see calls.functions.ts). */
export const CALL_TOKEN_TTL_SECONDS = 10 * 60;

export type ClassRole = "teacher" | "student";

/** One provider room per lesson plenary, and one per lesson group; derived server-side from validated ids. */
export function lessonRoomName(workspaceId: string, lessonId: string, groupId?: string | null): string {
  if (!UUID.test(workspaceId)) throw new Error("invalid_workspace");
  if (!UUID.test(lessonId)) throw new Error("invalid_lesson");
  if (groupId != null && !UUID.test(groupId)) throw new Error("invalid_group");
  const base = `ws_${workspaceId.toLowerCase()}__lesson_${lessonId.toLowerCase()}`;
  return groupId ? `${base}__g_${groupId.toLowerCase()}` : base;
}

const LESSON_ROOM = /^ws_([0-9a-f-]{36})__lesson_([0-9a-f-]{36})(?:__g_([0-9a-f-]{36}))?$/;

/** Inverse of lessonRoomName (used by the provider webhook); null for any other room. */
export function parseLessonRoom(name: string): { workspaceId: string; lessonId: string; groupId: string | null } | null {
  const m = LESSON_ROOM.exec(name);
  if (!m || !UUID.test(m[1]!) || !UUID.test(m[2]!) || (m[3] && !UUID.test(m[3]))) return null;
  return { workspaceId: m[1]!, lessonId: m[2]!, groupId: m[3] ?? null };
}

/**
 * Lesson grants come from lesson_room_access (server). Students publish only when on stage
 * (plenary) or inside their group; screen only for teachers and presenters.
 * Granting never turns a device on; it only allows the person to do it.
 */
export function lessonGrants(access: { canPublish: boolean; canScreen: boolean }): CallGrants {
  const base: PublishSource[] = ["microphone", "camera"];
  const sources = access.canPublish ? (access.canScreen ? [...base, "screen_share", "screen_share_audio"] as PublishSource[] : base) : [];
  return { canPublish: access.canPublish, canSubscribe: true, canPublishData: false, canPublishSources: sources };
}
