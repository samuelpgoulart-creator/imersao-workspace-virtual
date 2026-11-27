import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";

import type { OrganizationRole } from "@/domain/types";
import { CALL_TOKEN_TTL_SECONDS, callGrantsForRole, callRoomKeys, lessonGrantsForClassRole, lessonRoomName, liveKitRoomName, type CallGrants, type ClassRole, type PublishSource } from "@/modules/media/call-policy";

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

const sourceMap: Record<PublishSource, TrackSource> = {
  microphone: TrackSource.MICROPHONE,
  camera: TrackSource.CAMERA,
  screen_share: TrackSource.SCREEN_SHARE,
  screen_share_audio: TrackSource.SCREEN_SHARE_AUDIO,
};

export async function mintCallToken(cfg: LiveKitConfig, p: { workspaceId: string; roomKey: string; userId: string; name: string; role: OrganizationRole }) {
  return mintToken(cfg, { room: liveKitRoomName(p.workspaceId, p.roomKey), grants: callGrantsForRole(p.role), userId: p.userId, name: p.name, metadata: { role: p.role } });
}

export async function mintLessonToken(cfg: LiveKitConfig, p: { workspaceId: string; lessonId: string; userId: string; name: string; classRole: ClassRole }) {
  return mintToken(cfg, {
    room: lessonRoomName(p.workspaceId, p.lessonId),
    grants: lessonGrantsForClassRole(p.classRole),
    userId: p.userId,
    name: p.name,
    metadata: { classRole: p.classRole },
  });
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

/** Removes a user from every call room of a workspace (forced exit on revocation). */
export async function ejectFromWorkspaceCalls(cfg: LiveKitConfig, workspaceId: string, userId: string) {
  const host = cfg.url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  const svc = new RoomServiceClient(host, cfg.apiKey, cfg.apiSecret);
  let ejected = 0;
  await Promise.all(
    callRoomKeys.map(async (key) => {
      try {
        await svc.removeParticipant(liveKitRoomName(workspaceId, key), userId);
        ejected++;
      } catch {
        // not in that room (or room does not exist): nothing to eject
      }
    }),
  );
  return ejected;
}

function roomService(cfg: LiveKitConfig) {
  const host = cfg.url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  return new RoomServiceClient(host, cfg.apiKey, cfg.apiSecret);
}

/** Ends a lesson's media room: every participant is disconnected (lesson ended). */
export async function closeLessonRoom(cfg: LiveKitConfig, workspaceId: string, lessonId: string) {
  try {
    await roomService(cfg).deleteRoom(lessonRoomName(workspaceId, lessonId));
  } catch {
    // room never created: nothing to close
  }
}

/** Removes one user from the given lesson rooms (unenrolment). */
export async function ejectFromLessons(cfg: LiveKitConfig, workspaceId: string, lessonIds: string[], userId: string) {
  const svc = roomService(cfg);
  await Promise.all(lessonIds.map((id) => svc.removeParticipant(lessonRoomName(workspaceId, id), userId).catch(() => undefined)));
}
