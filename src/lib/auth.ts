import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET || "dev-secret-change-in-production-min-32-chars"
);

export const SESSION_COOKIE_NAME = "bma_session";

export interface SessionPayload {
  userId: string;
  artistId: string;
  username: string;
  role: "ARTIST" | "ADMIN";
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret);
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

/**
 * Reads the session from:
 * 1. Authorization: Bearer <token>  header  (used by multi-account tabs via localStorage)
 * 2. bma_session cookie              (used by default single-account flow)
 *
 * Header takes precedence so a tab with ?account=b never accidentally uses
 * another tab's cookie session.
 */
export async function getSession(): Promise<SessionPayload | null> {
  // 1. Try Authorization header (multi-account localStorage tokens)
  try {
    const headerStore = await headers();
    const auth = headerStore.get("authorization");
    if (auth?.startsWith("Bearer ")) {
      const token = auth.slice(7);
      const session = await verifySessionToken(token);
      if (session) return session;
    }
  } catch {
    // headers() throws outside of a request context — ignore
  }

  // 2. Fall back to cookie
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifySessionToken(token);
  } catch {
    return null;
  }
}
