import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, requireAdmin } from "@/lib/api";
import { photoUrl } from "@/lib/photos";
import { buildSubscriptionSummary } from "@/lib/subscription";

/** Everything the admin "Manage artist" screen shows for one artist (?userId=). */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  const userId = new URL(req.url).searchParams.get("userId");
  if (!userId) return jsonError("userId required", 400);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, fullName: true, email: true, phone: true, role: true, status: true, suspendedReason: true, createdAt: true,
      artistProfile: {
        select: {
          id: true, username: true, displayName: true, bio: true, city: true, profileImage: true,
          isPublished: true, showPhonePublic: true, acceptingEnquiries: true, canInviteHelpers: true, canBeHelper: true,
          featured: true, approval: true, adminNote: true, onboardedAt: true, tourDoneAt: true,
          subscriptionPlan: true, subscriptionStatus: true, subscriptionStartAt: true, subscriptionEndsAt: true, subscriptionClosedReason: true,
          usernameAliases: { orderBy: { createdAt: "desc" }, select: { username: true } },
          services: {
            orderBy: [{ category: "asc" }, { name: "asc" }],
            select: { id: true, name: true, category: true, price: true, pricingUnit: true, isActive: true },
          },
          portfolioImages: { orderBy: { createdAt: "asc" }, select: { id: true, imageUrl: true, caption: true } },
          bookings: {
            orderBy: { createdAt: "desc" },
            take: 30,
            select: {
              id: true, clientName: true, clientPhone: true, occasion: true, status: true, createdAt: true,
              events: { orderBy: { eventDate: "asc" }, take: 1, select: { eventDate: true } },
              _count: { select: { invoices: true } },
            },
          },
          _count: { select: { bookings: true, clients: true } },
        },
      },
    },
  });
  if (!user || user.role !== "ARTIST") return jsonError("Artist not found", 404);

  const p = user.artistProfile;
  return NextResponse.json({
    user: { ...user, artistProfile: undefined },
    profile: p
      ? {
          ...p,
          subscription: buildSubscriptionSummary(p),
          portfolioImages: undefined,
          photos: p.portfolioImages.map((img) => {
            // Uploaded photos are served from /api/photos/<id>; older ones keep their own URL.
            const url = img.imageUrl || photoUrl(img.id);
            return { id: img.id, url, caption: img.caption, isMain: p.profileImage === url || p.profileImage === photoUrl(img.id) };
          }),
        }
      : null,
  });
}
