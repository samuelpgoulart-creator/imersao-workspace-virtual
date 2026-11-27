import { describe, expect, it } from "vitest";
import { acceptPositionEvent, interpolate, MIN_SEND_INTERVAL_MS, shouldSend } from "@/modules/presence/position";

const base = { s: "abcd1234", u: "00000000-0000-4000-8000-00000000000a", q: 1, x: 1, z: 2, h: 0 };

describe("position events", () => {
  it("accepts a valid event and drops older or repeated sequences", () => {
    const seq = new Map<string, number>();
    expect(acceptPositionEvent(base, seq)).not.toBeNull();
    expect(acceptPositionEvent({ ...base, q: 1 }, seq)).toBeNull();
    expect(acceptPositionEvent({ ...base, q: 0 }, seq)).toBeNull();
    expect(acceptPositionEvent({ ...base, q: 2 }, seq)).not.toBeNull();
  });

  it("rejects out-of-bounds, extra fields and malformed ids", () => {
    const seq = new Map<string, number>();
    expect(acceptPositionEvent({ ...base, x: 9999 }, seq)).toBeNull();
    expect(acceptPositionEvent({ ...base, role: "owner" }, seq)).toBeNull();
    expect(acceptPositionEvent({ ...base, u: "not-a-uuid" }, seq)).toBeNull();
    expect(acceptPositionEvent({ ...base, x: Number.NaN }, seq)).toBeNull();
  });

  it("limits the send rate to at most 8 per second and only on change", () => {
    const last = { x: 0, z: 0, h: 0, at: 1000 };
    expect(shouldSend(last, { x: 1, z: 0, h: 0 }, 1000 + MIN_SEND_INTERVAL_MS - 1)).toBe(false);
    expect(shouldSend(last, { x: 1, z: 0, h: 0 }, 1000 + MIN_SEND_INTERVAL_MS)).toBe(true);
    expect(shouldSend(last, { x: 0, z: 0, h: 0 }, 5000)).toBe(false);
  });

  it("interpolates toward the target without overshooting", () => {
    const v = interpolate(0, 10, 0.016);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(10);
  });
});
