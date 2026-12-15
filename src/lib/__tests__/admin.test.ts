import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionInfo } from "../auth";

/**
 * Admin tools: CSV export safety, paging limits, change tracking, and the rule
 * that a support view (admin looking at an artist's account) can never change anything.
 */

const current = vi.hoisted(() => ({ session: null as SessionInfo | null }));
vi.mock("../auth", () => ({ getSession: vi.fn(async () => current.session) }));
vi.mock("../prisma", () => ({ prisma: {} }));

import { requireAdmin, requireArtist, requireUser } from "../api";
import { diffFields, readPaging, toCsv } from "../audit";
import { accountPhoneSchema } from "../phone";

const artist: SessionInfo = { sessionId: "s1", userId: "u1", role: "ARTIST", artistId: "a1", username: "riya", readOnly: false, impersonatedBy: null };
const req = (method: string) => new Request("http://x/api/bookings", { method });

describe("support view is read-only", () => {
  beforeEach(() => { current.session = { ...artist, readOnly: true, impersonatedBy: "admin1" }; });

  it("lets it read", async () => {
    expect((await requireArtist(req("GET"))).ok).toBe(true);
    expect((await requireUser(req("GET"))).ok).toBe(true);
  });

  it("refuses every kind of change", async () => {
    for (const m of ["POST", "PATCH", "PUT", "DELETE"]) {
      const a = await requireArtist(req(m));
      expect(a.ok).toBe(false);
      if (!a.ok) expect(a.res.status).toBe(403);
      expect((await requireUser(req(m))).ok).toBe(false);
    }
  });

  it("never passes as an admin, even if the account is one", async () => {
    current.session = { ...artist, role: "ADMIN", readOnly: true, impersonatedBy: "admin1" };
    expect((await requireAdmin(req("GET"))).ok).toBe(false);
  });

  it("normal logins can still save", async () => {
    current.session = artist;
    expect((await requireArtist(req("POST"))).ok).toBe(true);
  });
});

describe("toCsv", () => {
  it("quotes commas, quotes and new lines", () => {
    const csv = toCsv(["a", "b"], [['Riya, Mumbai', 'say "hi"'], ["line1\nline2", null]]);
    expect(csv).toBe('﻿a,b\r\n"Riya, Mumbai","say ""hi"""\r\n"line1\nline2",');
  });

  it("stops Excel running a cell as a formula", () => {
    const csv = toCsv(["x"], [["=HYPERLINK(\"http://evil\")"], ["+91 98765 43210"], ["@cmd"]]);
    const cells = csv.split("\r\n").slice(1);
    expect(cells[0].startsWith(`"'=`)).toBe(true);
    expect(cells[1]).toBe("'+91 98765 43210");
    expect(cells[2]).toBe("'@cmd");
  });
});

describe("readPaging", () => {
  it("clamps bad input", () => {
    expect(readPaging(new URL("http://x/?page=-3&pageSize=99999"))).toEqual({ page: 1, pageSize: 200, skip: 0 });
    expect(readPaging(new URL("http://x/?page=3&pageSize=20"))).toEqual({ page: 3, pageSize: 20, skip: 40 });
    expect(readPaging(new URL("http://x/?page=abc"))).toEqual({ page: 1, pageSize: 50, skip: 0 });
  });
});

describe("diffFields", () => {
  it("lists only fields that really changed", () => {
    expect(diffFields({ name: "A", city: "Pune", phone: "1" }, { name: "A", city: "Surat", phone: undefined })).toEqual({
      city: { from: "Pune", to: "Surat" },
    });
  });
});

describe("accountPhoneSchema (sign-up and change phone)", () => {
  it("stores one plain form however the number is typed", () => {
    for (const typed of ["+91 98765 43210", "098765-43210", "919876543210", "9876543210"]) {
      expect(accountPhoneSchema.parse(typed)).toBe("9876543210");
    }
  });
  it("rejects numbers that are too short", () => {
    expect(accountPhoneSchema.safeParse("12345").success).toBe(false);
  });
});
