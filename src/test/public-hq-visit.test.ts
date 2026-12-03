import { describe, expect, it } from "vitest";

import { compactOfficeScene } from "@/modules/spaces/compact-office-v1";
import { imersaoHqV1 } from "@/modules/spaces/imersao-hq-v1";
import { publicHq, publicVisitRooms } from "@/modules/spaces/imersao-public-visit";
import { isBlocked, roomAt } from "@/modules/spaces/navigation";
import { HQ_WORKSPACE_ID, resolveOfficeLayoutKey } from "@/modules/spaces/office-configuration";

describe("public tour and workspace layout", () => {
  it("copies the HQ plan with labels and arrival points only for the three public rooms", () => {
    expect(publicHq.areas.map(({ area }) => area)).toEqual(imersaoHqV1.rooms.map(({ area }) => area));
    expect(publicHq.areas.filter(({ key }) => key).map(({ key }) => key)).toEqual(["reception", "meeting", "lounge"]);
    expect(publicVisitRooms.map(({ name }) => name)).toEqual(["Recepção", "Sala de reunião", "Lounge"]);
    expect(JSON.stringify(publicHq)).not.toMatch(/samuel|gabriel|workstations|workspace|furnitureKey/i);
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
