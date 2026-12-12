import { NextResponse } from "next/server";
import { getSession, revokeSession, LEGACY_SESSION_COOKIE } from "@/lib/auth";

/** Logs out only the tab that sent this request. Other tabs stay logged in. */
export async function POST(req: Request) {
  const session = await getSession(req);
  if (session) await revokeSession(session.sessionId);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(LEGACY_SESSION_COOKIE);
  return res;
}
