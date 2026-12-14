import { describe, expect, it } from "vitest";
import { buildWhatsAppShareUrl } from "../whatsapp";

describe("WhatsApp links", () => {
  it("adds India's 91 to a 10-digit number", () => {
    expect(buildWhatsAppShareUrl("98765 43210", "Hi")).toBe("https://wa.me/919876543210?text=Hi");
  });
  it("handles +91, 0-prefixed and dashed numbers", () => {
    expect(buildWhatsAppShareUrl("+91 98765-43210", "x")).toBe("https://wa.me/919876543210?text=x");
    expect(buildWhatsAppShareUrl("09876543210", "x")).toBe("https://wa.me/919876543210?text=x");
  });
  it("encodes the message", () => {
    expect(buildWhatsAppShareUrl("9876543210", "Total ₹5,000 & more")).toContain("text=Total%20%E2%82%B95%2C000%20%26%20more");
  });
});
