import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../prisma", () => ({ prisma: {} }));
import { errorFingerprint, isOwnerEmail } from "../errorLog";
import { sniffImageType } from "../photos";

describe("photo type check", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0]);
  it("recognises jpeg, png and webp", () => {
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(sniffImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp");
  });
  it("rejects anything else, even if renamed to .jpg", () => {
    expect(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImageType(bytes(0x25, 0x50, 0x44, 0x46))).toBeNull(); // %PDF
    expect(sniffImageType(new Uint8Array([]))).toBeNull();
  });
});

describe("error grouping", () => {
  const base = { source: "server" as const, message: "Booking 123 not found", stack: "Error\n    at load (route.ts:10:5)", path: "/api/bookings/abc?x=1" };
  it("groups the same error even when ids and numbers differ", () => {
    expect(errorFingerprint(base)).toBe(errorFingerprint({ ...base, message: "Booking 987 not found", path: "/api/bookings/abc?y=2" }));
  });
  it("separates different errors and places", () => {
    expect(errorFingerprint(base)).not.toBe(errorFingerprint({ ...base, message: "Client not found" }));
    expect(errorFingerprint(base)).not.toBe(errorFingerprint({ ...base, source: "client" }));
  });
});

describe("owner check", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it("matches OWNER_EMAILS case-insensitively", () => {
    vi.stubEnv("OWNER_EMAILS", "Boss@Example.com, other@example.com");
    expect(isOwnerEmail("boss@example.com")).toBe(true);
    expect(isOwnerEmail("someone@example.com")).toBe(false);
    expect(isOwnerEmail(null)).toBe(false);
  });
  it("nobody is owner when unset", () => {
    vi.stubEnv("OWNER_EMAILS", "");
    expect(isOwnerEmail("boss@example.com")).toBe(false);
  });
});

describe("readable error messages", () => {
  it("names database connection drops instead of [object ErrorEvent]", async () => {
    const { toError } = await import("../errorLog");
    class ErrorEvent { type = "error"; }
    expect(toError(new ErrorEvent()).message).toBe("Lost connection to the database (network error)");
    expect(toError({ message: "boom" }).message).toBe("boom");
    expect(toError("plain").message).toBe("plain");
    const real = new Error("x");
    expect(toError(real)).toBe(real);
  });
});
