import type { Vec2 } from "@/domain/types";

/**
 * Per-frame avatar state lives outside React: the scene stepper writes it every frame,
 * React only hears about derived changes (current room, nearby station).
 */
export const avatarState: { position: Vec2; heading: number; keys: Set<string>; labelEl: HTMLElement | null } = {
  position: { x: -10, z: 4 },
  heading: 0,
  keys: new Set(),
  labelEl: null,
};

export const MOVE_KEYS: Record<string, { forward: number; right: number }> = {
  KeyW: { forward: 1, right: 0 },
  ArrowUp: { forward: 1, right: 0 },
  KeyS: { forward: -1, right: 0 },
  ArrowDown: { forward: -1, right: 0 },
  KeyA: { forward: 0, right: -1 },
  ArrowLeft: { forward: 0, right: -1 },
  KeyD: { forward: 0, right: 1 },
  ArrowRight: { forward: 0, right: 1 },
};

export function readMoveInput(): { forward: number; right: number } {
  let forward = 0;
  let right = 0;
  for (const k of avatarState.keys) {
    const m = MOVE_KEYS[k];
    if (m) {
      forward += m.forward;
      right += m.right;
    }
  }
  return { forward: Math.max(-1, Math.min(1, forward)), right: Math.max(-1, Math.min(1, right)) };
}
