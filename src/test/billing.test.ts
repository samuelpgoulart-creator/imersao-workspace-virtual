import { describe, expect, it } from "vitest";

import { BILLING_PLAN, graceExpired, graceUntil, monthlyTotalCents, planEffect, seatsValid } from "@/modules/operations/billing";

describe("billing policy", () => {
  it("uses the verified Stripe recurring price identifier", () => {
    expect(BILLING_PLAN.priceId).toBe("price_1Uh7ycFhxilbTdawSc83kib2");
  });

  it("charges R$ 37,00 per member per month in BRL", () => {
    expect(BILLING_PLAN.unitAmountCents).toBe(3700);
    expect(BILLING_PLAN.currency).toBe("BRL");
    expect(monthlyTotalCents(5)).toBe(18500);
  });

  it("gives 7 days of grace from the first failure, not extended by later failures", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const until = graceUntil(now, null);
    expect(until.toISOString()).toBe("2026-12-08T12:00:00.000Z");
    expect(graceUntil(new Date("2026-12-05T00:00:00Z"), until)).toBe(until);
    expect(graceExpired(new Date("2026-12-08T11:59:59Z"), until)).toBe(false);
    expect(graceExpired(new Date("2026-12-08T12:00:00Z"), until)).toBe(true);
  });

  it("requires seats to cover every current member", () => {
    expect(seatsValid(3, 4)).toBe(false);
    expect(seatsValid(4, 4)).toBe(true);
    expect(seatsValid(0, 0)).toBe(false);
    expect(seatsValid(2.5, 1)).toBe(false);
  });

  it("maps provider status to plan effect", () => {
    expect(planEffect("active")).toBe("plan_active");
    expect(planEffect("past_due")).toBe("grace");
    expect(planEffect("canceled")).toBe("plan_frozen");
    expect(planEffect("incomplete")).toBe("none");
  });
});
