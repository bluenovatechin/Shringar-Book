import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseBody, requireActiveArtist } from "@/lib/api";
import { dateOnlySchema, parseDateOnly } from "@/lib/dates";
import { EXPENSE_CATEGORY_LIST, type ExpenseCategoryKey } from "@/lib/expenses";
import { logFinancialAudit } from "@/lib/financialAudit";

const CATEGORY_VALUES = ["TRAVEL", "PRODUCTS_COSMETICS", "STAFF_HELPER", "HOTEL_ACCOMMODATION", "OTHER"] as const;

const bookingIdField = z.string().trim().max(40).optional().nullable().or(z.literal(""));

const createSchema = z.object({
  category: z.enum(CATEGORY_VALUES),
  bookingId: bookingIdField,
  amount: z.coerce.number().int("Enter a whole rupee amount").min(1, "Amount must be more than 0").max(100_000_000),
  expenseDate: dateOnlySchema,
  description: z.string().trim().max(500).optional().nullable(),
});

const patchSchema = z.object({
  expenseId: z.string().min(1),
  category: z.enum(CATEGORY_VALUES).optional(),
  bookingId: bookingIdField,
  amount: z.coerce.number().int("Enter a whole rupee amount").min(1, "Amount must be more than 0").max(100_000_000).optional(),
  expenseDate: dateOnlySchema.optional(),
  description: z.string().trim().max(500).optional().nullable(),
});

const deleteSchema = z.object({
  expenseId: z.string().min(1),
});

const HELPED: ("ACCEPTED" | "COMPLETED")[] = ["ACCEPTED", "COMPLETED"];

/** Bookings an expense may be linked to: the artist's own, or ones they helped on. */
function linkableBookingWhere(artistId: string) {
  return {
    OR: [
      { artistId },
      { events: { some: { helperInvitations: { some: { helperId: artistId, status: { in: HELPED } } } } } },
    ],
  };
}

const expenseInclude = {
  booking: { select: { id: true, clientName: true, occasion: true, artistId: true, artist: { select: { displayName: true } } } },
} as const;

