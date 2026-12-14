import { createHash } from "crypto";
import { prisma } from "./prisma";

/**
 * Built-in error tracking. Errors are grouped by a fingerprint (where + what),
 * so the same crash seen 500 times is one row with count = 500.
 * Never throws: logging must not break the request that hit the error.
 */
export interface ErrorReport {
  source: "server" | "client";
  message: string;
  stack?: string | null;
  path?: string | null;
  userId?: string | null;
  userAgent?: string | null;
}

const clip = (s: string | null | undefined, n: number) => (s ? s.slice(0, n) : null);

/** Same error at the same place → same fingerprint (ids and numbers ignored). */
export function errorFingerprint(r: Pick<ErrorReport, "source" | "message" | "stack" | "path">): string {
  const firstFrame = (r.stack ?? "").split("\n").find((l) => l.trim().startsWith("at ")) ?? "";
  const normalise = (s: string) => s.replace(/[0-9a-f]{8,}|\d+/gi, "#").trim();
  const path = (r.path ?? "").split("?")[0];
  return createHash("sha1")
    .update([r.source, normalise(r.message.split("\n")[0]), normalise(firstFrame.replace(/\?[^)\s]*/, "")), normalise(path)].join("|"))
    .digest("hex");
}

export async function logError(r: ErrorReport): Promise<void> {
  try {
    const message = clip(r.message || "Unknown error", 1000)!;
    const fingerprint = errorFingerprint({ ...r, message });
    await prisma.errorLog.upsert({
      where: { fingerprint },
      create: {
        fingerprint,
        source: r.source,
        message,
        stack: clip(r.stack, 6000),
        path: clip(r.path, 500),
        userId: clip(r.userId, 40),
        userAgent: clip(r.userAgent, 300),
      },
      update: {
        count: { increment: 1 },
        lastSeenAt: new Date(),
        stack: clip(r.stack, 6000) ?? undefined,
        userId: clip(r.userId, 40) ?? undefined,
        userAgent: clip(r.userAgent, 300) ?? undefined,
      },
    });
  } catch (err) {
    console.error("[errorLog] could not save error report:", err);
  }
}

/**
 * Turns anything thrown into an Error with a readable message. Database connection
 * drops arrive as a bare ErrorEvent, which would otherwise read "[object ErrorEvent]".
 */
export function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  if (err && typeof err === "object") {
    const o = err as { message?: unknown; error?: unknown; type?: unknown; constructor?: { name?: string } };
    const inner = o.error instanceof Error ? o.error : null;
    const kind = o.constructor?.name && o.constructor.name !== "Object" ? o.constructor.name : "Error";
    const msg = typeof o.message === "string" && o.message ? o.message
      : inner?.message || (kind === "ErrorEvent" ? "Lost connection to the database (network error)" : `${kind}${typeof o.type === "string" ? ` (${o.type})` : ""}`);
    const e = new Error(msg);
    if (inner?.stack) e.stack = inner.stack;
    return e;
  }
  return new Error(String(err));
}

/** Log a caught server error with its request context. */
export function logServerError(err: unknown, req?: Request, extra?: string) {
  const e = toError(err);
  console.error(extra ? `${extra}:` : "Server error:", e);
  return logError({
    source: "server",
    message: extra ? `${extra}: ${e.message}` : e.message,
    stack: e.stack,
    path: req ? new URL(req.url).pathname + ` [${req.method}]` : null,
    userAgent: req?.headers.get("user-agent"),
  });
}

/** Who may see the error list: emails in OWNER_EMAILS (comma separated). */
export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const owners = (process.env.OWNER_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return owners.includes(email.toLowerCase());
}
