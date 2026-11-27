import { describe, expect, it } from "vitest";
import { officeV1 } from "@/modules/spaces/office-v1";
import { cameraRelativeDirection, isBlocked, nearestStation, roomAt, step } from "@/modules/spaces/navigation";

function walk(from: { x: number; z: number }, input: { forward: number; right: number }, seconds: number) {
  let p = from;
  for (let t = 0; t < seconds; t += 1 / 60) p = step(officeV1, p, input, 1 / 60);
  return p;
}

describe("office navigation", () => {
  it("W moves away from the camera (toward -x,-z)", () => {
    const d = cameraRelativeDirection({ forward: 1, right: 0 });
    expect(d.x).toBeLessThan(0);
    expect(d.z).toBeLessThan(0);
  });

  it("movement depends on elapsed time, not frame count", () => {
    const a = step(officeV1, { x: 0, z: 6.2 }, { forward: 0, right: 1 }, 0.02);
    const b = step(officeV1, step(officeV1, { x: 0, z: 6.2 }, { forward: 0, right: 1 }, 0.01), { forward: 0, right: 1 }, 0.01);
    expect(a.x).toBeCloseTo(b.x, 5);
  });

  it("cannot walk through the wall between reception and meeting", () => {
    // reception at x=-13 is in front of a solid wall segment; walking -z must stop at z≈2
    const p = walk({ x: -13, z: 4 }, { forward: 1, right: 1 }, 5); // pure -z
    expect(p.z).toBeGreaterThan(2);
    expect(roomAt(officeV1, p)).toBe("reception");
  });

  it("can pass through the door at x=-10", () => {
    const p = walk({ x: -10, z: 4 }, { forward: 1, right: 1 }, 2);
    expect(p.z).toBeLessThan(2);
    expect(roomAt(officeV1, p)).toBe("meeting");
  });

  it("every room spawn, entry point and station is reachable ground", () => {
    for (const r of officeV1.rooms) expect(isBlocked(officeV1, r.spawn)).toBe(false);
    for (const e of officeV1.entryPoints) expect(isBlocked(officeV1, e)).toBe(false);
    for (const w of officeV1.workstations) expect(isBlocked(officeV1, w.position)).toBe(false);
  });

  it("finds the station within interaction range only", () => {
    expect(nearestStation(officeV1, { x: -4, z: 8.5 })).toBe("agent-projects");
    expect(nearestStation(officeV1, { x: 0, z: 6.2 })).toBeNull();
  });
});
