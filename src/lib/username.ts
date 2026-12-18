import { z } from "zod";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";

type Db = PrismaClient | Prisma.TransactionClient;

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;

/** How many changes an artist may make inside the window (like Instagram: 2 in 14 days). */
export const USERNAME_CHANGES_ALLOWED = 2;
export const USERNAME_CHANGE_WINDOW_DAYS = 14;
/** Old usernames kept as redirects per artist; older ones are released. */
export const USERNAME_ALIASES_KEPT = 5;

/** Names that would look official or clash with the app's own pages. */
const RESERVED = new Set([
  "admin", "administrator", "api", "app", "artist", "artists", "book", "booking", "dashboard",
  "help", "login", "logout", "register", "root", "settings", "shringar", "shringarbook", "support", "system",
]);

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN, `Username must be at least ${USERNAME_MIN} characters`)
  .max(USERNAME_MAX, `Username can be at most ${USERNAME_MAX} characters`)
  .regex(/^[a-z0-9_-]+$/, "Use only lowercase letters, numbers, - or _")
  .refine((u) => /[a-z0-9]/.test(u), "Username needs at least one letter or number")
  .refine((u) => !RESERVED.has(u), "That username is reserved");

/**
 * The artist's current username for a name that may be an old one.
 * Returns null when no artist has (or had) it.
 */
export async function currentUsername(name: string, db: Db = prisma): Promise<string | null> {
  const u = name.trim().toLowerCase();
  if (!u) return null;
  const live = await db.artistProfile.findUnique({ where: { username: u }, select: { username: true } });
  if (live) return live.username;
  const alias = await db.usernameAlias.findUnique({ where: { username: u }, select: { artist: { select: { username: true } } } });
  return alias?.artist.username ?? null;
}

export type Availability = { available: true } | { available: false; reason: string };

/** Whether `name` is free for `artistId` (their own old names count as free). */
export async function usernameAvailability(name: string, artistId: string | null, db: Db = prisma): Promise<Availability> {
  const parsed = usernameSchema.safeParse(name);
  if (!parsed.success) return { available: false, reason: parsed.error.issues[0]?.message ?? "Invalid username" };
  const u = parsed.data;
  const [live, alias] = await Promise.all([
    db.artistProfile.findUnique({ where: { username: u }, select: { id: true } }),
    db.usernameAlias.findUnique({ where: { username: u }, select: { artistId: true } }),
  ]);
  if (live && live.id === artistId) return { available: false, reason: "That is already your username" };
  if (live || (alias && alias.artistId !== artistId)) return { available: false, reason: "That username is taken" };
  return { available: true };
}

function sanitizePart(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "");
}

/**
 * Generates clean, Instagram-style username candidates from what the user typed
 * and/or their display/full name. Pure helper (filtered against the DB afterwards).
 */
export function buildUsernameCandidates(typed: string, fullName?: string): string[] {
  const rawList: string[] = [];
  const cleanTyped = sanitizePart(typed);
  const compactTyped = typed.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (compactTyped.length >= USERNAME_MIN) rawList.push(compactTyped);
  if (cleanTyped.length >= USERNAME_MIN) rawList.push(cleanTyped);

  // Derive name-based handles (e.g. "Nilam beauty Parler" -> nilambeautyparler, nilam_beauty, nilam_mua)
  const words = (fullName ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  if (words.length >= 2) {
    rawList.push(words.join(""));
    rawList.push(words.join("_"));
    rawList.push(`${words[0]}_${words[1]}`);
    rawList.push(`${words[0]}${words[1]}`);
  }
  const base =
    (compactTyped.length >= USERNAME_MIN ? compactTyped : "") ||
    (cleanTyped.length >= USERNAME_MIN ? cleanTyped : "") ||
    (words.length >= 2 ? `${words[0]}_${words[1]}` : words[0] ?? "");

  if (base) {
    const stem = base.slice(0, USERNAME_MAX - 6);
    for (const suffix of ["_mua", "_studio", "_art", "01", "_01", "11", "_in", "_1", "99", "24"]) {
      rawList.push(`${stem}${suffix}`);
    }
    if (words[0] && words[0].length >= 3) {
      rawList.push(`${words[0].slice(0, 14)}_mua`);
      rawList.push(`${words[0].slice(0, 14)}_glam`);
    }
  }

  const typedNorm = typed.trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const trimmed = item.slice(0, USERNAME_MAX).replace(/^[_-]+|[_-]+$/g, "");
    if (!trimmed || trimmed === typedNorm || seen.has(trimmed)) continue;
    if (!usernameSchema.safeParse(trimmed).success) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/** Returns up to `limit` guaranteed-available username suggestions in one batch DB lookup. */
export async function suggestUsernames(
  typed: string,
  fullName?: string,
  artistId: string | null = null,
  limit = 4,
  db: Db = prisma,
): Promise<string[]> {
  const candidates = buildUsernameCandidates(typed, fullName);
  if (candidates.length === 0) return [];

  const [takenLive, takenAlias] = await Promise.all([
    db.artistProfile.findMany({ where: { username: { in: candidates } }, select: { username: true } }),
    db.usernameAlias.findMany({
      where: {
        username: { in: candidates },
        ...(artistId ? { artistId: { not: artistId } } : {}),
      },
      select: { username: true },
    }),
  ]);

  const taken = new Set([
    ...takenLive.map((r) => r.username),
    ...takenAlias.map((r) => r.username),
  ]);

  return candidates.filter((c) => !taken.has(c)).slice(0, limit);
}

/** Rewrites "@old" mentions in stored notification text so past messages show the new name. */
export function mentionPattern(oldUsername: string) {
  // Usernames are only [a-z0-9_-], none of which are special in a regex outside brackets.
  return `@${oldUsername}(?![a-z0-9_-])`;
}
