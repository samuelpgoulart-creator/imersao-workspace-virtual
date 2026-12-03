import { describe, expect, it } from "vitest";

import { compactOfficeScene } from "@/modules/spaces/compact-office-v1";
import { imersaoHqV1 } from "@/modules/spaces/imersao-hq-v1";
import { publicHq, publicVisitHighlights, publicVisitLayout, publicVisitRooms, visitReception } from "@/modules/spaces/imersao-public-visit";
import { isBlocked, roomAt, step } from "@/modules/spaces/navigation";
import { HQ_WORKSPACE_ID, resolveOfficeLayoutKey } from "@/modules/spaces/office-configuration";

describe("public tour and workspace layout", () => {
  it("reuses the HQ geometry with public labels for every room", () => {
    expect(publicHq.areas.map(({ area }) => area)).toEqual(imersaoHqV1.rooms.map(({ area }) => area));
    expect(publicHq.areas.filter(({ key }) => key).map(({ key }) => key)).toEqual(["reception", "meeting", "lounge"]);
    expect(publicVisitHighlights.map(({ name }) => name)).toEqual(["Recepção", "Sala de reunião", "Lounge"]);
    expect(publicVisitRooms).toHaveLength(imersaoHqV1.rooms.length);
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
