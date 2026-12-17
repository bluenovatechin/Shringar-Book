import { NextResponse } from "next/server";
import { z } from "zod";
import { isUniqueViolation, jsonError, parseBody, requireArtist } from "@/lib/api";
import { rateLimit } from "@/lib/rateLimit";
import { usernameAvailability } from "@/lib/username";
import { changeUsername, UsernameChangeError } from "@/lib/usernameChange";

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
