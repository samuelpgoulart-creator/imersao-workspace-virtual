import { z } from "zod";

/**
 * Ephemeral position events (Realtime Broadcast). Visual data only: a position never
 * grants access to a room, class or call. Pure module: no React, no Supabase.
 */
export const POSITION_EVENT = "pos";
export const MAX_POSITION_HZ = 8;
export const MIN_SEND_INTERVAL_MS = 1000 / MAX_POSITION_HZ;
export const WORLD_LIMIT = 50;
export const WORLD_Z_LIMIT = 53; // Includes the renovated HQ auditorium and its platform.

export const positionEventSchema = z
  .object({
    s: z.string().regex(/^[a-z0-9]{8,32}$/), // tab session id
    u: z.string().uuid(), // claimed user id (unverified; checked against membership + presence)
    q: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), // sequence
    x: z.number().finite().min(-WORLD_LIMIT).max(WORLD_LIMIT),
    z: z.number().finite().min(-WORLD_LIMIT).max(WORLD_Z_LIMIT),
    h: z.number().finite().min(-10).max(10), // heading (radians)
  })
  .strict();

export type PositionEvent = z.infer<typeof positionEventSchema>;

export const presenceStatusSchema = z.enum(["available", "focused", "away"]);
export const PRESENCE_TTL_MS = 45_000;
/** Visual liveness only. Client timestamps never authorize access. */
export function presenceIsFresh(seenAt: number, now: number): boolean {
  return seenAt <= now + 5_000 && now - seenAt < PRESENCE_TTL_MS;
}
export const presenceMetaSchema = z.object({
  user_id: z.string().uuid(),
  session_id: z.string().regex(/^[a-z0-9]{8,32}$/),
  status: presenceStatusSchema,
  profile_revision: z.string().max(40).optional(),
  seen_at: z.number().int().nonnegative().optional(),
});
export type PresenceMeta = z.infer<typeof presenceMetaSchema>;

/** Rejects payloads above this size before parsing. */
export const MAX_PAYLOAD_CHARS = 512;

/** Returns the parsed event, or null when invalid, oversized or out of order. */
export function acceptPositionEvent(raw: unknown, lastSeqBySession: Map<string, number>): PositionEvent | null {
  try {
    if (JSON.stringify(raw).length > MAX_PAYLOAD_CHARS) return null;
  } catch {
    return null;
  }
  const parsed = positionEventSchema.safeParse(raw);
  if (!parsed.success) return null;
  const last = lastSeqBySession.get(parsed.data.s);
  if (last !== undefined && parsed.data.q <= last) return null;
  lastSeqBySession.set(parsed.data.s, parsed.data.q);
  return parsed.data;
}

/** Decides whether a new local position should be broadcast now. */
export function shouldSend(
  last: { x: number; z: number; h: number; at: number } | null,
  next: { x: number; z: number; h: number },
  now: number,
): boolean {
  if (last && now - last.at < MIN_SEND_INTERVAL_MS) return false;
  if (!last) return true;
  return Math.abs(last.x - next.x) > 0.01 || Math.abs(last.z - next.z) > 0.01 || Math.abs(last.h - next.h) > 0.05;
}

/** Linear interpolation toward the latest remote target, frame-rate independent. */
export function interpolate(current: number, target: number, dt: number, rate = 12): number {
  return target + (current - target) * Math.exp(-rate * Math.min(dt, 0.1));
}
