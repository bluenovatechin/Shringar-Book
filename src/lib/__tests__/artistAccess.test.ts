import { describe, expect, it } from "vitest";
import { bookingClosedReason } from "../artistAccess";

const open = { acceptingEnquiries: true, approval: "APPROVED" as const, user: { status: "ACTIVE" as const } };
const site = { enquiriesPaused: false };

describe("bookingClosedReason", () => {
  it("is open for an active, approved artist with the form on", () => {
    expect(bookingClosedReason(open, site)).toBeNull();
  });
  it("closes for suspended or rejected artists", () => {
    expect(bookingClosedReason({ ...open, user: { status: "SUSPENDED" } }, site)).toMatch(/isn't taking bookings/);
    expect(bookingClosedReason({ ...open, approval: "REJECTED" }, site)).toMatch(/isn't taking bookings/);
  });
  it("closes while waiting for approval", () => {
    expect(bookingClosedReason({ ...open, approval: "PENDING" }, site)).toMatch(/being set up/);
  });
  it("closes when the admin turns the form off, or pauses enquiries site-wide", () => {
    expect(bookingClosedReason({ ...open, acceptingEnquiries: false }, site)).toMatch(/new bookings/);
    expect(bookingClosedReason(open, { enquiriesPaused: true })).toMatch(/paused/);
  });
});
