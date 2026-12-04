import { describe, expect, it } from "vitest";

import { compactOfficeScene } from "@/modules/spaces/compact-office-v1";
import { imersaoHqV1 } from "@/modules/spaces/imersao-hq-v1";
import { publicHq, publicVisitHighlights, publicVisitLayout, publicVisitRooms, visitReception } from "@/modules/spaces/imersao-public-visit";
import { visitAuditoriumArea, visitAuditoriumKey, visitRoomPolygon } from "@/modules/spaces/imersao-visit-footprint";
import { isBlocked, roomAt, step } from "@/modules/spaces/navigation";
import { HQ_WORKSPACE_ID, resolveOfficeLayoutKey } from "@/modules/spaces/office-configuration";

describe("public tour and workspace layout", () => {
  it("keeps every HQ room and expands only the public auditorium", () => {
    expect(publicHq.areas.map(({ area }) => area)).toEqual(imersaoHqV1.rooms.map(({ area }) => area));
    expect(publicHq.areas.filter(({ key }) => key).map(({ key }) => key)).toEqual(["reception", "meeting", "lounge"]);
    expect(publicVisitHighlights.map(({ name }) => name)).toEqual(["Recepção", "Sala de reunião", "Lounge"]);
    expect(publicVisitRooms).toHaveLength(imersaoHqV1.rooms.length);
    expect(publicVisitRooms.map(({ key, area }) => key === visitAuditoriumKey ? visitAuditoriumArea : area)).toEqual(
      imersaoHqV1.rooms.map(({ area }, index) => index === 17 ? visitAuditoriumArea : area),
    );
    expect(publicVisitRooms.find(({ key }) => key === visitAuditoriumKey)?.area).toEqual(visitAuditoriumArea);
    expect(visitRoomPolygon(visitAuditoriumArea, true)).toHaveLength(6);
    expect(JSON.stringify({ publicHq, publicVisitRooms })).not.toMatch(/samuel|gabriel|workstations|workspace|furnitureKey/i);
  });

  it("lets the public avatar move from a safe spawn in every room", () => {
    for (const { key, spawn } of publicVisitRooms) {
      expect(roomAt(publicVisitLayout, spawn)).toBe(key);
      expect(isBlocked(publicVisitLayout, spawn), key).toBe(false);
    }
    const start = visitReception.spawn;
    const moved = step(publicVisitLayout, start, { forward: 1, right: 1 }, 0.05);
    expect(moved.z).toBeLessThan(start.z);
    expect(isBlocked(publicVisitLayout, moved)).toBe(false);
  });

  it("has a walkable path from Reception to all twenty renovated rooms", () => {
    const start = visitReception.spawn;
    const queue = [[start.x, start.z]];
    const visited = new Set<string>();
    const reached = new Set<string>();
    const directions = [[0.4, 0], [0, 0.4], [-0.4, 0], [0, -0.4]] as const;

    for (let index = 0; index < queue.length; index += 1) {
      const [x, z] = queue[index] as [number, number];
      const key = x.toFixed(1) + ":" + z.toFixed(1);
      if (visited.has(key)) continue;
      visited.add(key);
      if (isBlocked(publicVisitLayout, { x, z })) continue;
      const room = roomAt(publicVisitLayout, { x, z });
      if (room) reached.add(room);
      directions.forEach(([dx, dz]) => queue.push([x + dx, z + dz]));
    }

    expect(publicVisitRooms.filter(({ key }) => !reached.has(key)).map(({ name }) => name)).toEqual([]);
    expect(isBlocked(publicVisitLayout, { x: 0, z: 40 })).toBe(false);
    expect(isBlocked(publicVisitLayout, { x: 9.9, z: 51.9 })).toBe(true);
    expect(isBlocked(publicVisitLayout, { x: 14, z: 49 })).toBe(true);
  });

  it("preserves existing defaults, the explicit HQ configuration and stored choices", () => {
    expect(resolveOfficeLayoutKey("existing-office", null, null)).toBe("office-v1");
    expect(resolveOfficeLayoutKey(HQ_WORKSPACE_ID, null, null)).toBe("imersao-hq-v1");
    expect(resolveOfficeLayoutKey("new-office", "compact-office-v1", null)).toBe("compact-office-v1");
    expect(resolveOfficeLayoutKey("new-office", "compact-office-v1", "office-v1")).toBe("office-v1");
    expect(resolveOfficeLayoutKey("existing-office", null, "imersao-hq-v1")).toBe("imersao-hq-v1");
    expect(resolveOfficeLayoutKey("existing-office", null, "unknown")).toBe("office-v1");
  });

  it("provides a safe arrival in each compact room and blocks furniture and walls", () => {
    const { layout, furniture } = compactOfficeScene;
    expect(layout.rooms.map(({ key }) => key)).toEqual(["reception", "meeting", "lounge"]);
    expect(roomAt(layout, layout.entryPoints[0]!)).toBe("reception");
    for (const room of layout.rooms) {
      expect(isBlocked(layout, room.spawn)).toBe(false);
      expect(roomAt(layout, room.spawn)).toBe(room.key);
    }
    expect(isBlocked(layout, furniture[0]!.rect.min)).toBe(true);
    expect(isBlocked(layout, { x: -10.6, z: 0 })).toBe(true);
  });
});
