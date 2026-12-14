import { prisma } from "./prisma";

/**
 * Deletes rows that are no longer needed, so these tables don't grow forever:
 * - login sessions that expired or were logged out more than a day ago
 * - rate-limit counters older than a day (every limit window is an hour or less)
 * - error reports not seen for 30 days
 *
 * Runs now and then during normal traffic (about 1 in 50 calls, at most once
 * every 10 minutes per server instance), so no scheduled job is needed.
 * Never throws: housekeeping must not break the request that triggered it.
 */
const MIN_GAP_MS = 10 * 60 * 1000;
let lastRun = 0;

export async function maybeHousekeep(chance = 0.02): Promise<void> {
  const now = Date.now();
  if (now - lastRun < MIN_GAP_MS || Math.random() > chance) return;
  lastRun = now;
  await runHousekeeping();
}

export async function runHousekeeping(): Promise<{ sessions: number; rateLimits: number; errors: number }> {
  try {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [sessions, rateLimits, errors] = await Promise.all([
      prisma.session.deleteMany({ where: { OR: [{ expiresAt: { lt: dayAgo } }, { revokedAt: { lt: dayAgo } }] } }),
      prisma.rateLimit.deleteMany({ where: { windowStart: { lt: dayAgo } } }),
      prisma.errorLog.deleteMany({ where: { lastSeenAt: { lt: monthAgo } } }),
    ]);
    return { sessions: sessions.count, rateLimits: rateLimits.count, errors: errors.count };
  } catch (err) {
    console.error("housekeeping failed (ignored):", err);
    return { sessions: 0, rateLimits: 0, errors: 0 };
  }
}