/** Choices for "Which client was this for?": own bookings and helper jobs, newest first. */
async function clientOptionsFor(artistId: string) {
  const rows = await prisma.booking.findMany({
    where: { ...linkableBookingWhere(artistId), status: { not: "REJECTED" } },
    select: {
      id: true,
      clientName: true,
      occasion: true,
      artistId: true,
      artist: { select: { displayName: true } },
      events: { select: { eventDate: true }, orderBy: { eventDate: "asc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return rows.map((b) => ({
    bookingId: b.id,
    clientName: b.clientName,
    occasion: b.occasion,
    firstDate: b.events[0]?.eventDate.toISOString().slice(0, 10) ?? null,
    // Set when this is another artist's client the user helped on.
    helpingFor: b.artistId === artistId ? null : b.artist.displayName,
  }));
}

/** Checks a submitted booking id. Returns the id to store (null = no client), or an error response. */
async function resolveBookingId(artistId: string, raw: string | null | undefined): Promise<{ ok: true; id: string | null } | { ok: false; res: Response }> {
  if (!raw) return { ok: true, id: null };
  const found = await prisma.booking.findFirst({ where: { id: raw, ...linkableBookingWhere(artistId) }, select: { id: true } });
  if (!found) return { ok: false, res: jsonError("That client booking was not found", 404) };
  return { ok: true, id: found.id };
}

export async function GET(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId } = auth.session;

  const { searchParams } = new URL(req.url);
  const yearParam = Number(searchParams.get("year"));
  const nowIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString();
  const targetYear = Number.isInteger(yearParam) && yearParam >= 2020 && yearParam <= 2100 ? yearParam : Number(nowIst.slice(0, 4));
  const currentMonthKey = nowIst.slice(0, 7);

  // The list shows the latest 1,000; the totals below always use every expense.
  // The expense form asks for just the client choices.
  if (searchParams.get("only") === "clients") {
    return NextResponse.json({ clientOptions: await clientOptionsFor(artistId) });
  }

  const [expenses, allForTotals] = await Promise.all([
    prisma.expense.findMany({
      where: { artistId },
      include: expenseInclude,
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      take: 1000,
    }),
    prisma.expense.findMany({
      where: { artistId },
      select: { amount: true, expenseDate: true, category: true },
    }),
  ]);

  const byMonth: Record<string, number> = {};
  const byCategoryYear: Record<ExpenseCategoryKey, number> = {
    TRAVEL: 0,
    PRODUCTS_COSMETICS: 0,
    STAFF_HELPER: 0,
    HOTEL_ACCOMMODATION: 0,
    OTHER: 0,
  };
  let thisMonthTotal = 0;
  let thisYearTotal = 0;
  let allTimeTotal = 0;

  for (const e of allForTotals) {
    const key = e.expenseDate.toISOString().slice(0, 10);
    const mKey = key.slice(0, 7);
    const y = Number(key.slice(0, 4));
    allTimeTotal += e.amount;
    if (mKey === currentMonthKey) thisMonthTotal += e.amount;
    if (y === targetYear) {
      thisYearTotal += e.amount;
      byMonth[mKey] = (byMonth[mKey] ?? 0) + e.amount;
      byCategoryYear[e.category as ExpenseCategoryKey] = (byCategoryYear[e.category as ExpenseCategoryKey] ?? 0) + e.amount;
    }
  }

  const monthlySummary = Array.from({ length: 12 }, (_, idx) => {
    const monthKey = `${targetYear}-${String(idx + 1).padStart(2, "0")}`;
    return { month: monthKey, total: byMonth[monthKey] ?? 0 };
  });

  return NextResponse.json({
    expenses,
    summary: {
      year: targetYear,
      currentMonthKey,
      thisMonthTotal,
      thisYearTotal,
      allTimeTotal,
      monthlySummary,
      byCategory: EXPENSE_CATEGORY_LIST.map((c) => ({
        key: c.key,
        label: c.label,
        total: byCategoryYear[c.key],
      })),
    },
  });
}

export async function POST(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, userId } = auth.session;

  const body = await parseBody(req, createSchema);
  if (!body.ok) return body.res;
  const d = body.data;
  const link = await resolveBookingId(artistId, d.bookingId);
  if (!link.ok) return link.res;

  const expense = await prisma.expense.create({
    data: {
      artistId,
      bookingId: link.id,
      category: d.category,
      amount: d.amount,
      expenseDate: parseDateOnly(d.expenseDate)!,
      description: d.description || null,
    },
    include: expenseInclude,
  });

  await logFinancialAudit({
    artistId,
    actorUserId: userId,
    entityType: "EXPENSE",
    entityId: expense.id,
    action: "CREATE",
    summary: `Added ${d.category} expense of ₹${d.amount} on ${d.expenseDate}`,
  });

  return NextResponse.json({ expense }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, userId } = auth.session;

  const body = await parseBody(req, patchSchema);
  if (!body.ok) return body.res;
  const { expenseId, ...d } = body.data;

  const existing = await prisma.expense.findFirst({ where: { id: expenseId, artistId } });
  if (!existing) return jsonError("Expense not found", 404);
  let bookingChange: { bookingId: string | null } | Record<string, never> = {};
  if (d.bookingId !== undefined) {
    const link = await resolveBookingId(artistId, d.bookingId);
    if (!link.ok) return link.res;
    bookingChange = { bookingId: link.id };
  }

  const updated = await prisma.expense.update({
    where: { id: existing.id },
    include: expenseInclude,
    data: {
      ...bookingChange,
      ...(d.category !== undefined ? { category: d.category } : {}),
      ...(d.amount !== undefined ? { amount: d.amount } : {}),
      ...(d.expenseDate !== undefined ? { expenseDate: parseDateOnly(d.expenseDate)! } : {}),
      ...(d.description !== undefined ? { description: d.description || null } : {}),
    },
  });

  await logFinancialAudit({
    artistId,
    actorUserId: userId,
    entityType: "EXPENSE",
    entityId: updated.id,
    action: "UPDATE",
    summary: `Updated expense ₹${existing.amount} → ₹${updated.amount} (${updated.category})`,
  });

  return NextResponse.json({ expense: updated });
}

export async function DELETE(req: Request) {
  const auth = await requireActiveArtist(req);
  if (!auth.ok) return auth.res;
  const { artistId, userId } = auth.session;

  const body = await parseBody(req, deleteSchema);
  if (!body.ok) return body.res;

  const existing = await prisma.expense.findFirst({ where: { id: body.data.expenseId, artistId } });
  if (!existing) return jsonError("Expense not found", 404);

  await prisma.expense.delete({ where: { id: existing.id } });
  await logFinancialAudit({
    artistId,
    actorUserId: userId,
    entityType: "EXPENSE",
    entityId: existing.id,
    action: "DELETE",
    summary: `Deleted ${existing.category} expense of ₹${existing.amount}`,
  });

  return NextResponse.json({ ok: true });
}
