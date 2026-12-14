import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Login security, with the database replaced by an in-memory fake.
 * These guard the bug found in the review: a password-reset token must never
 * work as a login, and logged-out / expired / suspended sessions must fail.
 */

type Row = { id: string; userId: string; revokedAt: Date | null; expiresAt: Date; status: string; passwordHash: string };
const db = vi.hoisted(() => ({ sessions: new Map<string, Row>(), users: new Map<string, { id: string; passwordHash: string }>() }));

vi.mock("../prisma", () => ({
  prisma: {
    session: {
      create: vi.fn(async ({ data }: { data: { userId: string; expiresAt: Date } }) => {
        const id = `s${db.sessions.size + 1}`;
        db.sessions.set(id, { id, userId: data.userId, expiresAt: data.expiresAt, revokedAt: null, status: "ACTIVE", passwordHash: "" });
        return { id };
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const s = db.sessions.get(where.id);
        if (!s) return null;
        return { ...s, user: { id: s.userId, role: "ARTIST", status: s.status, artistProfile: { id: `a-${s.userId}`, username: "artist" } } };
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => db.users.get(where.id) ?? null),
    },
  },
}));

const { createSession, getSession, signResetToken, verifyResetToken } = await import("../auth");

const req = (token?: string) => new Request("http://x/api", { headers: token ? { authorization: `Bearer ${token}` } : {} });

beforeEach(() => {
  db.sessions.clear();
  db.users.clear();
  db.users.set("u1", { id: "u1", passwordHash: "hash-v1" });
});

describe("login sessions", () => {
  it("a fresh login token works and carries the artist", async () => {
    const token = await createSession("u1");
    const s = await getSession(req(token));
    expect(s).toMatchObject({ userId: "u1", artistId: "a-u1" });
  });

  it("no token, junk token, or a tampered token → not logged in", async () => {
    expect(await getSession(req())).toBeNull();
    expect(await getSession(req("not-a-jwt"))).toBeNull();
    const token = await createSession("u1");
    expect(await getSession(req(token.slice(0, -2) + "xx"))).toBeNull();
  });

  it("logged out, expired, or suspended → not logged in", async () => {
    const t1 = await createSession("u1");
    db.sessions.get("s1")!.revokedAt = new Date();
    expect(await getSession(req(t1))).toBeNull();

    const t2 = await createSession("u1");
    db.sessions.get("s2")!.expiresAt = new Date(Date.now() - 1000);
    expect(await getSession(req(t2))).toBeNull();

    const t3 = await createSession("u1");
    db.sessions.get("s3")!.status = "SUSPENDED";
    expect(await getSession(req(t3))).toBeNull();
  });

  it("a session row belonging to someone else is refused", async () => {
    const token = await createSession("u1");
    db.sessions.get("s1")!.userId = "u2";
    expect(await getSession(req(token))).toBeNull();
  });
});

describe("password reset tokens", () => {
  it("can NEVER be used as a login", async () => {
    const reset = await signResetToken("u1", "hash-v1");
    expect(await getSession(req(reset))).toBeNull();
  });

  it("a login token can't be used to reset a password", async () => {
    const login = await createSession("u1");
    expect(await verifyResetToken(login)).toBeNull();
  });

  it("works once: dies as soon as the password changes", async () => {
    const reset = await signResetToken("u1", "hash-v1");
    expect(await verifyResetToken(reset)).toBe("u1");
    db.users.set("u1", { id: "u1", passwordHash: "hash-v2" });
    expect(await verifyResetToken(reset)).toBeNull();
  });
});
