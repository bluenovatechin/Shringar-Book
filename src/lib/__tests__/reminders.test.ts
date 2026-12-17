import { describe, expect, it } from "vitest";
import { eventReminderMessage, paymentReminderMessage } from "../whatsapp";

describe("reminder messages", () => {
  it("lists events in date order with venue or city", () => {
    const m = eventReminderMessage({
      clientName: "Riya", artistName: "Glam by Anu", city: "Surat",
      events: [
        { title: "Wedding", eventDate: "2026-12-20T00:00:00.000Z", venue: "Taj Hall" },
        { title: "Mehendi", eventDate: "2026-12-18T00:00:00.000Z" },
      ],
    });
    expect(m.indexOf("Mehendi")).toBeLessThan(m.indexOf("Wedding"));
    expect(m).toContain("Mehendi (Surat)");
    expect(m).toContain("Wedding (Taj Hall)");
    expect(m).not.toContain("Balance");
    expect(m.trim().endsWith("Glam by Anu")).toBe(true);
  });
  it("says when no date is set", () => {
    const m = eventReminderMessage({ clientName: "R", artistName: "A", events: [] });
    expect(m).toContain("Date to be confirmed");
  });
  it("payment reminder shows total and paid so far, never a due amount", () => {
    const m = paymentReminderMessage({ clientName: "R", artistName: "A", total: 10000, paid: 4000, occasion: "Wedding", payTo: ["UPI: anu@upi"] });
    expect(m).toContain("for Wedding");
    expect(m).toContain("Total: ₹10,000");
    expect(m).toContain("Paid so far: ₹4,000");
    expect(m).toContain("UPI: anu@upi");
    expect(m).not.toMatch(/due|balance|remaining/i);
  });
});
