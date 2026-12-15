import { SignJWT, jwtVerify } from "jose";
import { createHash } from "crypto";
import { prisma } from "./prisma";

/**
 * Authentication model (per-tab multi-account):
 *
 * - Each login creates a row in the `Session` table and returns a signed token
 *   that carries only the session id. The browser tab keeps it in its own
 *   storage slot and sends it as `Authorization: Bearer <token>`.
 * - There is deliberately NO cookie fallback. Cookies are shared by every tab,
 *   so falling back to one is exactly what made tabs silently switch accounts.
 * - Every request re-checks the session row and the user, so logout, password
 *   change/reset and admin suspension take effect immediately.
 */

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ISSUER = "bookmyartist";
const SESSION_AUDIENCE = "bma:session";
const RESET_AUDIENCE = "bma:password-reset";

/** Legacy cookie name — only used to clear old cookies. */
export const LEGACY_SESSION_COOKIE = "bma_session";

function getSecret(purpose: "session" | "reset"): Uint8Array {
  const raw = process.env.JWT_SECRET;
  if (!raw || raw.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET is missing or shorter than 32 characters");
    }
    // Local development only. Production refuses to run without a real secret.
    return new TextEncoder().encode(`local-dev-only-insecure-secret-0000000000:${purpose}`);
  }
  // Different key per purpose, so a reset token can never be used as a login.
  return new TextEncoder().encode(`${raw}:${purpose}`);
}

export interface SessionInfo {
  sessionId: string;
  userId: string;
  role: "ARTIST" | "ADMIN";
  artistId: string | null;
  username: string | null;
  /** Support view opened by an admin: may read, may not change anything. */
  readOnly: boolean;
  impersonatedBy: string | null;
}

/** Create a session row and the bearer token that points to it. */
export async function createSession(
  userId: string,
  userAgent?: string | null,
  support?: { adminId: string; ttlMs: number },
): Promise<string> {
  const expiresAt = new Date(Date.now() + (support ? support.ttlMs : SESSION_TTL_MS));
  const session = await prisma.session.create({
    data: {
      userId,
      userAgent: userAgent?.slice(0, 250) ?? null,
      expiresAt,
      ...(support ? { impersonatedBy: support.adminId, readOnly: true } : {}),
    },
  });
  return new SignJWT({ sid: session.id })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(getSecret("session"));
}

function bearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth || !auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7).trim();
  return token || null;
}

/** Resolve the session for this request, or null. Never reads cookies. */
export async function getSession(req: Request): Promise<SessionInfo | null> {
  const token = bearerToken(req);
  if (!token) return null;

  let sid: string;
  let sub: string;
  try {
    const { payload } = await jwtVerify(token, getSecret("session"), {
      issuer: ISSUER,
      audience: SESSION_AUDIENCE,
    });
    if (typeof payload.sid !== "string" || typeof payload.sub !== "string") return null;
    sid = payload.sid;
    sub = payload.sub;
  } catch {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { id: sid },
    include: {
      user: {
        select: {
          id: true,
          role: true,
          status: true,
          artistProfile: { select: { id: true, username: true } },
        },
      },
    },
  });

  if (!session || session.userId !== sub) return null;
  if (session.revokedAt || session.expiresAt.getTime() < Date.now()) return null;
  if (session.user.status !== "ACTIVE") return null;

  return {
    sessionId: session.id,
    userId: session.user.id,
    role: session.user.role,
    artistId: session.user.artistProfile?.id ?? null,
    username: session.user.artistProfile?.username ?? null,
    readOnly: session.readOnly,
    impersonatedBy: session.impersonatedBy,
  };
}

export async function revokeSession(sessionId: string) {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Log a user out everywhere (optionally keeping the current tab logged in). */
export async function revokeAllSessions(userId: string, exceptSessionId?: string) {
  await prisma.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date() },
  });
}

// ─── Password reset tokens ───────────────────────────────────────────────────

/** Fingerprint of the current password hash: the token dies once the password changes. */
function passwordFingerprint(passwordHash: string) {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 24);
}

export async function signResetToken(userId: string, passwordHash: string): Promise<string> {
  return new SignJWT({ pf: passwordFingerprint(passwordHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(RESET_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getSecret("reset"));
}

/** Returns the userId if the token is valid and unused, otherwise null. */
export async function verifyResetToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret("reset"), {
      issuer: ISSUER,
      audience: RESET_AUDIENCE,
    });
    if (typeof payload.sub !== "string" || typeof payload.pf !== "string") return null;
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, passwordHash: true },
    });
    if (!user || passwordFingerprint(user.passwordHash) !== payload.pf) return null;
    return user.id;
  } catch {
    return null;
  }
}
