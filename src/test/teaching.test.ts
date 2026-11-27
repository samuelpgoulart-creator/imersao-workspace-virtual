import { describe, expect, it } from "vitest";

import { formatInTimeZone, utcToZonedLocal, zonedLocalToUtc } from "@/lib/time";
import { lessonGrantsForClassRole, lessonRoomName } from "@/modules/media/call-policy";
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
  it("only teachers may share screen", () => {
    expect(lessonGrantsForClassRole("student").canPublishSources).not.toContain("screen_share");
    expect(lessonGrantsForClassRole("teacher").canPublishSources).toContain("screen_share");
  });
});

describe("teaching-v1 layout", () => {
  it("spawns and stations-adjacent spawns are free", () => {
    for (const r of teachingV1.rooms) expect(isBlocked(teachingV1, r.spawn)).toBe(false);
    for (const p of teachingV1.entryPoints) expect(isBlocked(teachingV1, p)).toBe(false);
  });
});
