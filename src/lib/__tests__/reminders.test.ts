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
  it("adds the balance only when something is due", () => {
    const m = eventReminderMessage({ clientName: "R", artistName: "A", events: [], balance: 2500 });
    expect(m).toContain("Balance to be paid: ₹2,500");
    expect(m).toContain("Date to be confirmed");
  });
  it("payment reminder never shows a negative balance", () => {
    const m = paymentReminderMessage({ clientName: "R", artistName: "A", total: 10000, paid: 12000, occasion: "Wedding" });
    expect(m).toContain("for Wedding");
    expect(m).toContain("Balance due: ₹0");
  });
});
