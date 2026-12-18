import { NextResponse } from "next/server";
import type { z } from "zod";
import { getSession, type SessionInfo } from "./auth";
import { syncArtistSubscription, type SubscriptionSummary } from "./subscription";

export type ArtistSession = SessionInfo & { artistId: string; username: string };

type Guard<T> = { ok: true; session: T } | { ok: false; res: NextResponse };

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** A support view (admin looking at an artist's account) may only read. */
function readOnlyBlock(req: Request, session: SessionInfo): NextResponse | null {
  if (session.readOnly && !READ_METHODS.has(req.method.toUpperCase())) {
    return jsonError("This is a read-only support view. Nothing can be changed here.", 403);
  }
  return null;
}

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...(extra ?? {}) }, { status });
}

/** Any logged-in user. */
export async function requireUser(req: Request): Promise<Guard<SessionInfo>> {
  const session = await getSession(req);
  if (!session) return { ok: false, res: jsonError("Unauthorized", 401) };
  const blocked = readOnlyBlock(req, session);
  if (blocked) return { ok: false, res: blocked };
  return { ok: true, session };
}

/**
 * Logged-in user who has an artist profile. Guarantees `artistId` is a real id,
 * so a Prisma filter like `{ artistId }` can never become "no filter".
 */
export async function requireArtist(req: Request): Promise<Guard<ArtistSession>> {
  const session = await getSession(req);
  if (!session) return { ok: false, res: jsonError("Unauthorized", 401) };
  if (!session.artistId || !session.username) {
    return { ok: false, res: jsonError("Artist profile required", 403) };
  }
  const blocked = readOnlyBlock(req, session);
  if (blocked) return { ok: false, res: blocked };
  return { ok: true, session: session as ArtistSession };
}

/**
 * Same as `requireArtist`, plus enforces active trial/subscription for CRM routes.
 * Read-only admin support views bypass the paywall so admins can inspect accounts.
 */
export async function requireActiveArtist(
  req: Request,
): Promise<Guard<ArtistSession & { subscription: SubscriptionSummary }>> {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth;
  const sub = await syncArtistSubscription(auth.session.artistId);
  if (!sub) return { ok: false, res: jsonError("Artist profile required", 403) };
  if (sub.isBlocked && !auth.session.readOnly) {
    return {
      ok: false,
      res: jsonError(
        sub.status === "CLOSED"
          ? sub.closedReason || "Your account access has been closed by admin. Contact support or renew your plan."
          : "Your ShringarBook plan has ended. Renew your subscription to continue.",
        402,
        { subscriptionBlocked: true, subscription: sub },
      ),
    };
  }
  return { ok: true, session: { ...auth.session, subscription: sub } };
}

export async function requireAdmin(req: Request): Promise<Guard<SessionInfo>> {
  const session = await getSession(req);
  if (!session) return { ok: false, res: jsonError("Unauthorized", 401) };
  if (session.role !== "ADMIN" || session.readOnly) return { ok: false, res: jsonError("Forbidden", 403) };
  return { ok: true, session };
}

/** Parse and validate a JSON body. Returns the data, or a 400 response. */
export async function parseBody<S extends z.ZodType>(
  req: Request,
  schema: S
): Promise<{ ok: true; data: z.infer<S> } | { ok: false; res: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, res: jsonError("Invalid JSON body", 400) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, res: jsonError(parsed.error.issues[0]?.message || "Invalid input", 400) };
  }
  return { ok: true, data: parsed.data };
}

/** Best-effort client IP (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/** Server setup problem (e.g. JWT_SECRET missing) → clear 503 instead of a vague 500. */
export function configErrorResponse(err: unknown) {
  if (err instanceof Error && err.message.includes("JWT_SECRET")) {
    console.error("CONFIG ERROR:", err.message);
    return jsonError("Login is not set up on the server yet: JWT_SECRET is missing. Add it in Vercel → Settings → Environment Variables, then redeploy.", 503);
  }
  return null;
}

/** True for Prisma unique-constraint violations. */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}
