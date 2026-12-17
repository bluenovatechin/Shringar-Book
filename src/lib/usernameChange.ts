import { prisma } from "./prisma";
import { lockKey } from "./notify";
import {
  mentionPattern, usernameAvailability, USERNAME_ALIASES_KEPT, USERNAME_CHANGE_WINDOW_DAYS, USERNAME_CHANGES_ALLOWED,
} from "./username";

export class UsernameChangeError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/**
 * Change an artist's username. Everything links to the artist by id, so the new name
 * shows everywhere at once; the old one becomes an alias that redirects old links.
 * `enforceLimit: false` is for admins fixing a name for the artist.
 */
export async function changeUsername(artistId: string, wantedRaw: string, { enforceLimit }: { enforceLimit: boolean }) {
  const wanted = wantedRaw.trim().toLowerCase();
  return prisma.$transaction(async (tx) => {
    await lockKey(tx, `username:${wanted}`);
    await lockKey(tx, `username-artist:${artistId}`);

    const me = await tx.artistProfile.findUniqueOrThrow({ where: { id: artistId }, select: { username: true, onboardedAt: true } });
    if (me.username === wanted) return { username: wanted, previous: me.username };
    const check = await usernameAvailability(wanted, artistId, tx);
    if (!check.available) throw new UsernameChangeError(check.reason, check.reason.includes("taken") ? 409 : 400);

    if (enforceLimit) {
      const since = new Date(Date.now() - USERNAME_CHANGE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
      const recent = await tx.usernameAlias.count({ where: { artistId, createdAt: { gte: since } } });
      // During first-run setup no link has been shared yet, so changes there don't count.
      if (me.onboardedAt && recent >= USERNAME_CHANGES_ALLOWED) {
        throw new UsernameChangeError(`You can change your username ${USERNAME_CHANGES_ALLOWED} times in ${USERNAME_CHANGE_WINDOW_DAYS} days. Please try again later.`, 429);
      }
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
}
