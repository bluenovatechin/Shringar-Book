import { describe, expect, it } from "vitest";
import { canTransition, isOpenStatus, OPEN_STATUSES } from "../bookingStatus";

describe("booking status rules", () => {
  it("lets an open enquiry be confirmed, rejected or cancelled", () => {
    for (const s of OPEN_STATUSES) {
      expect(canTransition(s, "CONFIRMED")).toBe(true);
      expect(canTransition(s, "REJECTED")).toBe(true);
      expect(canTransition(s, "CANCELLED")).toBe(true);
    }
  });

  it("a confirmed booking can only finish or be cancelled — never go back to an enquiry", () => {
    expect(canTransition("CONFIRMED", "COMPLETED")).toBe(true);
    expect(canTransition("CONFIRMED", "CANCELLED")).toBe(true);
    expect(canTransition("CONFIRMED", "NEW_ENQUIRY")).toBe(false);
    expect(canTransition("CONFIRMED", "QUOTATION_SENT")).toBe(false);
  });

  it("'done' can be undone, closed bookings can be reopened", () => {
    expect(canTransition("COMPLETED", "CONFIRMED")).toBe(true);
    expect(canTransition("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransition("CANCELLED", "NEW_ENQUIRY")).toBe(true);
    expect(canTransition("REJECTED", "NEW_ENQUIRY")).toBe(true);
    expect(canTransition("CANCELLED", "CONFIRMED")).toBe(false);
  });

  it("an enquiry can't jump straight to done", () => {
    expect(canTransition("NEW_ENQUIRY", "COMPLETED")).toBe(false);
  });

  it("rejects same-status and unknown statuses", () => {
    expect(canTransition("CONFIRMED", "CONFIRMED")).toBe(false);
    expect(canTransition("NOPE", "CONFIRMED")).toBe(false);
    expect(isOpenStatus("QUOTATION_DRAFT")).toBe(true);
    expect(isOpenStatus("CONFIRMED")).toBe(false);
  });
});
