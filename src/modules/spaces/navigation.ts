import type { LayoutTemplate, Rect, Vec2 } from "@/domain/types";

/** Pure navigation rules: no React, no three.js. */
export const AVATAR_RADIUS = 0.35;
export const WALK_SPEED = 4; // world units per second
export const MAX_STEP_DT = 0.05; // clamp frame delta so a hitch never tunnels through walls
export const INTERACT_RADIUS = 1.6;

/** Isometric camera looks from (+x,+y,+z) toward the origin. */
const S = Math.SQRT1_2;
export const CAMERA_FORWARD: Vec2 = { x: -S, z: -S };
export const CAMERA_RIGHT: Vec2 = { x: S, z: -S };

export interface MoveInput {
  forward: number; // -1..1 (W/↑ = 1)
  right: number; // -1..1 (D/→ = 1)
}

/** Converts screen-relative input into a normalized world direction. */
export function cameraRelativeDirection(input: MoveInput): Vec2 {
  const x = CAMERA_FORWARD.x * input.forward + CAMERA_RIGHT.x * input.right;
  const z = CAMERA_FORWARD.z * input.forward + CAMERA_RIGHT.z * input.right;
  const len = Math.hypot(x, z);
  return len === 0 ? { x: 0, z: 0 } : { x: x / len, z: z / len };
}

function circleHitsRect(p: Vec2, radius: number, r: Rect): boolean {
  const cx = Math.max(r.min.x, Math.min(p.x, r.max.x));
  const cz = Math.max(r.min.z, Math.min(p.z, r.max.z));
  return (p.x - cx) ** 2 + (p.z - cz) ** 2 < radius * radius;
}

export function isBlocked(layout: LayoutTemplate, p: Vec2, radius = AVATAR_RADIUS): boolean {
  const b = layout.bounds;
  if (p.x - radius < b.min.x || p.x + radius > b.max.x || p.z - radius < b.min.z || p.z + radius > b.max.z) {
    return true;
  }
  return layout.obstacles.some((o) => circleHitsRect(p, radius, o));
}

/** Moves with per-axis collision resolution so the avatar slides along walls. */
export function step(layout: LayoutTemplate, from: Vec2, input: MoveInput, dt: number): Vec2 {
  const d = cameraRelativeDirection(input);
  const dist = WALK_SPEED * Math.min(Math.max(dt, 0), MAX_STEP_DT);
  let pos = { ...from };
  const tryX = { x: pos.x + d.x * dist, z: pos.z };
  if (!isBlocked(layout, tryX)) pos = tryX;
  const tryZ = { x: pos.x, z: pos.z + d.z * dist };
  if (!isBlocked(layout, tryZ)) pos = tryZ;
  return pos;
}

export function roomAt(layout: LayoutTemplate, p: Vec2): string | null {
  const room = layout.rooms.find((r) => p.x >= r.area.min.x && p.x <= r.area.max.x && p.z >= r.area.min.z && p.z <= r.area.max.z);
  return room?.key ?? null;
}

export function nearestStation(layout: LayoutTemplate, p: Vec2, radius = INTERACT_RADIUS): string | null {
  let best: string | null = null;
  let bestD = radius;
  for (const w of layout.workstations) {
    const d = Math.hypot(w.position.x - p.x, w.position.z - p.z);
    if (d <= bestD) {
      bestD = d;
      best = w.key;
    }
  }
  return best;
}
