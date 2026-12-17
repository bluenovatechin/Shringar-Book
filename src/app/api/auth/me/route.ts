import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireArtist } from "@/lib/api";
import { isOwnerEmail } from "@/lib/errorLog";
import { getSiteSettings } from "@/lib/siteSettings";

export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;

  const profile = await prisma.artistProfile.findUnique({
    where: { id: auth.session.artistId },
    include: {
      user: { select: { email: true, phone: true, fullName: true, role: true, status: true } },
      bookingLinks: { where: { isActive: true }, take: 1 },
    },
  });
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // isOwner: may see the built-in error list (emails in OWNER_EMAILS).
  // supportView: an admin is looking at this account read-only (see /api/admin/support-view).
  const settings = await getSiteSettings();
  return NextResponse.json({
    profile,
    // Admin message for every artist, and whether bookings are paused site-wide.
    site: { announcement: settings.announcement, enquiriesPaused: settings.enquiriesPaused },
    isOwner: isOwnerEmail(profile.user.email) && !auth.session.readOnly,
    supportView: auth.session.readOnly,
  });
}
