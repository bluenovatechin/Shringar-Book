import { describe, expect, it } from "vitest";
import { billTotals } from "../money";

describe("quote / bill totals", () => {
  const items = [
    { unitPrice: 15000, quantity: 1 }, // bride
    { unitPrice: 3500, quantity: 4 },  // 4 siders
  ];

  it("adds rate × quantity", () => {
    expect(billTotals(items)).toEqual({ subtotal: 29000, total: 29000, valid: true });
  });

  it("applies discount and travel fee", () => {
    expect(billTotals(items, 2000, 1500)).toEqual({ subtotal: 29000, total: 28500, valid: true });
  });

  it("flags a discount larger than the bill", () => {
    expect(billTotals(items, 40000).valid).toBe(false);
  });

  it("empty bill is zero", () => {
    expect(billTotals([])).toEqual({ subtotal: 0, total: 0, valid: true });
  });
});
