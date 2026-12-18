import { describe, expect, it } from "vitest";
import { addDays, buildSubscriptionSummary, daysLeftUntil, planPrice } from "../subscription";
import { invoiceStatus } from "../bill";

describe("subscription", () => {
  it("counts down days left on a 30-day free trial", () => {
    const start = new Date("2026-12-01T00:00:00.000Z");
    const ends = addDays(start, 30);
    expect(daysLeftUntil(ends, start)).toBe(30);
    expect(daysLeftUntil(ends, addDays(start, 25))).toBe(5);
    expect(daysLeftUntil(ends, addDays(start, 30))).toBe(0);
    expect(daysLeftUntil(ends, addDays(start, 32))).toBe(0);
  });

  it("triggers 5-day warning only when 1..5 days remain", () => {
    const now = new Date("2026-12-10T00:00:00.000Z");
    const sixDays = buildSubscriptionSummary(
      {
        subscriptionPlan: "MONTHLY",
        subscriptionStatus: "ACTIVE",
        subscriptionStartAt: addDays(now, -24),
        subscriptionEndsAt: addDays(now, 6),
        subscriptionClosedReason: null,
      },
      now,
    );
    expect(sixDays.isExpiringSoon).toBe(false);
    expect(sixDays.isBlocked).toBe(false);

    const fiveDays = buildSubscriptionSummary(
      {
        subscriptionPlan: "TRIAL_30",
        subscriptionStatus: "TRIAL",
        subscriptionStartAt: addDays(now, -25),
        subscriptionEndsAt: addDays(now, 5),
        subscriptionClosedReason: null,
      },
      now,
    );
    expect(fiveDays.daysLeft).toBe(5);
    expect(fiveDays.isExpiringSoon).toBe(true);
    expect(fiveDays.isBlocked).toBe(false);
  });

  it("blocks access when expired or manually closed by admin", () => {
    const now = new Date("2026-12-18T00:00:00.000Z");
    const expired = buildSubscriptionSummary(
      {
        subscriptionPlan: "MONTHLY",
        subscriptionStatus: "ACTIVE",
        subscriptionStartAt: addDays(now, -35),
        subscriptionEndsAt: addDays(now, -5),
        subscriptionClosedReason: null,
      },
      now,
    );
    expect(expired.status).toBe("EXPIRED");
    expect(expired.isBlocked).toBe(true);
    expect(expired.daysLeft).toBe(0);

    const closed = buildSubscriptionSummary(
      {
        subscriptionPlan: "MONTHLY",
        subscriptionStatus: "CLOSED",
        subscriptionStartAt: addDays(now, -5),
        subscriptionEndsAt: addDays(now, 25),
        subscriptionClosedReason: "Payment pending",
      },
      now,
    );
    expect(closed.status).toBe("CLOSED");
    expect(closed.isBlocked).toBe(true);
    expect(closed.closedReason).toBe("Payment pending");
  });

  it("resolves plan prices from site settings", () => {
    const settings = { monthlyPrice: 299, quarterlyPrice: 799, yearlyPrice: 2999 };
    expect(planPrice("TRIAL_30", settings)).toBe(0);
    expect(planPrice("MONTHLY", settings)).toBe(299);
    expect(planPrice("QUARTERLY_3M", settings)).toBe(799);
    expect(planPrice("YEARLY", settings)).toBe(2999);
  });
});

describe("invoice overdue status", () => {
  it("marks unpaid past-due invoices as OVERDUE", () => {
    const now = new Date("2026-12-18T12:00:00.000Z");
    expect(invoiceStatus(10000, 2000, true, "2026-12-10T00:00:00.000Z", now)).toBe("OVERDUE");
    expect(invoiceStatus(10000, 10000, true, "2026-12-10T00:00:00.000Z", now)).toBe("PAID");
    expect(invoiceStatus(10000, 2000, true, "2026-12-25T00:00:00.000Z", now)).toBe("PARTIALLY_PAID");
  });
});
