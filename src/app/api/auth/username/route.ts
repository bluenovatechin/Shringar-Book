import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, isUniqueViolation, jsonError, parseBody, requireArtist } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rateLimit";
import { suggestUsernames, usernameAvailability } from "@/lib/username";
import { changeUsername, UsernameChangeError } from "@/lib/usernameChange";

/**
 * GET ?u=name&name=FullName — check if a username is free (works both during
 * registration and when logged in) and return Instagram-style suggestions when
 * taken, invalid, or empty.
 */
export async function GET(req: Request) {
  const session = await getSession(req);
  const artistId = session?.artistId ?? null;
  const rateKey = session ? `username-check:${session.userId}` : `username-check:ip:${clientIp(req)}`;
  if (!(await rateLimit(rateKey, 120, 60))) {
    return jsonError("Too many checks. Please wait a minute.", 429);
  }

  const { searchParams } = new URL(req.url);
  const u = (searchParams.get("u") ?? "").slice(0, 60);
  const fullName = (searchParams.get("name") ?? "").slice(0, 100);

  if (!u.trim()) {
    const suggestions = fullName.trim() ? await suggestUsernames("", fullName, artistId, 4) : [];
    return NextResponse.json({ available: false, reason: "", suggestions });
  }

  const avail = await usernameAvailability(u, artistId);
  if (avail.available) {
    return NextResponse.json({ available: true, suggestions: [] });
  }

  const suggestions = await suggestUsernames(u, fullName, artistId, 4);
  return NextResponse.json({ available: false, reason: avail.reason, suggestions });
}

const schema = z.object({ username: z.string().max(100) });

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

  try {
    return NextResponse.json(await changeUsername(auth.session.artistId, body.data.username, { enforceLimit: true }));
  } catch (err) {
    if (err instanceof UsernameChangeError) return jsonError(err.message, err.status);
    if (isUniqueViolation(err)) return jsonError("That username is taken", 409);
    throw err;
  }
}
