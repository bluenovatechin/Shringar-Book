// Create (or update) an ADMIN login for the /admin panel.
//
// Usage (reads DATABASE_URL from .env.local):
//   node --env-file=.env.local scripts/create-admin.mjs <email> <phone> <password> "<Full Name>"
//
// If a user with that email already exists, it is promoted to ADMIN and its
// password is replaced. Passwords are stored only as a bcrypt hash.
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

const [email, phone, password, fullName = "Admin"] = process.argv.slice(2);
if (!email || !phone || !password) {
  console.error('Usage: node --env-file=.env.local scripts/create-admin.mjs <email> <phone> <password> "<Full Name>"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("Use a password of at least 8 characters.");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run with --env-file=.env.local");
  process.exit(1);
}

const query = neon(process.env.DATABASE_URL);

/** Run a query, retrying a few times when the network (DNS, Wi-Fi) drops for a moment. */
async function sql(strings, ...values) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await query(strings, ...values);
    } catch (err) {
      const network = err?.sourceError?.message === "fetch failed";
      if (!network || attempt === 4) {
        if (network) {
          console.error(`Could not reach the database (${err.sourceError.cause?.code ?? "network error"}). Check your internet connection and try again.`);
        } else if (err?.code === "23505") {
          console.error("That phone number (or email) is already used by another account. Use a different one.");
        } else {
          console.error(err);
        }
        process.exit(1);
      }
      console.warn(`Network problem reaching the database, retrying (${attempt}/3)…`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

const hash = await bcrypt.hash(password, 12);
const normalizedEmail = email.trim().toLowerCase();

const existing = await sql`SELECT id FROM "User" WHERE lower(email) = ${normalizedEmail}`;
if (existing.length) {
  await sql`
    UPDATE "User"
    SET role = 'ADMIN', status = 'ACTIVE', "passwordHash" = ${hash}, "updatedAt" = now()
    WHERE id = ${existing[0].id}`;
  // Log out any old sessions so the new password takes effect everywhere.
  await sql`UPDATE "Session" SET "revokedAt" = now() WHERE "userId" = ${existing[0].id} AND "revokedAt" IS NULL`;
  console.log(`Promoted existing user ${normalizedEmail} to ADMIN and set a new password.`);
} else {
  const id = "c" + randomBytes(12).toString("hex");
  await sql`
    INSERT INTO "User" (id, email, phone, "passwordHash", "fullName", role, status, "createdAt", "updatedAt")
    VALUES (${id}, ${normalizedEmail}, ${phone.trim()}, ${hash}, ${fullName}, 'ADMIN', 'ACTIVE', now(), now())`;
  console.log(`Created ADMIN ${normalizedEmail}.`);
}
console.log("Sign in at /login with this email (or phone) and password. You will land on /admin.");
