import { describe, expect, it } from "vitest";
import { selectFeaturedLesson, type LessonStatus } from "@/modules/teaching/lesson-state";

const now = Date.parse("2026-12-03T13:00:00Z");
const lesson = (
  status: LessonStatus,
  starts_at: string | null,
  ends_at: string | null = null,
  late_join = false,
) => ({ status, starts_at, ends_at, late_join });

describe("featured lesson for students", () => {
  it("prioritizes a lesson with open entry over a live lesson with late entry blocked", () => {
    const open = lesson("open", "2026-12-03T13:00:00Z");
    const liveBlocked = lesson("live", "2026-12-03T12:00:00Z");
    expect(selectFeaturedLesson([liveBlocked, open], now)).toBe(open);

    const live = { ...liveBlocked, late_join: true };
    expect(selectFeaturedLesson([open, live], now)).toBe(live);
  });

  it("takes the earliest upcoming lesson and skips past schedules, drafts and ended lessons", () => {
    const next = lesson("scheduled", "2026-12-03T13:30:00Z");
    const later = lesson("scheduled", "2026-12-04T12:00:00Z");
    const irrelevant = [
      lesson("draft", "2026-12-03T13:05:00Z"),
      lesson("ended", "2026-12-03T12:00:00Z"),
      lesson("scheduled", "2026-12-03T12:00:00Z", "2026-12-03T12:50:00Z"),
    ];
    expect(selectFeaturedLesson([later, ...irrelevant, next], now)).toBe(next);
    expect(selectFeaturedLesson(irrelevant, now)).toBeUndefined();
  });
});
