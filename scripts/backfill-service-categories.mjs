// One-time: give every existing service the group it was shown under before artists
// could name their own groups, so nothing moves on anyone's screen.
// Only fills services that have no group yet; safe to run more than once.
//
//   node --env-file=.env.local scripts/backfill-service-categories.mjs --dry-run   (show what would change)
//   node --env-file=.env.local scripts/backfill-service-categories.mjs             (save it)
import { neon } from "@neondatabase/serverless";

// The old fixed list: exact service names first...
const EXACT = {
  "Bridal Makeup": ["HD Bridal Makeup", "Airbrush Bridal Makeup", "Royal / Traditional Bridal Makeup", "Engagement / Roka Makeup", "Reception Makeup", "Haldi / Sangeet Look"],
  "Sider / Party Makeup": ["Sider HD Makeup", "Sider Basic / Party Makeup", "Groom Makeup & Touch-up"],
  "Hairstyling & Draping": ["Bridal Hairstyle", "Sider / Party Hairstyle", "Saree / Lehenga / Dupatta Draping", "Floral Bun / Gajra Styling"],
  "Mehndi (Henna)": ["One-Side Hand Mehndi", "Both Hands Mehndi", "Front & Back Hand Mehndi", "Bridal 2-Figure Mehndi", "Bridal 4-Figure Mehndi", "Full Hand & Feet Bridal Mehndi"],
  "Nail & Beauty Add-ons": ["Gel Nail Extensions", "False Lashes & Lens Fitting"],
};
// ...then the old keyword guesses, in the same order the app used them.
const KEYWORDS = [
  ["Bridal Makeup", ["bridal", "airbrush", "reception", "engagement", "roka"]],
  ["Sider / Party Makeup", ["sider", "party makeup", "groom"]],
  ["Hairstyling & Draping", ["hair", "draping", "dupatta", "lehenga", "saree", "bun", "gajra"]],
  ["Mehndi (Henna)", ["mehndi", "henna", "mehendi"]],
  ["Nail & Beauty Add-ons", ["nail", "lash", "lens", "gel"]],
];

function oldGroup(name) {
  const lower = name.toLowerCase().trim();
  for (const [group, names] of Object.entries(EXACT)) {
    if (names.some((n) => n.toLowerCase() === lower)) return group;
  }
  for (const [group, words] of KEYWORDS) {
    if (words.some((w) => lower.includes(w))) return group;
  }
  return "Other Services";
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run with --env-file=.env.local");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const sql = neon(process.env.DATABASE_URL);

const rows = await sql`SELECT id, name FROM "ArtistService" WHERE category IS NULL`;
const byGroup = new Map();
for (const r of rows) {
  const g = oldGroup(r.name);
  byGroup.set(g, [...(byGroup.get(g) ?? []), r.id]);
}

console.log(`${rows.length} service(s) without a group.`);
for (const [g, ids] of byGroup) console.log(`  ${g}: ${ids.length}`);
if (dryRun || rows.length === 0) {
  console.log(dryRun ? "Dry run: nothing saved." : "Nothing to do.");
  process.exit(0);
}

for (const [g, ids] of byGroup) {
  // "AND category IS NULL" so a group an artist set meanwhile is never overwritten.
  await sql`UPDATE "ArtistService" SET category = ${g}, "updatedAt" = now() WHERE id = ANY(${ids}) AND category IS NULL`;
}
console.log("Saved.");
