import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";

import type { OrganizationRole } from "@/domain/types";
import { CALL_TOKEN_TTL_SECONDS, callGrantsForRole, callRoomKeys, lessonGrants, lessonRoomName, liveKitRoomName, type CallGrants, type PublishSource } from "@/modules/media/call-policy";

export interface LiveKitConfig {
  url: string;
  apiKey: string;
  apiSecret: string;
}

export function readLiveKitConfig(): LiveKitConfig | null {
  const url = process.env["LIVEKIT_URL"];
  const apiKey = process.env["LIVEKIT_API_KEY"];
  const apiSecret = process.env["LIVEKIT_API_SECRET"];
  if (!url || !apiKey || !apiSecret) return null;
  return { url, apiKey, apiSecret };
}

async function inBatches<T>(items: readonly T[], action: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += 6) await Promise.all(items.slice(i, i + 6).map(action));
}

const sourceMap: Record<PublishSource, TrackSource> = {
  microphone: TrackSource.MICROPHONE,
  camera: TrackSource.CAMERA,
  screen_share: TrackSource.SCREEN_SHARE,
  screen_share_audio: TrackSource.SCREEN_SHARE_AUDIO,
};

export async function mintCallToken(cfg: LiveKitConfig, p: { workspaceId: string; roomKey: string; userId: string; name: string; role: OrganizationRole }) {
  return mintToken(cfg, { room: liveKitRoomName(p.workspaceId, p.roomKey), grants: callGrantsForRole(p.role), userId: p.userId, name: p.name, metadata: { role: p.role } });
}

export async function mintLessonToken(cfg: LiveKitConfig, p: { room: string; userId: string; name: string; classRole: string; canPublish: boolean; canScreen: boolean }) {
  return mintToken(cfg, { room: p.room, grants: lessonGrants(p), userId: p.userId, name: p.name, metadata: { classRole: p.classRole } });
}

async function mintToken(cfg: LiveKitConfig, p: { room: string; grants: CallGrants; userId: string; name: string; metadata: Record<string, string> }) {
  const room = p.room;
  const g = p.grants;
  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: p.userId,
    name: p.name.slice(0, 60),
    ttl: CALL_TOKEN_TTL_SECONDS,
    metadata: JSON.stringify(p.metadata),
  });
  at.addGrant({
    room,
    roomJoin: true,
    roomCreate: false,
    roomList: false,
    roomAdmin: false,
    canPublish: g.canPublish,
    canSubscribe: g.canSubscribe,
    canPublishData: g.canPublishData,
    canPublishSources: g.canPublishSources.map((s) => sourceMap[s]),
    canUpdateOwnMetadata: false,
  });
  return { token: await at.toJwt(), url: cfg.url, room };
}

/** Every provider room of a workspace (office, lessons, groups) — all start with ws_<uuid>__. */
async function workspaceRooms(cfg: LiveKitConfig, workspaceId: string): Promise<string[]> {
  const prefix = `ws_${workspaceId.toLowerCase()}__`;
  const rooms = await roomService(cfg).listRooms();
  return rooms.map((r) => r.name).filter((n) => n.startsWith(prefix));
}

/** Removes a user from every call room of a workspace, lessons and groups included (forced exit on revocation). */
export async function ejectFromWorkspaceCalls(cfg: LiveKitConfig, workspaceId: string, userId: string) {
  const svc = roomService(cfg);
  const names = new Set([...callRoomKeys.map((k) => liveKitRoomName(workspaceId, k)), ...(await workspaceRooms(cfg, workspaceId).catch(() => []))]);
  let ejected = 0;
  await inBatches([...names], async (room) => {
      try {
        await svc.removeParticipant(room, userId);
        ejected++;
      } catch {
        // not in that room
      }
    });
  return ejected;
}

/** Closes every provider room of a workspace (suspension / offboarding). */
export async function closeWorkspaceRooms(cfg: LiveKitConfig, workspaceId: string) {
  const rooms = await workspaceRooms(cfg, workspaceId);
  await closeRooms(cfg, rooms);
  return rooms.length;
}

function roomService(cfg: LiveKitConfig) {
  const host = cfg.url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  return new RoomServiceClient(host, cfg.apiKey, cfg.apiSecret);
}

/** Deletes provider rooms (lesson ended / groups closed): all participants are disconnected. */
export async function closeRooms(cfg: LiveKitConfig, rooms: string[]) {
  const svc = roomService(cfg);
  await inBatches(rooms, (r) => svc.deleteRoom(r).catch(() => undefined));
}

/** Removes one user from the given rooms (unenrolment, group transfer). */
export async function ejectFromRooms(cfg: LiveKitConfig, rooms: string[], userId: string) {
  const svc = roomService(cfg);
  await inBatches(rooms, (r) => svc.removeParticipant(r, userId).catch(() => undefined));
}

/**
 * Applies new publish permission to a connected participant. Revoking makes the provider
 * unpublish their tracks (suspension); granting only allows — it never enables devices.
 */
export async function updatePublishPermission(cfg: LiveKitConfig, room: string, userId: string, g: { canPublish: boolean; canScreen: boolean }) {
  const grants = lessonGrants(g);
  try {
    await roomService(cfg).updateParticipant(room, userId, {
      permission: {
        canPublish: grants.canPublish,
        canSubscribe: true,
        canPublishData: false,
        canPublishSources: grants.canPublishSources.map((s) => sourceMap[s]),
        hidden: false,
        canUpdateMetadata: false,
      },
    });
  } catch {
    // not connected right now: the next token carries the new permission
  }
}

export async function verifyLiveKitWebhook(cfg: LiveKitConfig, body: string, auth: string | null) {
  const { WebhookReceiver } = await import("livekit-server-sdk");
  return new WebhookReceiver(cfg.apiKey, cfg.apiSecret).receive(body, auth ?? undefined);
}
