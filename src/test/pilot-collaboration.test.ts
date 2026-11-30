import { describe, expect, it } from "vitest";
import { accessIsFresh, initialCallDevices, pilotCallRooms } from "@/modules/media/pilot";
import { isCallRoomKey, liveKitRoomName } from "@/modules/media/call-policy";
import { presenceIsFresh } from "@/modules/presence/position";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
describe("P3 pilot collaboration", () => {
  it("camera begins disabled", () => expect(initialCallDevices().camera).toBe(false));
  it("microphone begins disabled", () => expect(initialCallDevices().microphone).toBe(false));
  it("authorizes meeting, directors and only booth 1, not expansion rooms", () => {
    for (const room of pilotCallRooms) expect(isCallRoomKey(room.key)).toBe(true);
    expect(isCallRoomKey("booth-2")).toBe(false);
    expect(isCallRoomKey("auditorium")).toBe(false);
  });
  it("keeps booth and meeting media isolated", () => expect(liveKitRoomName(a, "booth-1")).not.toBe(liveKitRoomName(a, "meeting")));
  it("keeps directors media isolated between organizations", () => expect(liveKitRoomName(a, "samuel")).not.toBe(liveKitRoomName(b, "samuel")));
  it("fails closed without a fresh access verification", () => {
    expect(accessIsFresh(1000, 45_999)).toBe(true);
    expect(accessIsFresh(1000, 46_000)).toBe(false);
  });
  it("prunes obsolete visual presence instead of keeping it indefinitely", () => {
    expect(presenceIsFresh(1000, 45_999)).toBe(true);
    expect(presenceIsFresh(1000, 46_000)).toBe(false);
    expect(presenceIsFresh(100_000, 1000)).toBe(false);
  });
});