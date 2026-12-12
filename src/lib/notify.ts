import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./prisma";

type Db = PrismaClient | Prisma.TransactionClient;

/** Send an in-app notification to the user behind an artist profile. */
export async function notifyArtist(
  artistId: string,
  title: string,
  message: string,
  db: Db = prisma
) {
  const artist = await db.artistProfile.findUnique({ where: { id: artistId }, select: { userId: true } });
  if (!artist) return;
  await db.notification.create({
    data: { userId: artist.userId, title, message: message.slice(0, 500), link: "/dashboard" },
  });
}

/** Serialize work per key inside a transaction (e.g. per artist, per invoice). */
export async function lockKey(tx: Prisma.TransactionClient, key: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text AS locked`;
}
