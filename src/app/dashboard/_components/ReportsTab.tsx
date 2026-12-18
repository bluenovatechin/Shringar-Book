"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle, ArrowDownRight, ArrowUpRight, ChevronRight, IndianRupee, Plus,
  RotateCcw, TrendingUp, Wallet,
} from "lucide-react";
import { api, errMsg, fmt, fmtDay, fmtMoney, Badge, Btn, Card, Modal, Segmented, Select } from "../_lib/ui";
import ExpenseForm from "./ExpenseForm";
import ExpensesTab from "./ExpensesTab";

export type ReportSection = "pnl" | "income" | "bookings" | "payments" | "expenses";
type IncomePeriod = "daily" | "weekly" | "monthly" | "yearly";
type PaymentFilter = "pending" | "received";

interface ReportsPayload {
  period: { year: number; month: number; monthKey: string; today: string };
  kpis: {
    totalBookings: number;
    upcomingBookings: number;
    confirmedBookings: number;
    activeConfirmedBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    rejectedBookings: number;
    enquiryBookings: number;
    totalRevenue: number;
    receivedAmount: number;
    pendingAmount: number;
    monthlyExpenses: number;
    totalExpenses: number;
    monthlyNetProfit: number;
    yearlyNetProfit: number;
    netProfit: number;
  };
  profitAndLoss: {
    formula: string;
    allTime: { receivedIncome: number; expenses: number; netProfit: number; pendingPayments: number };
    monthly: { monthKey: string; receivedIncome: number; expenses: number; netProfit: number };
    yearly: { year: number; receivedIncome: number; expenses: number; netProfit: number };
  };
  income: {
    daily: { label: string; income: number; count: number }[];
    weekly: { weekStart: string; income: number; count: number }[];
    monthly: { month: string; income: number; expense: number; netProfit: number; paymentCount: number }[];
    yearly: { year: string; income: number; expense: number; netProfit: number; paymentCount: number }[];
  };
  bookingsSummary: {
    total: number;
    confirmed: number;
    completed: number;
    cancelled: number;
    rejected: number;
    openEnquiries: number;
    upcoming: number;
    recent: {
      id: string;
      clientName: string;
      clientPhone: string;
      occasion: string | null;
      status: string;
      createdAt: string;
      nextEventDate: string | null;
      totalBill: number;
      received: number;
      pending: number;
    }[];
  };
  payments: {
    totalReceived: number;
    totalOutstanding: number;
    pendingInvoices: {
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
    }[];
    receivedList: {
      id: string;
      invoiceId: string;
      invoiceNumber: string;
      bookingId: string;
      clientName: string;
      clientPhone: string;
      occasion: string | null;
      amount: number;
      kind: string;
      method: string;
      paymentDate: string;
      receivedBy: string | null;
      reference: string | null;
      notes: string | null;
    }[];
  };
  expenses: {
    total: number;
    monthlyTotal: number;
    yearlyTotal: number;
    categories: { key: string; label: string; total: number; monthlyTotal: number }[];
  };
}

const METHODS: Record<string, string> = { UPI: "UPI", CASH: "Cash", BANK_TRANSFER: "Bank", OTHER: "Other" };
const KINDS: Record<string, string> = { ADVANCE: "Advance", PARTIAL: "Partial", FULL: "Full" };

function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

