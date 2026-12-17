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

/** Rewrites "@old" mentions in stored notification text so past messages show the new name. */
export function mentionPattern(oldUsername: string) {
  // Usernames are only [a-z0-9_-], none of which are special in a regex outside brackets.
  return `@${oldUsername}(?![a-z0-9_-])`;
}
