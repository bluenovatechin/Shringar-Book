import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api";

const DAY = 24 * 60 * 60 * 1000;

interface MonthRow { month: string; signups: number; bookings: number; collected: number }
interface TopRow { artistId: string; displayName: string; username: string; value: number }

/** Platform numbers for the admin Overview tab. Amounts are whole rupees. */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;

  const now = Date.now();
  const d7 = new Date(now - 7 * DAY);
  const d30 = new Date(now - 30 * DAY);
  // Month boundaries in India time, so "this month" matches what artists see.
  const ist = new Date(now + 5.5 * 60 * 60 * 1000);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 60 * 60 * 1000);
  const lastMonthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 1, 1) - 5.5 * 60 * 60 * 1000);

  const artistUser = { role: "ARTIST" as const };
  const openInvoice = { status: { in: ["FINALIZED", "PARTIALLY_PAID", "OVERDUE"] as ("FINALIZED" | "PARTIALLY_PAID" | "OVERDUE")[] } };

  const [
    artists, artists7, artists30, published, clients, bookings, bookings7, bookings30,
    byStatus, paidAll, paidThisMonth, paidLastMonth, invoiced, outstanding,
    monthly, topByBookings, topByCollected, recentSignups, pending,
  ] = await Promise.all([
    prisma.user.count({ where: artistUser }),
    prisma.user.count({ where: { ...artistUser, createdAt: { gte: d7 } } }),
    prisma.user.count({ where: { ...artistUser, createdAt: { gte: d30 } } }),
    prisma.artistProfile.count({ where: { isPublished: true, user: artistUser } }),
    prisma.client.count(),
    prisma.booking.count(),
    prisma.booking.count({ where: { createdAt: { gte: d7 } } }),
    prisma.booking.count({ where: { createdAt: { gte: d30 } } }),
    prisma.booking.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.payment.aggregate({ _sum: { amount: true } }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: { paymentDate: { gte: monthStart } } }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: { paymentDate: { gte: lastMonthStart, lt: monthStart } } }),
    prisma.invoice.aggregate({ _sum: { grandTotal: true }, where: { status: { notIn: ["DRAFT", "CANCELLED"] } } }),
    prisma.invoice.aggregate({ _sum: { balanceDue: true }, _count: { _all: true }, where: openInvoice }),
    prisma.$queryRaw<MonthRow[]>`
      WITH months AS (
        SELECT generate_series(
          date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') - interval '5 months',
          date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata'),
          interval '1 month') AS m
      )
      SELECT to_char(m, 'YYYY-MM') AS month,
        (SELECT count(*)::int FROM "User" u WHERE u.role = 'ARTIST'
           AND date_trunc('month', u."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') = m) AS signups,
        (SELECT count(*)::int FROM "Booking" b
           WHERE date_trunc('month', b."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') = m) AS bookings,
        (SELECT coalesce(sum(p.amount), 0)::int FROM "Payment" p
           WHERE date_trunc('month', p."paymentDate" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata') = m) AS collected
      FROM months ORDER BY m`,
    prisma.$queryRaw<TopRow[]>`
      SELECT a.id AS "artistId", a."displayName", a.username, count(b.id)::int AS value
      FROM "Booking" b JOIN "ArtistProfile" a ON a.id = b."artistId"
      WHERE b."createdAt" >= ${d30}
      GROUP BY a.id ORDER BY value DESC LIMIT 5`,
    prisma.$queryRaw<TopRow[]>`
      SELECT a.id AS "artistId", a."displayName", a.username, coalesce(sum(p.amount), 0)::int AS value
      FROM "Payment" p JOIN "Invoice" i ON i.id = p."invoiceId" JOIN "ArtistProfile" a ON a.id = i."artistId"
      WHERE p."paymentDate" >= ${d30}
      GROUP BY a.id ORDER BY value DESC LIMIT 5`,
    prisma.user.findMany({
      where: artistUser,
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, fullName: true, createdAt: true, artistProfile: { select: { username: true, city: true } } },
    }),
    prisma.artistProfile.count({ where: { approval: "PENDING", user: artistUser } }),
  ]);

  return NextResponse.json({
    artists: { total: artists, last7: artists7, last30: artists30, published, pending },
    clients: { total: clients },
    bookings: {
      total: bookings,
      last7: bookings7,
      last30: bookings30,
      byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
    },
    money: {
      collectedAllTime: paidAll._sum.amount ?? 0,
      collectedThisMonth: paidThisMonth._sum.amount ?? 0,
      collectedLastMonth: paidLastMonth._sum.amount ?? 0,
      invoicedAllTime: invoiced._sum.grandTotal ?? 0,
      outstanding: outstanding._sum.balanceDue ?? 0,
      openInvoices: outstanding._count._all,
    },
    monthly,
    topByBookings,
    topByCollected,
    recentSignups,
  });
}
