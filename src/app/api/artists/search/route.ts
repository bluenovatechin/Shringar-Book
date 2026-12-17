import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, requireArtist } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";

type ArtistSuggestion = {
  username: string;
  displayName: string;
  fullName: string;
  profileImage: string | null;
  city: string | null;
};

const LIMIT = 8;

/**
 * GET ?q= — find other artists to invite as helpers, by username (current or old),
 * display/studio name or personal name. For logged-in artists only.
 */
export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  if (!(await rateLimit(`artist-search:${auth.session.userId}`, 120, 60))) {
    return jsonError("Too many searches. Please wait a minute.", 429);
  }

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/^@/, "").slice(0, 60);
  if (q.length < 2) return NextResponse.json({ artists: [] });

  const has = { contains: q, mode: "insensitive" as const };
  const rows = await prisma.artistProfile.findMany({
    where: {
      id: { not: auth.session.artistId },
      user: { status: "ACTIVE" },
      canBeHelper: true,
      OR: [
        { username: has },
        { displayName: has },
        { user: { fullName: has } },
        { usernameAliases: { some: { username: { startsWith: q.toLowerCase() } } } },
      ],
    },
    select: { username: true, displayName: true, profileImage: true, city: true, user: { select: { fullName: true } } },
    take: 40,
  });

  // Best matches first: exact username, then names/usernames that start with the text,
  // then a word inside the name that starts with it, then anything containing it.
  const needle = q.toLowerCase();
  const score = (r: (typeof rows)[number]) => {
    const u = r.username.toLowerCase();
    const names = [r.displayName, r.user.fullName].map((n) => n.toLowerCase());
    if (u === needle) return 0;
    if (u.startsWith(needle) || names.some((n) => n.startsWith(needle))) return 1;
    if (names.some((n) => n.split(/\s+/).some((w) => w.startsWith(needle)))) return 2;
    return 3;
  };
  const artists: ArtistSuggestion[] = rows
    .map((r) => ({ r, s: score(r) }))
    .sort((a, z) => a.s - z.s || a.r.displayName.localeCompare(z.r.displayName))
    .slice(0, LIMIT)
    .map(({ r }) => ({ username: r.username, displayName: r.displayName, fullName: r.user.fullName, profileImage: r.profileImage, city: r.city }));

  return NextResponse.json({ artists });
}
