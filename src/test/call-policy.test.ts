import { describe, expect, it } from "vitest";

import { callGrantsForRole, canShareScreen, isCallRoomKey, liveKitRoomName } from "@/modules/media/call-policy";

const WS_A = "11111111-1111-4111-8111-111111111111";
const WS_B = "22222222-2222-4222-8222-222222222222";

describe("call policy", () => {
  it("only accepts rooms from the office layout", () => {
    expect(isCallRoomKey("meeting")).toBe(true);
    expect(isCallRoomKey("ws_other__meeting")).toBe(false);
    expect(() => liveKitRoomName(WS_A, "anything")).toThrow("invalid_room");
  });
  it("rejects a non-uuid workspace (no injected room names)", () => {
    expect(() => liveKitRoomName("abc__meeting", "meeting")).toThrow("invalid_workspace");
  });
  it("isolates media per workspace and per room", () => {
    expect(liveKitRoomName(WS_A, "meeting")).not.toBe(liveKitRoomName(WS_B, "meeting"));
    expect(liveKitRoomName(WS_A, "meeting")).not.toBe(liveKitRoomName(WS_A, "lounge"));
  });
  it("guests cannot share screen; members can", () => {
    expect(callGrantsForRole("guest").canPublishSources).not.toContain("screen_share");
    expect(callGrantsForRole("member").canPublishSources).toContain("screen_share");
    expect(canShareScreen("guest")).toBe(false);
  });
  it("never grants data publishing", () => {
    expect(callGrantsForRole("owner").canPublishData).toBe(false);
  });
});
