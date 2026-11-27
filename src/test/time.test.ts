import { describe, expect, it } from "vitest";
import { formatInTimeZone } from "@/lib/time";

describe("formatInTimeZone", () => {
  it("shows a UTC instant in São Paulo time by default", () => {
    expect(formatInTimeZone("2026-11-27T13:00:00Z", undefined, { hour: "2-digit", minute: "2-digit" })).toBe("10:00");
  });
  it("uses the chosen zone instead of a fixed offset", () => {
    expect(formatInTimeZone("2026-11-27T13:00:00Z", "Europe/Lisbon", { hour: "2-digit", minute: "2-digit" })).toBe("13:00");
  });
});
