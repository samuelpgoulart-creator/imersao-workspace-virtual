import { AccessToken, RoomServiceClient, TrackSource } from "livekit-server-sdk";

import type { OrganizationRole } from "@/domain/types";
import { CALL_TOKEN_TTL_SECONDS, callGrantsForRole, callRoomKeys, liveKitRoomName, type PublishSource } from "@/modules/media/call-policy";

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
  const room = liveKitRoomName(p.workspaceId, p.roomKey);
  const g = callGrantsForRole(p.role);
  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: p.userId,
    name: p.name.slice(0, 60),
    ttl: CALL_TOKEN_TTL_SECONDS,
    metadata: JSON.stringify({ role: p.role }),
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
