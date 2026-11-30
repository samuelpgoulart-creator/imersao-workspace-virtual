import { describe, expect, it } from "vitest";
import { officeScene, officeV1 } from "@/modules/spaces/office-v1";
import { imersaoHqScene, imersaoHqV1 } from "@/modules/spaces/imersao-hq-v1";
import { sceneSeats } from "@/modules/spaces/scene-layout";
import { callArrival } from "@/modules/spaces/call-arrival";
import { isBlocked, roomAt } from "@/modules/spaces/navigation";
import { pilotCallRooms } from "@/modules/media/pilot";
import { arriveAt, selectOfficeLayout } from "@/components/office/layout-state";
import { avatarState } from "@/components/office/avatar-state";
import { getOfficeState } from "@/components/office/store";

describe("office call arrival and furniture clearance", () => {
  it("maps each pilot call to unblocked ground in the right HQ room", () => {
    for (const {key} of pilotCallRooms) {
      const p = callArrival(imersaoHqV1, key); expect(p, key).not.toBeNull();
      expect(isBlocked(imersaoHqV1, p!)).toBe(false); expect(roomAt(imersaoHqV1, p!)).toBe(key === "booth-1" ? "booths" : key);
    }
    expect(callArrival(officeV1, "samuel")).toBeNull(); expect(callArrival(officeV1, "booth-1")).toBeNull(); expect(callArrival(imersaoHqV1, "missing")).toBeNull();
  });
  it("successful arrival updates the direct-mode area and camera without a renderer", () => {
    selectOfficeLayout("imersao-hq-v1"); const before = getOfficeState().recenterTick;
    const p = callArrival(imersaoHqV1, "samuel")!; expect(arriveAt(p)).toBe(true);
    expect(avatarState.position).toEqual(p); expect(getOfficeState().currentRoom).toBe("samuel"); expect(getOfficeState().recenterTick).toBeGreaterThan(before);
    selectOfficeLayout("office-v1");
  });
  for (const scene of [officeScene, imersaoHqScene]) {
    it(`${scene.layout.templateKey}: each desk/dining/meeting table has facing seats; no duplicated work chairs`, () => {
      const seats = sceneSeats(scene);
      expect(new Set(seats.map((p) => `${p.x},${p.z}`)).size).toBe(seats.length);
      for (const furniture of scene.furniture.filter((f) => f.kind === "desk" || (f.kind === "table" && f.height > 0.5))) {
        const associated = seats.filter((p) => p.furnitureKey === furniture.key); expect(associated.length, furniture.key).toBeGreaterThan(0);
        const centerZ = (furniture.rect.min.z + furniture.rect.max.z) / 2;
        for (const seat of associated) expect(seat.facing === "south" ? centerZ > seat.z : centerZ < seat.z).toBe(true);
      }
      for (const seat of seats) expect(isBlocked(scene.layout, seat)).toBe(true);
      for (const p of [...scene.layout.rooms.map((r) => r.spawn), ...scene.layout.workstations.map((w) => w.position), ...scene.layout.entryPoints]) expect(isBlocked(scene.layout, p)).toBe(false);
    });
  }
  it("Essential chairs preserve walking paths to all rooms and stations", () => {
    const layout = officeV1, start = layout.entryPoints[0]!;
    const queue = [start], seen = new Set([`${start.x},${start.z}`]);
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i]!;
      for (const [dx, dz] of [[0.5,0],[-0.5,0],[0,0.5],[0,-0.5]]) {
        const next = {x: p.x + dx!, z: p.z + dz!}, key = `${next.x},${next.z}`;
        if (seen.has(key) || [0.25,0.5,0.75,1].some((t) => isBlocked(layout, {x: p.x + dx! * t, z: p.z + dz! * t}))) continue;
        seen.add(key); queue.push(next);
      }
    }
    for (const p of [...layout.rooms.map((r) => r.spawn), ...layout.workstations.map((w) => w.position)]) {
      expect(queue.some((q) => Math.hypot(q.x-p.x,q.z-p.z) <= 0.4 && [0.25,0.5,0.75,1].every((t) => !isBlocked(layout,{x:q.x+(p.x-q.x)*t,z:q.z+(p.z-q.z)*t}))),JSON.stringify(p)).toBe(true);
    }
  });
});
