import { prisma } from "./prisma";
import { billGrandTotal, invoiceStatus, pickCurrentBill } from "./bill";
import { EXPENSE_CATEGORY_LIST, type ExpenseCategoryKey } from "./expenses";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Convert a UTC timestamp to an IST YYYY-MM-DD key. */
export function istDayKey(d: Date): string {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Convert a UTC timestamp to an IST YYYY-MM key. */
export function istMonthKey(d: Date): string {
  return istDayKey(d).slice(0, 7);
}

/** Convert a UTC timestamp to an IST YYYY key. */
export function istYearKey(d: Date): string {
  return istDayKey(d).slice(0, 4);
}

/** Monday-start week key (YYYY-MM-DD of Monday in IST). */
export function istWeekKey(d: Date): string {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const day = ist.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  const mon = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + diff));
  return mon.toISOString().slice(0, 10);
}

export function expenseDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function generateArtistReports(artistId: string, opts?: { year?: number; month?: number }) {
  const now = new Date();
  const todayIst = istDayKey(now);
  const currentYear = opts?.year ?? Number(todayIst.slice(0, 4));
  const currentMonth = opts?.month ?? Number(todayIst.slice(5, 7));
  const currentMonthKey = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;
  const currentYearKey = String(currentYear);

  const [bookings, invoices, payments, expenses] = await Promise.all([
    prisma.booking.findMany({
      where: { artistId },
      select: {
        id: true,
        clientName: true,
        clientPhone: true,
        occasion: true,
        status: true,
        createdAt: true,
        events: { select: { id: true, eventDate: true, title: true }, orderBy: { eventDate: "asc" } },
        invoices: {
          where: { status: { not: "CANCELLED" } },
          select: { id: true, grandTotal: true, amountPaid: true, balanceDue: true, status: true, createdAt: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.invoice.findMany({
      where: { artistId, status: { not: "CANCELLED" } },
      include: {
        booking: { select: { id: true, clientName: true, clientPhone: true, occasion: true, status: true } },
        payments: { orderBy: { paymentDate: "desc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.payment.findMany({
      where: { invoice: { artistId, status: { not: "CANCELLED" } } },
      include: {
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            grandTotal: true,
            booking: { select: { id: true, clientName: true, clientPhone: true, occasion: true } },
          },
        },
      },
      orderBy: { paymentDate: "desc" },
    }),
    prisma.expense.findMany({
      where: { artistId },
      orderBy: { expenseDate: "desc" },
    }),
  ]);

  // ── Booking counts ────────────────────────────────────────────────────────
  let confirmedBookings = 0;
  let completedBookings = 0;
  let cancelledBookings = 0;
  let rejectedBookings = 0;
  let enquiryBookings = 0;
  let upcomingBookings = 0;

  for (const b of bookings) {
    if (b.status === "CONFIRMED") {
      confirmedBookings++;
      const hasUpcoming = b.events.length === 0 || b.events.some((e) => e.eventDate.toISOString().slice(0, 10) >= todayIst);
      if (hasUpcoming) upcomingBookings++;
    } else if (b.status === "COMPLETED") {
      completedBookings++;
    } else if (b.status === "CANCELLED") {
      cancelledBookings++;
    } else if (b.status === "REJECTED") {
      rejectedBookings++;
    } else {
      enquiryBookings++;
    }
  }

  // ── Invoice / Billing totals (one live bill per booking) ──────────────────
  const liveBillsByBooking = new Map<string, (typeof invoices)[number]>();
  const invoiceById = new Map(invoices.map((i) => [i.id, i]));
  for (const b of bookings) {
    const picked = pickCurrentBill(b.invoices);
    if (picked) {
      const full = invoiceById.get(picked.id);
      if (full) liveBillsByBooking.set(b.id, full);
    }
  }

  let totalRevenue = 0;
  let totalOutstanding = 0;
  const pendingInvoices: {
    invoiceId: string;
    bookingId: string;
    invoiceNumber: string;
    clientName: string;
    clientPhone: string;
    occasion: string | null;
    grandTotal: number;
    amountPaid: number;
    pendingAmount: number;
    status: string;
    dueDate: string | null;
  }[] = [];

  // Count only each booking's current bill. Older bookings can have more than one
  // bill, and adding them all would show revenue and pending money twice.
  for (const inv of liveBillsByBooking.values()) {
    const grandTotal = billGrandTotal(inv.subtotal, inv.discount, inv.travelFee, inv.adjustment);
    const pending = Math.max(0, grandTotal - inv.amountPaid);
    totalRevenue += grandTotal;
    totalOutstanding += pending;
    if (pending > 0) {
      pendingInvoices.push({
        invoiceId: inv.id,
        bookingId: inv.booking.id,
        invoiceNumber: inv.invoiceNumber,
        clientName: inv.booking.clientName,
        clientPhone: inv.booking.clientPhone,
        occasion: inv.booking.occasion,
        grandTotal,
        amountPaid: inv.amountPaid,
        pendingAmount: pending,
        status: invoiceStatus(grandTotal, inv.amountPaid, inv.finalizedAt !== null, inv.dueDate, now),
        dueDate: inv.dueDate ? inv.dueDate.toISOString().slice(0, 10) : null,
      });
    }
  }

  // ── Received Payments (Cash basis for P&L & Income reports) ───────────────
  const receivedAmount = payments.reduce((s, p) => s + p.amount, 0);

  // Daily (last 30 IST days)
  const dailyMap = new Map<string, { label: string; income: number; count: number }>();
  for (let i = 29; i >= 0; i--) {
    const k = istDayKey(new Date(now.getTime() - i * DAY_MS));
    dailyMap.set(k, { label: k, income: 0, count: 0 });
  }
  // Weekly (last 12 weeks)
  const weeklyMap = new Map<string, { weekStart: string; income: number; count: number }>();
  for (let i = 11; i >= 0; i--) {
    const k = istWeekKey(new Date(now.getTime() - i * 7 * DAY_MS));
    if (!weeklyMap.has(k)) weeklyMap.set(k, { weekStart: k, income: 0, count: 0 });
  }
  // Monthly (12 months of selected year + any historical)
  const monthlyIncomeMap = new Map<string, { month: string; income: number; expense: number; netProfit: number; paymentCount: number }>();
  for (let m = 1; m <= 12; m++) {
    const mk = `${currentYear}-${String(m).padStart(2, "0")}`;
    monthlyIncomeMap.set(mk, { month: mk, income: 0, expense: 0, netProfit: 0, paymentCount: 0 });
  }
  const yearlyMap = new Map<string, { year: string; income: number; expense: number; netProfit: number; paymentCount: number }>();

  for (const p of payments) {
    const dKey = istDayKey(p.paymentDate);
    const wKey = istWeekKey(p.paymentDate);
    const mKey = istMonthKey(p.paymentDate);
    const yKey = istYearKey(p.paymentDate);

    const dRow = dailyMap.get(dKey);
    if (dRow) {
      dRow.income += p.amount;
      dRow.count += 1;
    }
    const wRow = weeklyMap.get(wKey);
    if (wRow) {
      wRow.income += p.amount;
      wRow.count += 1;
    }
    if (mKey.startsWith(currentYearKey)) {
      const mRow = monthlyIncomeMap.get(mKey);
      if (mRow) {
        mRow.income += p.amount;
        mRow.paymentCount += 1;
      }
    }
    const yRow = yearlyMap.get(yKey) ?? { year: yKey, income: 0, expense: 0, netProfit: 0, paymentCount: 0 };
    yRow.income += p.amount;
    yRow.paymentCount += 1;
    yearlyMap.set(yKey, yRow);
  }

  // ── Expenses ──────────────────────────────────────────────────────────────
  let totalExpenses = 0;
  let monthlyExpenses = 0;
  let yearlyExpenses = 0;
  const byCategory: Record<ExpenseCategoryKey, number> = {
    TRAVEL: 0,
    PRODUCTS_COSMETICS: 0,
    STAFF_HELPER: 0,
    HOTEL_ACCOMMODATION: 0,
    OTHER: 0,
  };
  const monthlyCategory: Record<ExpenseCategoryKey, number> = {
    TRAVEL: 0,
    PRODUCTS_COSMETICS: 0,
    STAFF_HELPER: 0,
    HOTEL_ACCOMMODATION: 0,
    OTHER: 0,
  };

  for (const e of expenses) {
    const eKey = expenseDayKey(e.expenseDate);
    const mKey = eKey.slice(0, 7);
    const yKey = eKey.slice(0, 4);
    const cat = e.category as ExpenseCategoryKey;

    totalExpenses += e.amount;
    if (byCategory[cat] !== undefined) byCategory[cat] += e.amount;
    if (mKey === currentMonthKey) {
      monthlyExpenses += e.amount;
      if (monthlyCategory[cat] !== undefined) monthlyCategory[cat] += e.amount;
    }
    if (yKey === currentYearKey) yearlyExpenses += e.amount;

    if (mKey.startsWith(currentYearKey)) {
      const mRow = monthlyIncomeMap.get(mKey);
      if (mRow) mRow.expense += e.amount;
    }
    const yRow = yearlyMap.get(yKey) ?? { year: yKey, income: 0, expense: 0, netProfit: 0, paymentCount: 0 };
    yRow.expense += e.amount;
    yearlyMap.set(yKey, yRow);
  }

  for (const row of monthlyIncomeMap.values()) row.netProfit = row.income - row.expense;
  for (const row of yearlyMap.values()) row.netProfit = row.income - row.expense;

  const thisMonthIncome = monthlyIncomeMap.get(currentMonthKey)?.income ?? 0;
  const thisYearIncome = yearlyMap.get(currentYearKey)?.income ?? 0;

  return {
    period: {
      year: currentYear,
      month: currentMonth,
      monthKey: currentMonthKey,
      today: todayIst,
    },
    kpis: {
      totalBookings: bookings.length,
      upcomingBookings,
      confirmedBookings: confirmedBookings + completedBookings,
      activeConfirmedBookings: confirmedBookings,
      completedBookings,
      cancelledBookings,
      rejectedBookings,
      enquiryBookings,
      totalRevenue,
      receivedAmount,
      pendingAmount: totalOutstanding,
      monthlyExpenses,
      totalExpenses,
      monthlyNetProfit: thisMonthIncome - monthlyExpenses,
      yearlyNetProfit: thisYearIncome - yearlyExpenses,
      netProfit: receivedAmount - totalExpenses,
    },
    profitAndLoss: {
      formula: "Net Profit = Total Received Income - Total Business Expenses",
      allTime: {
        receivedIncome: receivedAmount,
        expenses: totalExpenses,
        netProfit: receivedAmount - totalExpenses,
        pendingPayments: totalOutstanding,
      },
      monthly: {
        monthKey: currentMonthKey,
        receivedIncome: thisMonthIncome,
        expenses: monthlyExpenses,
        netProfit: thisMonthIncome - monthlyExpenses,
      },
      yearly: {
        year: currentYear,
        receivedIncome: thisYearIncome,
        expenses: yearlyExpenses,
        netProfit: thisYearIncome - yearlyExpenses,
      },
    },
    income: {
      daily: [...dailyMap.values()],
      weekly: [...weeklyMap.values()],
      monthly: [...monthlyIncomeMap.values()],
      yearly: [...yearlyMap.values()].sort((a, b) => b.year.localeCompare(a.year)),
    },
    bookingsSummary: {
      total: bookings.length,
      confirmed: confirmedBookings,
      completed: completedBookings,
      cancelled: cancelledBookings,
      rejected: rejectedBookings,
      openEnquiries: enquiryBookings,
      upcoming: upcomingBookings,
      recent: bookings.slice(0, 50).map((b) => {
        const bill = liveBillsByBooking.get(b.id);
        return {
          id: b.id,
          clientName: b.clientName,
          clientPhone: b.clientPhone,
          occasion: b.occasion,
          status: b.status,
          createdAt: b.createdAt.toISOString(),
          nextEventDate: b.events[0]?.eventDate.toISOString().slice(0, 10) ?? null,
          totalBill: bill ? billGrandTotal(bill.subtotal, bill.discount, bill.travelFee, bill.adjustment) : 0,
          received: bill?.amountPaid ?? 0,
          pending: bill ? Math.max(0, billGrandTotal(bill.subtotal, bill.discount, bill.travelFee, bill.adjustment) - bill.amountPaid) : 0,
        };
      }),
    },
    payments: {
      totalReceived: receivedAmount,
      totalOutstanding,
      pendingInvoices,
      receivedList: payments.slice(0, 100).map((p) => ({
        id: p.id,
        invoiceId: p.invoice.id,
        invoiceNumber: p.invoice.invoiceNumber,
        bookingId: p.invoice.booking.id,
        clientName: p.invoice.booking.clientName,
        clientPhone: p.invoice.booking.clientPhone,
        occasion: p.invoice.booking.occasion,
        amount: p.amount,
        kind: p.kind,
        method: p.method,
        paymentDate: p.paymentDate.toISOString(),
        receivedBy: p.receivedBy,
        reference: p.reference,
        notes: p.notes,
      })),
    },
    expenses: {
      total: totalExpenses,
      monthlyTotal: monthlyExpenses,
      yearlyTotal: yearlyExpenses,
      categories: EXPENSE_CATEGORY_LIST.map((c) => ({
        key: c.key,
        label: c.label,
        total: byCategory[c.key],
        monthlyTotal: monthlyCategory[c.key],
      })),
    },
  };
}
