import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api";

interface DupRow {
  phoneKey: string;
  ids: string[];
}

/**
 * Possible duplicate clients, matched on the last 10 digits of the phone:
 * - sameArtist: one artist saved the same person twice (can be merged).
 * - acrossArtists: the same person is a client of several artists (normal; shown for information).
 */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const [sameArtistRows, acrossRows] = await Promise.all([
    prisma.$queryRaw<DupRow[]>`
      SELECT right(regexp_replace(phone, '\\D', '', 'g'), 10) AS "phoneKey", array_agg(id ORDER BY "createdAt") AS ids
      FROM "Client"
      WHERE length(regexp_replace(phone, '\\D', '', 'g')) >= 10
      GROUP BY "artistId", 1
      HAVING count(*) > 1
      ORDER BY count(*) DESC
      LIMIT 100`,
    prisma.$queryRaw<DupRow[]>`
      SELECT right(regexp_replace(phone, '\\D', '', 'g'), 10) AS "phoneKey", array_agg(id ORDER BY "createdAt") AS ids
      FROM "Client"
      WHERE length(regexp_replace(phone, '\\D', '', 'g')) >= 10
      GROUP BY 1
      HAVING count(DISTINCT "artistId") > 1
      ORDER BY count(DISTINCT "artistId") DESC
      LIMIT 100`,
  ]);

  const ids = [...new Set([...sameArtistRows, ...acrossRows].flatMap((r) => r.ids))];
  const clients = await prisma.client.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, name: true, phone: true, email: true, city: true, createdAt: true,
      artist: { select: { id: true, displayName: true, username: true } },
      _count: { select: { bookings: true } },
    },
  });
  const byId = new Map(clients.map((c) => [c.id, c]));
  const expand = (rows: DupRow[]) =>
    rows
      .map((r) => ({ phoneKey: r.phoneKey, clients: r.ids.map((id) => byId.get(id)).filter((c) => c !== undefined) }))
      .filter((g) => g.clients.length > 1);

  return NextResponse.json({ sameArtist: expand(sameArtistRows), acrossArtists: expand(acrossRows) });
}
