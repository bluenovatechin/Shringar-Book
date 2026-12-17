// One-off: artists who joined before the setup wizard existed skip it and the tour.
// Usage: node --env-file=.env.local scripts/backfill-onboarding.mjs [--dry-run]
import { neon } from "@neondatabase/serverless";

const raw = neon(process.env.DATABASE_URL);
// Retry brief network/DNS hiccups (seen as "fetch failed" / ENOTFOUND). Both statements are safe to repeat.
const sql = async (...args) => {
  for (let i = 1; ; i++) {
    try { return await raw(...args); }
    catch (err) {
      if (i >= 5 || !/fetch failed|ENOTFOUND|ECONNRESET|ETIMEDOUT/.test(String(err?.message ?? err))) throw err;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
};
const dry = process.argv.includes("--dry-run");
const [{ n }] = await sql`SELECT count(*)::int AS n FROM "ArtistProfile" WHERE "onboardedAt" IS NULL OR "tourDoneAt" IS NULL`;
console.log(`${n} existing artist(s) to mark as set up${dry ? " (dry run)" : ""}`);
if (!dry && n > 0) {
  const rows = await sql`
    UPDATE "ArtistProfile"
    SET "onboardedAt" = COALESCE("onboardedAt", now()), "tourDoneAt" = COALESCE("tourDoneAt", now()), "onboardingStep" = 5
    WHERE "onboardedAt" IS NULL OR "tourDoneAt" IS NULL
    RETURNING id`;
  console.log(`Updated ${rows.length}`);
}
