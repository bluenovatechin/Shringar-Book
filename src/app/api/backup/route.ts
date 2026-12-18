import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireArtist } from "@/lib/api";

/** Lets an artist download a complete JSON backup of their own business data. */
export async function GET(req: Request) {
  const auth = await requireArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, username } = auth.session;

  const [profile, services, clients, bookings, invoices, expenses] = await Promise.all([
    prisma.artistProfile.findUnique({
      where: { id: artistId },
      select: {
        username: true,
        displayName: true,
        bio: true,
        city: true,
        state: true,
        serviceAreas: true,
        upiId: true,
        bankDetails: true,
        subscriptionPlan: true,
        subscriptionStatus: true,
        subscriptionStartAt: true,
        subscriptionEndsAt: true,
      },
    }),
    prisma.artistService.findMany({ where: { artistId }, orderBy: { createdAt: "asc" } }),
    prisma.client.findMany({ where: { artistId }, orderBy: { createdAt: "asc" } }),
    prisma.booking.findMany({
      where: { artistId },
      include: { events: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.invoice.findMany({
      where: { artistId },
      include: { items: true, payments: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.expense.findMany({ where: { artistId }, orderBy: { expenseDate: "asc" } }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    artist: username,
    profile,
    services,
    clients,
    bookings,
    invoices,
    expenses,
  };

  const filename = `shringarbook-${username}-backup-${new Date().toISOString().slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
