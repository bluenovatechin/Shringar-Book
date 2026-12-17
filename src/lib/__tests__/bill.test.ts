import { describe, expect, it } from "vitest";
import { billGrandTotal, billMessage, groupBillLines, invoiceStatus, paymentDetailLines } from "../bill";

const lines = [
  { serviceName: "Bridal makeup", participant: "Bride", quantity: 1, unitPrice: 15000, totalPrice: 15000, eventTitle: "Wedding", eventDate: "2027-01-27T00:00:00.000Z", artistName: "Anu" },
  { serviceName: "Party makeup", participant: "Riya", quantity: 2, unitPrice: 3000, totalPrice: 6000, eventTitle: "Mehndi", eventDate: "2027-01-26T00:00:00.000Z", artistName: "Helper Meena" },
  { serviceName: "Hair", participant: "Mother", quantity: 1, unitPrice: 2000, totalPrice: 2000, eventTitle: "Wedding", eventDate: "2027-01-27T00:00:00.000Z", artistName: "Helper Meena" },
];

describe("bill", () => {
  it("groups by event date, then event, with group totals", () => {
    const g = groupBillLines(lines);
    expect(g.map((x) => x.title)).toEqual(["Mehndi", "Wedding"]);
    expect(g[1].total).toBe(17000);
    expect(g[1].lines).toHaveLength(2);
  });

  it("adds travel and a signed adjustment", () => {
    expect(billGrandTotal(23000, 1000, 500, -2500)).toBe(20000);
    expect(billGrandTotal(23000, 0, 0, 1000)).toBe(24000);
  });

  it("status follows payments, then the final lock", () => {
    expect(invoiceStatus(1000, 0, false)).toBe("DRAFT");
    expect(invoiceStatus(1000, 0, true)).toBe("FINALIZED");
    expect(invoiceStatus(1000, 400, true)).toBe("PARTIALLY_PAID");
    expect(invoiceStatus(1000, 1000, false)).toBe("PAID");
  });

  it("payment details: UPI then bank lines, blanks dropped", () => {
    expect(paymentDetailLines({ upiId: " anu@upi ", bankDetails: "A/c 123\n\nIFSC X" })).toEqual(["UPI: anu@upi", "A/c 123", "IFSC X"]);
    expect(paymentDetailLines({})).toEqual([]);
  });

  it("client message: main artist only, paid so far, never a due amount", () => {
    const m = billMessage({
      clientName: "Riya", artistName: "Glam by Anu", invoiceNumber: "INV-2027-0001", occasion: "Wedding",
      lines, amounts: { subtotal: 23000, travelFee: 0, discount: 0, adjustment: -1000, grandTotal: 22000 },
      paid: 10000, final: true, pay: { upiId: "anu@upi" },
    });
    expect(m).not.toContain("Helper Meena");
    expect(m).toContain("Glam by Anu");
    expect(m).toContain("*Total: ₹22,000*");
    expect(m).toContain("Paid so far: ₹10,000");
    expect(m).toContain("UPI: anu@upi");
    expect(m.indexOf("Mehndi")).toBeLessThan(m.indexOf("Wedding*"));
    expect(m).not.toMatch(/due|balance|remaining/i);
  });
});
