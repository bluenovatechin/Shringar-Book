import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isUniqueViolation, jsonError, parseBody, requireArtist } from "@/lib/api";
import { lockKey } from "@/lib/notify";
import { rateLimit } from "@/lib/rateLimit";
import {
  mentionPattern, usernameAvailability, USERNAME_ALIASES_KEPT, USERNAME_CHANGE_WINDOW_DAYS, USERNAME_CHANGES_ALLOWED,
} from "@/lib/username";

/** GET ?u=name — is this username free for me? Used for the live check while typing. */
export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  if (!(await rateLimit(`username-check:${auth.session.userId}`, 120, 60))) {
    return jsonError("Too many checks. Please wait a minute.", 429);
  }
  const u = new URL(req.url).searchParams.get("u") ?? "";
  return NextResponse.json(await usernameAvailability(u, auth.session.artistId));
}

const schema = z.object({ username: z.string().max(100) });

class ChangeError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/**
 * Change my username. Everything links to the artist by id, so the new name shows
 * everywhere at once; the old one becomes an alias that redirects old links.
 */
export async function POST(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  if (!(await rateLimit(`username-change:${auth.session.userId}`, 10, 15 * 60))) {
    return jsonError("Too many attempts. Please wait 15 minutes and try again.", 429);
  }
  const body = await parseBody(req, schema);
  if (!body.ok) return body.res;
  const artistId = auth.session.artistId;
  const wanted = body.data.username.trim().toLowerCase();

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockKey(tx, `username:${wanted}`);
      await lockKey(tx, `username-artist:${artistId}`);

      const me = await tx.artistProfile.findUniqueOrThrow({ where: { id: artistId }, select: { username: true, onboardedAt: true } });
      const check = await usernameAvailability(wanted, artistId, tx);
      if (!check.available) throw new ChangeError(check.reason, check.reason.includes("taken") ? 409 : 400);

      const since = new Date(Date.now() - USERNAME_CHANGE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
      const recent = await tx.usernameAlias.count({ where: { artistId, createdAt: { gte: since } } });
      // During first-run setup no link has been shared yet, so changes there don't count.
      if (me.onboardedAt && recent >= USERNAME_CHANGES_ALLOWED) {
        throw new ChangeError(`You can change your username ${USERNAME_CHANGES_ALLOWED} times in ${USERNAME_CHANGE_WINDOW_DAYS} days. Please try again later.`, 429);
      }

      // Taking back one of my own old names: it stops being an alias.
      await tx.usernameAlias.deleteMany({ where: { username: wanted, artistId } });
      await tx.artistProfile.update({ where: { id: artistId }, data: { username: wanted } });
      await tx.usernameAlias.upsert({
        where: { username: me.username },
        create: { username: me.username, artistId },
        update: { artistId, createdAt: new Date() },
      });

      // Keep only the newest few old names; older links stop redirecting and the names are freed.
      const stale = await tx.usernameAlias.findMany({
        where: { artistId }, orderBy: { createdAt: "desc" }, skip: USERNAME_ALIASES_KEPT, select: { username: true },
      });
      if (stale.length) await tx.usernameAlias.deleteMany({ where: { username: { in: stale.map((a) => a.username) } } });

      // Past notifications ("@old invited you…") show the new name too.
      await tx.$executeRaw`
        UPDATE "Notification"
        SET message = regexp_replace(message, ${mentionPattern(me.username)}, ${`@${wanted}`}, 'g')
        WHERE strpos(message, ${`@${me.username}`}) > 0`;

      return { username: wanted, previous: me.username };
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof ChangeError) return jsonError(err.message, err.status);
    if (isUniqueViolation(err)) return jsonError("That username is taken", 409);
    throw err;
  }
}
