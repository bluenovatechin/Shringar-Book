import { describe, expect, it } from "vitest";
import { HONEYPOT_FIELD, isBotSubmission } from "../honeypot";

describe("isBotSubmission", () => {
  it("lets people through (field empty or missing)", () => {
    expect(isBotSubmission({ name: "Asha" })).toBe(false);
    expect(isBotSubmission({ name: "Asha", [HONEYPOT_FIELD]: "" })).toBe(false);
    expect(isBotSubmission({ [HONEYPOT_FIELD]: "   " })).toBe(false);
  });
  it("catches a filled hidden field", () => {
    expect(isBotSubmission({ [HONEYPOT_FIELD]: "http://spam.example" })).toBe(true);
  });
  it("ignores bodies that are not objects", () => {
    expect(isBotSubmission(null)).toBe(false);
    expect(isBotSubmission("x")).toBe(false);
  });
});
