import type { LayoutTemplate, Vec2 } from "@/domain/types";
import { isBlocked, roomAt } from "./navigation";

/** Visual arrival only. CallPanel invokes this after server access AND media connection. */
export function callArrival(layout: LayoutTemplate, key: string): Vec2 | null {
  const roomKey = key === "booth-1" && layout.templateKey === "imersao-hq-v1" ? "booths" : key;
  const room = layout.rooms.find((r) => r.key === roomKey);
  if (!room) return null;
  const position = layout.callArrivals?.[key] ?? (key === "booth-1" ? { x: -14.25, z: 33.1 } : room.spawn);
  return roomAt(layout, position) === roomKey && !isBlocked(layout, position) ? { ...position } : null;
}
