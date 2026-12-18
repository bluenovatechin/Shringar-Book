import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, requireAdmin } from "@/lib/api";
import { isOwnerAdmin } from "@/lib/adminRoles";
import { logAdminAction } from "@/lib/audit";

/**
 * Full platform JSON backup (omits password hashes & image blobs). Owner only:
 * it holds every client's name and phone number.
 */
export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.res;
  if (!(await isOwnerAdmin(auth.session.userId))) {
    return jsonError("Only the owner admin can download the full backup", 403);
  }

  const [
    users,
    artistProfiles,
    services,
    clients,
    bookings,
    events,
    invoices,
    invoiceItems,
    payments,
    expenses,
    subscriptionPayments,
    feedbackReports,
    siteSettings,
  ] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, email: true, phone: true, fullName: true, role: true, status: true, suspendedReason: true, createdAt: true },
    }),
    prisma.artistProfile.findMany(),
    prisma.artistService.findMany(),
    prisma.client.findMany(),
    prisma.booking.findMany(),
    prisma.event.findMany(),
    prisma.invoice.findMany(),
    prisma.invoiceItem.findMany(),
    prisma.payment.findMany(),
    prisma.expense.findMany(),
    prisma.subscriptionPayment.findMany(),
    prisma.feedbackReport.findMany(),
    prisma.siteSetting.findMany(),
  ]);

  await logAdminAction(auth.session, {
    action: "admin.backup",
    targetType: "admin",
    summary: `Downloaded platform JSON backup (${users.length} users, ${bookings.length} bookings, ${invoices.length} invoices)`,
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    counts: {
      users: users.length,
      artistProfiles: artistProfiles.length,
      services: services.length,
      clients: clients.length,
      bookings: bookings.length,
      events: events.length,
      invoices: invoices.length,
      payments: payments.length,
      expenses: expenses.length,
      subscriptionPayments: subscriptionPayments.length,
      feedbackReports: feedbackReports.length,
    },
    data: {
      users,
      artistProfiles,
      services,
      clients,
      bookings,
      events,
      invoices,
      invoiceItems,
      payments,
      expenses,
      subscriptionPayments,
      feedbackReports,
      siteSettings,
    },
  };

  const filename = `shringarbook-platform-backup-${new Date().toISOString().slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
