import { prisma } from "./prisma";

/**
 * Fixed-window rate limiter stored in Postgres, so it works across all
 * serverless instances. One atomic upsert per call.
 *
 * Returns true when the request is allowed.
 * Fails open (allows) if the database call itself fails, so a limiter problem
 * never locks every user out.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  try {
    const rows = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("key", "count", "windowStart")
      VALUES (${key}, 1, now())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "RateLimit"."windowStart" < now() - (${windowSeconds}::int * interval '1 second') THEN 1
          ELSE "RateLimit"."count" + 1
        END,
        "windowStart" = CASE
          WHEN "RateLimit"."windowStart" < now() - (${windowSeconds}::int * interval '1 second') THEN now()
          ELSE "RateLimit"."windowStart"
        END
      RETURNING "count"`;
    return Number(rows[0]?.count ?? 0) <= limit;
  } catch (err) {
    console.error("rateLimit error (allowing request):", err);
    return true;
  }
}
