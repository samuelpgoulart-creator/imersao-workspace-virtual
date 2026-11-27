/**
 * Remote avatars, keyed by user id. Written by the realtime handler, read by the scene each frame.
 * Values are visual only and come from other members' broadcasts (identity asserted, not proven).
 */
export interface RemoteAvatar {
  x: number;
  z: number;
  h: number;
  tx: number;
  tz: number;
  th: number;
  hasPosition: boolean;
}

export const remotes = new Map<string, RemoteAvatar>();
export const remoteLabelEls = new Map<string, HTMLElement>();

export function upsertRemoteTarget(userId: string, x: number, z: number, h: number) {
  const r = remotes.get(userId);
  if (!r || !r.hasPosition) {
    remotes.set(userId, { x, z, h, tx: x, tz: z, th: h, hasPosition: true });
    return;
  }
  r.tx = x;
  r.tz = z;
  r.th = h;
}
