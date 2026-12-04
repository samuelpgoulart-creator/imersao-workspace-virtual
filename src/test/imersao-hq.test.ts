import { describe, expect, it } from "vitest";
import { hqDesks, hqMeetingSeats, hqRooms, imersaoHqV1 } from "@/modules/spaces/imersao-hq-v1";
import { hqInteriorKeys, imersaoHqRenovatedScene } from "@/modules/spaces/imersao-hq-renovated";
import { callArrival } from "@/modules/spaces/call-arrival";
import { WORLD_Z_LIMIT } from "@/modules/presence/position";
import { isBlocked, roomAt, step } from "@/modules/spaces/navigation";
import { officeV1 } from "@/modules/spaces/office-v1";
import { isCallRoomKey } from "@/modules/media/call-policy";
import { defaultOfficeLayoutKey, HQ_WORKSPACE_ID } from "@/modules/spaces/office-configuration";
import { arriveAt, officeLayoutFor, selectOfficeLayout } from "@/components/office/layout-state";
import { avatarState } from "@/components/office/avatar-state";
import { getOfficeState, setOfficeState } from "@/components/office/store";

describe("P1 Sede Empresarial", () => {
  it("activates HQ only for the explicitly chosen Imersão Teste ID", () => {
    expect(defaultOfficeLayoutKey("708a4c04-fcf8-445e-946a-3fb9f86e177d")).toBe("imersao-hq-v1");
    expect(defaultOfficeLayoutKey("455ded5b-c4dd-4794-9761-58f4665b596b")).toBe("office-v1");
    expect(defaultOfficeLayoutKey("Imersão Teste")).toBe("office-v1");
  });
  it("uses the renovation only in the configured workspace and preserves room identities", () => {
    const scene = imersaoHqRenovatedScene;
    expect(officeLayoutFor("imersao-hq-v1", HQ_WORKSPACE_ID).scene).toBe(scene);
    expect(officeLayoutFor("imersao-hq-v1", "another-workspace").scene.layout).toBe(imersaoHqV1);
    expect(officeLayoutFor("compact-office-v1", HQ_WORKSPACE_ID).scene.appearance).toBeUndefined();
    expect(scene.layout.rooms.map(({ key, name, kind }) => ({ key, name, kind }))).toEqual(
      imersaoHqV1.rooms.map(({ key, name, kind }) => ({ key, name, kind })),
    );
    expect(scene.layout.rooms.find(({ key }) => key === "auditorium")?.area.max.z).toBe(52);
    expect(WORLD_Z_LIMIT).toBeGreaterThanOrEqual(scene.layout.bounds.max.z);
    expect(new Set(Object.values(hqInteriorKeys)).size).toBe(20);
  });

  it("keeps desks, station anchors and existing call rooms accessible in the renovation", () => {
    const { layout, desks } = imersaoHqRenovatedScene;
    expect(desks?.map(({ key }) => key)).toEqual(hqDesks.map(({ key }) => key));
    expect(layout.workstations.map(({ key }) => key)).toEqual(imersaoHqV1.workstations.map(({ key }) => key));

    selectOfficeLayout("imersao-hq-v1", HQ_WORKSPACE_ID);
    try {
      for (const { key, spawn } of layout.rooms) {
        expect(arriveAt(spawn), key).toBe(true);
        expect(getOfficeState().currentRoom).toBe(key);
      }
      for (const desk of desks ?? []) {
        expect(arriveAt(desk.arrival), desk.key).toBe(true);
        expect(roomAt(layout, desk.arrival)).toBe(desk.sectorKey);
      }
      for (const station of layout.workstations) {
        expect(isBlocked(layout, station.position), station.key).toBe(false);
      }
      for (const key of ["meeting", "samuel", "gabriel", "lounge", "booth-1"]) {
        const point = callArrival(layout, key);
        expect(point, key).not.toBeNull();
        expect(point && arriveAt(point), key).toBe(true);
        expect(getOfficeState().currentRoom).toBe(key === "booth-1" ? "booths" : key);
      }
      expect(callArrival(layout, "booth-2")).toBeNull();
    } finally {
      selectOfficeLayout("office-v1");
    }
  });

  it("has exactly 48 visual desks in seven specified sectors", () => {
    expect(hqDesks).toHaveLength(48);
    const counts = Object.fromEntries(["sales", "administrative", "projects", "finance", "support", "research", "legal"].map((key) => [key, hqDesks.filter((d) => d.sectorKey === key).length]));
    expect(counts).toEqual({ sales: 6, administrative: 4, projects: 16, finance: 4, support: 4, research: 10, legal: 4 });
    expect(new Set(hqDesks.map((d) => d.key)).size).toBe(48);
  });
  it("organizes Projects in four groups of four", () => {
    for (const group of [1, 2, 3, 4]) expect(hqDesks.filter((d) => d.sectorKey === "projects" && d.group === group)).toHaveLength(4);
  });
  it("has Samuel and Gabriel rooms and six meeting seats", () => {
    expect(hqRooms.filter((r) => ["samuel", "gabriel"].includes(r.key)).map((r) => r.key)).toEqual(["samuel", "gabriel"]);
    expect(hqMeetingSeats).toHaveLength(6);
    const meeting = hqRooms.find((r) => r.key === "meeting");
    expect(meeting).toBeDefined();
    for (const p of hqMeetingSeats) {
      expect(p.x).toBeGreaterThan(meeting?.area.min.x ?? Infinity);
      expect(p.x).toBeLessThan(meeting?.area.max.x ?? -Infinity);
    }
  });
  it("keeps a single P&D adjacent to maker", () => {
    expect(hqRooms.filter((r) => r.key === "research")).toHaveLength(1);
    const research = hqRooms.find((r) => r.key === "research");
    const maker = hqRooms.find((r) => r.key === "xr_lab");
    expect((maker?.area.min.z ?? Infinity) - (research?.area.max.z ?? -Infinity)).toBe(4);
  });
  it("keeps expansion outside the explicitly authorized P3 call rooms", () => {
    for (const key of ["meeting-12", "booths", "meditation", "auditorium", "restrooms-a", "restrooms-b", "research"]) expect(isCallRoomKey(key)).toBe(false);
    expect(isCallRoomKey("samuel")).toBe(true);
    expect(isCallRoomKey("gabriel")).toBe(true);
    expect(isCallRoomKey("meeting")).toBe(true);
    expect(officeV1.rooms.find((r) => r.key === "meeting")).toBeDefined();
  });
  it("keeps all arrivals and station positions free and within broadcast bounds", () => {
    const targets = [...hqRooms.map((r) => r.spawn), ...hqDesks.map((d) => d.arrival), ...imersaoHqV1.entryPoints, ...imersaoHqV1.workstations.map((w) => w.position)];
    for (const p of targets) {
      expect(isBlocked(imersaoHqV1, p), JSON.stringify(p)).toBe(false);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(50);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(50);
    }
  });
  it("connects reception to every area, desk and station by free walking paths", () => {
    // 0.5-unit orthogonal grid, each edge checked at walking step size (no tunneling).
    const layout = imersaoHqV1;
    const start = layout.entryPoints[0];
    if (!start) throw new Error("missing reception entry");
    const key = (x: number, z: number) => `${x},${z}`;
    const visited = new Set([key(start.x, start.z)]);
    const queue = [{ ...start }];
    const deltas = [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const;
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      if (!p) continue;
      for (const [dx, dz] of deltas) {
        const x = p.x + dx, z = p.z + dz, k = key(x, z);
        if (visited.has(k)) continue;
        if ([0.2, 0.4, 0.5].some((dist) => isBlocked(layout, { x: p.x + dx * dist / 0.5, z: p.z + dz * dist / 0.5 }))) continue;
        visited.add(k); queue.push({ x, z });
      }
    }
    const targets = [...hqRooms.map((r) => r.spawn), ...hqDesks.map((d) => d.arrival), ...layout.workstations.map((w) => w.position)];
    for (const p of targets) {
      const reachable = queue.some((q) => Math.hypot(q.x - p.x, q.z - p.z) <= 0.4 && [0.25, 0.5, 0.75, 1].every((t) => !isBlocked(layout, { x: q.x + (p.x - q.x) * t, z: q.z + (p.z - q.z) * t })));
      expect(reachable, `No walking path to ${JSON.stringify(p)}`).toBe(true);
    }
  });
  it("blocks crossing the Samuel room wall", () => {
    const from = { x: -18, z: 23.4 };
    const after = step(imersaoHqV1, from, { forward: -1, right: -1 }, 0.05);
    expect(after.z).toBe(from.z);
  });
  it("updates room and station in direct mode without a renderer", () => {
    selectOfficeLayout("imersao-hq-v1");
    avatarState.keys.add("KeyW");
    expect(arriveAt({ x: 16, z: 20 })).toBe(true);
    expect(getOfficeState().currentRoom).toBe("meeting");
    expect(getOfficeState().nearbyStation).toBe("meeting-board");
    expect(avatarState.keys.size).toBe(0);
    const before = { ...avatarState.position };
    expect(arriveAt({ x: 10, z: 16 })).toBe(false);
    expect(avatarState.position).toEqual(before);
    setOfficeState({ layoutKey: "office-v1" });
  });
});