import { NextResponse } from "next/server";
import { getSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await prisma.artistProfile.findUnique({
    where: { id: session.artistId },
    include: {
      user: { select: { email: true, phone: true, fullName: true, role: true, status: true } },
      bookingLinks: { where: { isActive: true }, take: 1 },
    },
  });

  if (!profile) {
    // Session references a profile that no longer exists (e.g. after DB reset).
    // Clear the stale cookie so the browser redirects to login.
    const res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  if (profile.user.status === "SUSPENDED") {
    const res = NextResponse.json({ error: "Account suspended" }, { status: 403 });
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  return NextResponse.json({ profile });
}