export default function ReportsTab({
  showToast,
  openBooking,
  myArtistId,
  initialSection = "pnl",
}: {
  showToast: (m: string) => void;
  openBooking: (id: string, section?: "details" | "people" | "bill" | "helpers") => void;
  myArtistId: string;
  initialSection?: ReportSection;
}) {
  const nowYear = new Date().getFullYear();
  const [year, setYear] = useState(nowYear);
  const [section, setSection] = useState<ReportSection>(initialSection);
  const [incomePeriod, setIncomePeriod] = useState<IncomePeriod>("monthly");
  const [paymentView, setPaymentView] = useState<PaymentFilter>("pending");
  const [data, setData] = useState<ReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [addingExpense, setAddingExpense] = useState(false);
  const [pickingBill, setPickingBill] = useState(false);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const r = await api<{ reports: ReportsPayload }>(`/api/reports?year=${year}`);
      if (cancelled) return;
      setLoading(false);
      if (!r.ok || !r.data?.reports) {
        const msg = errMsg(r, "Could not load reports");
        setError(msg);
        showToast(msg);
        return;
      }
      setError("");
      setData(r.data.reports);
    })();
    return () => { cancelled = true; };
  }, [year, version, showToast]);

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading reports">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-stone-200/70" />)}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-stone-200/70" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <Card className="p-6 text-center space-y-3">
        <p className="text-sm text-red-600">{error}</p>
        <Btn variant="ghost" onClick={reload}><RotateCcw className="h-4 w-4" />Try again</Btn>
      </Card>
    );
  }

  if (!data) return null;
  const { kpis, profitAndLoss: pnl, income, bookingsSummary, payments } = data;
  const years = [nowYear - 2, nowYear - 1, nowYear, nowYear + 1];

  return (
    <div className="space-y-5">
      {/* Header & year selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-900 md:hidden">Business Reports</h2>
          <p className="text-xs text-stone-500">Auto-generated from your bookings, bills, payments, and expenses.</p>
        </div>
        <div className="flex items-center gap-2">
          <Select aria-label="Report year" value={String(year)} onChange={(e) => setYear(Number(e.target.value))} className="w-28">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
          <Btn size="sm" variant="ghost" onClick={reload} aria-label="Refresh reports"><RotateCcw className="h-3.5 w-3.5" /></Btn>
        </div>
      </div>

      {/* Quick actions: the numbers above update as soon as something is added */}
      <div className="grid grid-cols-3 gap-2">
        <Btn className="min-h-14! flex-col gap-1! px-1.5! text-xs! leading-tight sm:min-h-11! sm:flex-row sm:gap-2! sm:px-3! sm:text-sm!" onClick={() => setAddingExpense(true)}>
          <Plus className="h-4 w-4 shrink-0" />Add expense
        </Btn>
        <Btn variant="ghost" className="min-h-14! flex-col gap-1! px-1.5! text-xs! leading-tight sm:min-h-11! sm:flex-row sm:gap-2! sm:px-3! sm:text-sm!" onClick={() => setPickingBill(true)}>
          <IndianRupee className="h-4 w-4 shrink-0" />Record payment
        </Btn>
        <Btn variant="ghost" className="min-h-14! flex-col gap-1! px-1.5! text-xs! leading-tight sm:min-h-11! sm:flex-row sm:gap-2! sm:px-3! sm:text-sm!" onClick={() => setSection("expenses")}>
          <Wallet className="h-4 w-4 shrink-0" />Expenses
        </Btn>
      </div>

      {addingExpense && (
        <ExpenseForm
          editing={null}
          showToast={showToast}
          onClose={() => setAddingExpense(false)}
          onSaved={() => { setAddingExpense(false); reload(); }}
        />
      )}

      {pickingBill && (
        <Modal onClose={() => setPickingBill(false)} label="Record a payment">
          <h2 className="pr-12 text-lg font-bold text-stone-900">Record a payment</h2>
          <p className="mt-1 text-sm text-stone-500">Pick the client who paid. Their bill opens, where you enter the amount.</p>
          {payments.pendingInvoices.length === 0 ? (
            <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-3 text-sm text-emerald-800">Every bill is fully paid. Nothing is pending.</p>
          ) : (
            <ul className="mt-4 divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
              {payments.pendingInvoices.map((inv) => (
                <li key={inv.invoiceId}>
                  <button
                    type="button"
                    onClick={() => { setPickingBill(false); openBooking(inv.bookingId, "bill"); }}
                    className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-stone-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-stone-900">{inv.clientName}</span>
                      <span className="block truncate text-xs text-stone-500">
                        {[inv.occasion, `Paid ${fmtMoney(inv.amountPaid)} of ${fmtMoney(inv.grandTotal)}`].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-bold text-[#6b0f2b]">{fmtMoney(inv.pendingAmount)}</span>
                      <span className="block text-[11px] text-stone-400">pending</span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {/* Section switcher */}
      <Segmented<ReportSection>
        value={section}
        onChange={setSection}
        options={[
          { key: "pnl", label: "Profit & Loss" },
          { key: "income", label: "Income" },
          { key: "bookings", label: "Bookings", count: bookingsSummary.total },
          { key: "payments", label: "Payments", count: payments.pendingInvoices.length },
          { key: "expenses", label: "Expenses" },
        ]}
      />

      {/* ── 1. PROFIT & LOSS ────────────────────────────────────────────── */}
      {section === "pnl" && (
        <div className="space-y-4">
          <Card className="border-[#6b0f2b]/20 bg-gradient-to-br from-[#6b0f2b] to-[#4a081c] p-5 text-white">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-200/90">Net Profit (All Time)</p>
                <p className="mt-1 text-3xl font-bold tracking-tight">
                  {pnl.allTime.netProfit < 0 ? `−${fmtMoney(-pnl.allTime.netProfit)}` : fmtMoney(pnl.allTime.netProfit)}
                </p>
                <p className="mt-1.5 text-xs text-amber-100/80">
                  Net Profit = Received Income ({fmtMoney(pnl.allTime.receivedIncome)}) − Expenses ({fmtMoney(pnl.allTime.expenses)})
                </p>
              </div>
              <TrendingUp className="h-8 w-8 shrink-0 text-[#c8963e]" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/15 pt-3 text-xs sm:grid-cols-3">
              <div>
                <p className="text-amber-100/70">Received Income</p>
                <p className="mt-0.5 text-base font-bold text-emerald-200">{fmtMoney(pnl.allTime.receivedIncome)}</p>
              </div>
              <div>
                <p className="text-amber-100/70">Total Expenses</p>
                <p className="mt-0.5 text-base font-bold text-rose-200">{fmtMoney(pnl.allTime.expenses)}</p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="text-amber-100/70">Pending (Excluded from Income)</p>
                <p className="mt-0.5 text-base font-bold text-amber-200">{fmtMoney(pnl.allTime.pendingPayments)}</p>
              </div>
            </div>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Monthly P&amp;L · {monthLabel(pnl.monthly.monthKey)}</p>
                <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${pnl.monthly.netProfit >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {pnl.monthly.netProfit >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                  {pnl.monthly.netProfit >= 0 ? "Profit" : "Loss"}
                </span>
              </div>
              <p className={`text-2xl font-bold ${pnl.monthly.netProfit >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                {pnl.monthly.netProfit < 0 ? `−${fmtMoney(-pnl.monthly.netProfit)}` : fmtMoney(pnl.monthly.netProfit)}
              </p>
              <dl className="grid grid-cols-2 gap-2 border-t border-stone-100 pt-2.5 text-xs">
                <div><dt className="text-stone-500">Received</dt><dd className="font-bold text-stone-900">{fmtMoney(pnl.monthly.receivedIncome)}</dd></div>
                <div><dt className="text-stone-500">Expenses</dt><dd className="font-bold text-stone-900">{fmtMoney(pnl.monthly.expenses)}</dd></div>
              </dl>
            </Card>

            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Yearly P&amp;L · {pnl.yearly.year}</p>
                <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${pnl.yearly.netProfit >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {pnl.yearly.netProfit >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                  {pnl.yearly.netProfit >= 0 ? "Profit" : "Loss"}
                </span>
              </div>
              <p className={`text-2xl font-bold ${pnl.yearly.netProfit >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                {pnl.yearly.netProfit < 0 ? `−${fmtMoney(-pnl.yearly.netProfit)}` : fmtMoney(pnl.yearly.netProfit)}
              </p>
              <dl className="grid grid-cols-2 gap-2 border-t border-stone-100 pt-2.5 text-xs">
                <div><dt className="text-stone-500">Received</dt><dd className="font-bold text-stone-900">{fmtMoney(pnl.yearly.receivedIncome)}</dd></div>
                <div><dt className="text-stone-500">Expenses</dt><dd className="font-bold text-stone-900">{fmtMoney(pnl.yearly.expenses)}</dd></div>
              </dl>
            </Card>
          </div>

          <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Only money actually received ({fmtMoney(kpis.receivedAmount)}) is counted as income. Pending bills ({fmtMoney(kpis.pendingAmount)}) appear once collected.</span>
          </p>
        </div>
      )}

      {/* ── 2. INCOME REPORTS (Daily / Weekly / Monthly / Yearly) ────────── */}
      {section === "income" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented<IncomePeriod>
              value={incomePeriod}
              onChange={setIncomePeriod}
              options={[
                { key: "daily", label: "Daily (30d)" },
                { key: "weekly", label: "Weekly (12w)" },
                { key: "monthly", label: `Monthly (${year})` },
                { key: "yearly", label: "Yearly" },
              ]}
            />
          </div>

          {incomePeriod === "daily" && (
            <Card className="divide-y divide-stone-100 overflow-hidden">
              <div className="bg-stone-50/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Daily Received Income (Last 30 Days)
              </div>
              {income.daily.filter((d) => d.income > 0).length === 0 ? (
                <p className="p-8 text-center text-sm text-stone-500">No payments received in the last 30 days.</p>
              ) : (
                [...income.daily].reverse().filter((d) => d.income > 0).map((d) => (
                  <div key={d.label} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-stone-900">{fmtDay(d.label)}</p>
                      <p className="text-xs text-stone-500">{d.count} payment{d.count === 1 ? "" : "s"}</p>
                    </div>
                    <p className="font-bold text-emerald-700">{fmtMoney(d.income)}</p>
                  </div>
                ))
              )}
            </Card>
          )}

          {incomePeriod === "weekly" && (
            <Card className="divide-y divide-stone-100 overflow-hidden">
              <div className="bg-stone-50/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Weekly Received Income (Last 12 Weeks)
              </div>
              {income.weekly.filter((w) => w.income > 0).length === 0 ? (
                <p className="p-8 text-center text-sm text-stone-500">No payments received in the last 12 weeks.</p>
              ) : (
                [...income.weekly].reverse().map((w) => (
                  <div key={w.weekStart} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-stone-900">Week of {fmtDay(w.weekStart)}</p>
                      <p className="text-xs text-stone-500">{w.count} payment{w.count === 1 ? "" : "s"}</p>
                    </div>
                    <p className={`font-bold ${w.income > 0 ? "text-emerald-700" : "text-stone-400"}`}>{fmtMoney(w.income)}</p>
                  </div>
                ))
              )}
            </Card>
          )}

          {incomePeriod === "monthly" && (
            <Card className="divide-y divide-stone-100 overflow-hidden">
              <div className="bg-stone-50/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Monthly Income, Expense &amp; Net Profit ({year})
              </div>
              {income.monthly.map((m) => (
                <div key={m.month} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900">{monthLabel(m.month)}</p>
                    <p className="text-xs text-stone-500">
                      {m.paymentCount} payment{m.paymentCount === 1 ? "" : "s"} · Exp {fmtMoney(m.expense)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-700">+{fmtMoney(m.income)}</p>
                    <p className={`text-xs font-semibold ${m.netProfit >= 0 ? "text-stone-600" : "text-red-600"}`}>
                      Net {m.netProfit < 0 ? `−${fmtMoney(-m.netProfit)}` : fmtMoney(m.netProfit)}
                    </p>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {incomePeriod === "yearly" && (
            <Card className="divide-y divide-stone-100 overflow-hidden">
              <div className="bg-stone-50/70 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-stone-500">
                Yearly Income &amp; Net Profit
              </div>
              {income.yearly.length === 0 ? (
                <p className="p-8 text-center text-sm text-stone-500">No income or expense records yet.</p>
              ) : (
                income.yearly.map((y) => (
                  <div key={y.year} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                    <div>
                      <p className="text-base font-bold text-stone-900">{y.year}</p>
                      <p className="text-xs text-stone-500">{y.paymentCount} payments · Expenses {fmtMoney(y.expense)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-emerald-700">{fmtMoney(y.income)} received</p>
                      <p className={`text-xs font-semibold ${y.netProfit >= 0 ? "text-stone-600" : "text-red-600"}`}>
                        Net {y.netProfit < 0 ? `−${fmtMoney(-y.netProfit)}` : fmtMoney(y.netProfit)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </Card>
          )}
        </div>
      )}

      {/* ── 3. BOOKINGS REPORT ──────────────────────────────────────────── */}
      {section === "bookings" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { label: "Total Bookings", val: bookingsSummary.total, cls: "text-stone-900" },
              { label: "Confirmed & Done", val: bookingsSummary.confirmed + bookingsSummary.completed, cls: "text-emerald-700" },
              { label: "Open Enquiries", val: bookingsSummary.openEnquiries, cls: "text-sky-700" },
              { label: "Cancelled / Rejected", val: bookingsSummary.cancelled + bookingsSummary.rejected, cls: "text-red-600" },
            ].map((c) => (
              <Card key={c.label} className="p-3.5">
                <p className="text-[11px] font-medium text-stone-500">{c.label}</p>
                <p className={`mt-1 text-2xl font-bold ${c.cls}`}>{c.val}</p>
              </Card>
            ))}
          </div>

          <Card className="divide-y divide-stone-100 overflow-hidden">
            <div className="flex items-center justify-between bg-stone-50/70 px-4 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">Bookings &amp; Payment Breakdown</span>
              <span className="text-xs text-stone-400">Latest {bookingsSummary.recent.length}</span>
            </div>
            {bookingsSummary.recent.length === 0 ? (
              <p className="p-8 text-center text-sm text-stone-500">No bookings yet.</p>
            ) : (
              bookingsSummary.recent.map((b) => (
                <button key={b.id} onClick={() => openBooking(b.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-stone-900">{b.clientName}</p>
                      <Badge status={b.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-stone-500">
                      {b.occasion ?? "Booking"}{b.nextEventDate ? ` · ${fmtDay(b.nextEventDate)}` : ""}
                    </p>
                    {b.totalBill > 0 && (
                      <p className="mt-1 text-xs">
                        <span className="text-stone-600">Bill {fmtMoney(b.totalBill)}</span>
                        {" · "}
                        <span className="font-semibold text-emerald-700">Paid {fmtMoney(b.received)}</span>
                        {b.pending > 0 && <span className="font-semibold text-[#6b0f2b]"> · Due {fmtMoney(b.pending)}</span>}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-stone-300" />
                </button>
              ))
            )}
          </Card>
        </div>
      )}

      {/* ── 4. PAYMENTS & OUTSTANDING REPORTS ───────────────────────────── */}
      {section === "payments" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <Card className="p-4">
              <p className="text-xs text-stone-500">Total Received</p>
              <p className="mt-1 text-xl font-bold text-emerald-700">{fmtMoney(payments.totalReceived)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-stone-500">Total Outstanding</p>
              <p className="mt-1 text-xl font-bold text-[#6b0f2b]">{fmtMoney(payments.totalOutstanding)}</p>
            </Card>
          </div>

          <Segmented<PaymentFilter>
            value={paymentView}
            onChange={setPaymentView}
            options={[
              { key: "pending", label: "Pending / Outstanding", count: payments.pendingInvoices.length },
              { key: "received", label: "Received Payments", count: payments.receivedList.length },
            ]}
          />

          {paymentView === "pending" ? (
            <Card className="divide-y divide-stone-100 overflow-hidden">
              {payments.pendingInvoices.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">All bills are settled — no pending payments!</div>
              ) : (
                payments.pendingInvoices.map((inv) => (
                  <button key={inv.invoiceId} onClick={() => openBooking(inv.bookingId, "bill")} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-stone-900">{inv.clientName}</p>
                        <Badge status={inv.status} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500">
                        {inv.invoiceNumber}{inv.occasion ? ` · ${inv.occasion}` : ""}{inv.dueDate ? ` · Due ${fmtDay(inv.dueDate)}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-stone-600">
                        Total {fmtMoney(inv.grandTotal)} · Paid {fmtMoney(inv.amountPaid)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-[#6b0f2b]">{fmtMoney(inv.pendingAmount)}</p>
                      <p className="text-[11px] text-stone-400">pending</p>
                    </div>
                  </button>
                ))
              )}
            </Card>
          ) : (
            <Card className="divide-y divide-stone-100 overflow-hidden">
              {payments.receivedList.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">No payments recorded yet.</div>
              ) : (
                payments.receivedList.map((p) => (
                  <button key={p.id} onClick={() => openBooking(p.bookingId, "bill")} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-stone-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-stone-900">{p.clientName}</p>
                      <p className="mt-0.5 truncate text-xs text-stone-500">
                        {fmt(p.paymentDate)} · {KINDS[p.kind] ?? p.kind} · {METHODS[p.method] ?? p.method}
                        {p.receivedBy ? ` · by ${p.receivedBy}` : ""}
                      </p>
                      {p.reference && <p className="truncate text-[11px] text-stone-400">Ref: {p.reference}</p>}
                    </div>
                    <p className="shrink-0 text-sm font-bold text-emerald-700">+{fmtMoney(p.amount)}</p>
                  </button>
                ))
              )}
            </Card>
          )}
        </div>
      )}

      {/* ── 5. EXPENSES: totals, categories and the full list (add, edit, delete) ── */}
      {section === "expenses" && (
        <ExpensesTab showToast={showToast} myArtistId={myArtistId} year={year} refreshKey={version} onChanged={reload} />
      )}
    </div>
  );
}
