import { describe, expect, it } from "vitest";

import { formatInTimeZone, utcToZonedLocal, zonedLocalToUtc } from "@/lib/time";
import { lessonGrants, lessonRoomName, parseLessonRoom } from "@/modules/media/call-policy";
import { isBlocked } from "@/modules/spaces/navigation";
import { teachingV1 } from "@/modules/spaces/teaching-v1";
import { canTransition, entryOutcome } from "@/modules/teaching/lesson-state";

const WS = "11111111-1111-4111-8111-111111111111";
const L = "22222222-2222-4222-8222-222222222222";

describe("lesson state machine", () => {
  it("allows only the documented path", () => {
    expect(canTransition("draft", "scheduled", true)).toBe(true);
    expect(canTransition("draft", "scheduled", false)).toBe(false);
    expect(canTransition("draft", "live", true)).toBe(false);
    expect(canTransition("scheduled", "open", true)).toBe(true);
    expect(canTransition("open", "live", true)).toBe(true);
    expect(canTransition("live", "ended", true)).toBe(true);
    expect(canTransition("ended", "live", true)).toBe(false);
    expect(canTransition("live", "open", true)).toBe(false);
  });
});

describe("lesson entry", () => {
  const base = { status: "open" as const, admissionMode: "waiting_room" as const, lateJoin: true };
  it("waiting room vs direct", () => {
    expect(entryOutcome(base, null)).toBe("waiting");
    expect(entryOutcome({ ...base, admissionMode: "direct" }, null)).toBe("admitted");
  });
  it("late entry closed, but admitted users reconnect", () => {
    const live = { ...base, status: "live" as const, lateJoin: false };
    expect(entryOutcome(live, null)).toBe("late_entry_closed");
    expect(entryOutcome(live, "admitted")).toBe("admitted");
  });
  it("closed lessons refuse entry", () => {
    expect(entryOutcome({ ...base, status: "scheduled" }, null)).toBe("not_open");
    expect(entryOutcome({ ...base, status: "ended" }, "admitted")).toBe("not_open");
  });
});

describe("time zones", () => {
  it("São Paulo wall clock to UTC and back", () => {
    expect(zonedLocalToUtc("2026-12-01T19:00", "America/Sao_Paulo")).toBe("2026-12-01T22:00:00.000Z");
    expect(utcToZonedLocal("2026-12-01T22:00:00.000Z", "America/Sao_Paulo")).toBe("2026-12-01T19:00");
  });
  it("another zone shows the same instant differently", () => {
    const utc = zonedLocalToUtc("2026-12-01T19:00", "America/Sao_Paulo");
    expect(formatInTimeZone(utc, "America/Manaus", { timeStyle: "short" })).toBe("18:00");
    expect(formatInTimeZone(utc, "Europe/Lisbon", { timeStyle: "short" })).toBe("22:00");
    expect(zonedLocalToUtc("2026-07-01T10:00", "Europe/Lisbon")).toBe("2026-07-01T09:00:00.000Z"); // DST
  });
});

describe("lesson media", () => {
  it("derives one room per lesson and rejects bad ids", () => {
    expect(lessonRoomName(WS, L)).toBe(`ws_${WS}__lesson_${L}`);
    expect(() => lessonRoomName(WS, "main_hall")).toThrow();
  });
  it("publish rights follow server access: audience, speaker, presenter", () => {
    expect(lessonGrants({ canPublish: false, canScreen: false })).toMatchObject({ canPublish: false, canPublishSources: [] });
    expect(lessonGrants({ canPublish: true, canScreen: false }).canPublishSources).toEqual(["microphone", "camera"]);
    expect(lessonGrants({ canPublish: true, canScreen: true }).canPublishSources).toContain("screen_share");
  });
  it("group rooms are distinct and parse back", () => {
    const G = "33333333-3333-4333-8333-333333333333";
    const H = "44444444-4444-4444-8444-444444444444";
    expect(lessonRoomName(WS, L, G)).not.toBe(lessonRoomName(WS, L, H));
    expect(lessonRoomName(WS, L, G)).not.toBe(lessonRoomName(WS, L));
    expect(parseLessonRoom(lessonRoomName(WS, L, G))).toEqual({ workspaceId: WS, lessonId: L, groupId: G });
    expect(parseLessonRoom(lessonRoomName(WS, L))).toEqual({ workspaceId: WS, lessonId: L, groupId: null });
    expect(parseLessonRoom(`ws_${WS}__meeting`)).toBeNull();
  });
});

describe("teaching-v1 layout", () => {
  it("spawns and stations-adjacent spawns are free", () => {
    for (const r of teachingV1.rooms) expect(isBlocked(teachingV1, r.spawn)).toBe(false);
    for (const p of teachingV1.entryPoints) expect(isBlocked(teachingV1, p)).toBe(false);
  });
});

import { participationMinutes } from "@/modules/teaching/live-policy";
describe("participation minutes", () => {
  it("merges overlapping plenary/group intervals and skips superseded", () => {
    const iv = [
      { joined_at: "2026-12-01T22:00:00Z", left_at: "2026-12-01T22:30:00Z", superseded_by: null },
      { joined_at: "2026-12-01T22:20:00Z", left_at: "2026-12-01T22:40:00Z", superseded_by: null },
      { joined_at: "2026-12-01T23:00:00Z", left_at: "2026-12-01T23:50:00Z", superseded_by: "x" },
    ];
    expect(participationMinutes(iv)).toBe(40);
  });
});

import { usageLevel } from "@/modules/operations/tenancy";
describe("plan usage levels", () => {
  it("warns at 80% and is full at the limit", () => {
    expect(usageLevel(7, 10)).toBe("ok");
    expect(usageLevel(8, 10)).toBe("warn");
    expect(usageLevel(10, 10)).toBe("full");
    expect(usageLevel(0, 0)).toBe("full");
  });
});
