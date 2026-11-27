import type { OrganizationRole } from "@/domain/types";
import { officeV1 } from "@/modules/spaces/office-v1";

/** Call rooms are exactly the rooms of the versioned office layout; no arbitrary names. */
export const callRoomKeys = officeV1.rooms.map((r) => r.key);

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

/** One provider room per lesson, derived server-side from validated ids (never client-chosen). */
export function lessonRoomName(workspaceId: string, lessonId: string): string {
  if (!UUID.test(workspaceId)) throw new Error("invalid_workspace");
  if (!UUID.test(lessonId)) throw new Error("invalid_lesson");
  return `ws_${workspaceId.toLowerCase()}__lesson_${lessonId.toLowerCase()}`;
}

/** Etapa 5A: teachers may share screen; students talk/camera only. Stage control arrives in 5B. */
export function lessonGrantsForClassRole(role: ClassRole): CallGrants {
  const base: PublishSource[] = ["microphone", "camera"];
  return {
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
    canPublishSources: role === "teacher" ? [...base, "screen_share", "screen_share_audio"] : base,
  };
}
