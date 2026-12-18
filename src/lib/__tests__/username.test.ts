import { describe, expect, it } from "vitest";
import { buildUsernameCandidates, mentionPattern, usernameSchema } from "../username";

describe("usernameSchema", () => {
  it("lowercases and trims", () => {
    expect(usernameSchema.parse("  Priya_Makeup ")).toBe("priya_makeup");
  });
  it("rejects bad characters, short, long and reserved names", () => {
    for (const bad of ["ab", "priya makeup", "priya.mua", "a".repeat(25), "admin", "Support", "---"]) {
      expect(usernameSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
  it("accepts normal names", () => {
    for (const ok of ["priya", "mua-riya", "glam_by_n", "a1b"]) expect(usernameSchema.parse(ok)).toBe(ok);
  });
});

describe("buildUsernameCandidates", () => {
  it("generates valid Instagram-style handles from full name and typed input", () => {
    const list = buildUsernameCandidates("xyz@1912", "Nilam beauty Parler");
    expect(list).toContain("xyz1912");
    expect(list).toContain("nilam_beauty");
    expect(list.every((u) => usernameSchema.safeParse(u).success)).toBe(true);
  });

  it("never suggests the exact typed handle or reserved names", () => {
    const list = buildUsernameCandidates("admin", "Admin Studio");
    expect(list).not.toContain("admin");
    expect(list.length).toBeGreaterThan(0);
  });
});

describe("mentionPattern", () => {
  // Same regex semantics as Postgres for this simple pattern.
  const swap = (text: string, from: string, to: string) => text.replace(new RegExp(mentionPattern(from), "g"), `@${to}`);

  it("replaces whole @mentions only", () => {
    expect(swap("@priya invited you. Ask @priya.", "priya", "riya")).toBe("@riya invited you. Ask @riya.");
    expect(swap("@priya_mua and @priya-2 stay", "priya", "riya")).toBe("@priya_mua and @priya-2 stay");
  });
});
