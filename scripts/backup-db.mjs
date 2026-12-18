/**
 * Full PostgreSQL backup export to JSON (excluding binary PhotoData blobs and password hashes).
 * Usage: node --env-file=.env.local scripts/backup-db.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const sql = neon(url);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.resolve("backups");
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `shringarbook-backup-${stamp}.json`);

const [
  users,
  artistProfiles,
  clients,
  services,
  bookings,
  events,
  invoices,
  invoiceItems,
  payments,
  expenses,
  subscriptionPayments,
  feedbackReports,
  siteSettings,
] = await Promise.all([
  sql`SELECT id, email, phone, "fullName", role, status, "suspendedReason", "createdAt", "updatedAt" FROM "User"`,
  sql`SELECT * FROM "ArtistProfile"`,
  sql`SELECT * FROM "Client"`,
  sql`SELECT * FROM "ArtistService"`,
  sql`SELECT * FROM "Booking"`,
  sql`SELECT * FROM "Event"`,
  sql`SELECT * FROM "Invoice"`,
  sql`SELECT * FROM "InvoiceItem"`,
  sql`SELECT * FROM "Payment"`,
  sql`SELECT * FROM "Expense"`,
  sql`SELECT * FROM "SubscriptionPayment"`,
  sql`SELECT * FROM "FeedbackReport"`,
  sql`SELECT * FROM "SiteSetting"`,
]);

const snapshot = {
  exportedAt: new Date().toISOString(),
  counts: {
    users: users.length,
    artistProfiles: artistProfiles.length,
    clients: clients.length,
    services: services.length,
    bookings: bookings.length,
    events: events.length,
    invoices: invoices.length,
    payments: payments.length,
    expenses: expenses.length,
    subscriptionPayments: subscriptionPayments.length,
    feedbackReports: feedbackReports.length,
  },
  data: {
    users,
    artistProfiles,
    clients,
    services,
    bookings,
    events,
    invoices,
    invoiceItems,
    payments,
    expenses,
    subscriptionPayments,
    feedbackReports,
    siteSettings,
  },
};

fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), "utf8");
console.log(`Backup written to ${outFile}`);
