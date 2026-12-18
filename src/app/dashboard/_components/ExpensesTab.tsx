"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, Edit3, HandHelping, Plus, Receipt, Trash2, UserRound, Wallet } from "lucide-react";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LIST, type ExpenseCategoryKey } from "@/lib/expenses";
import { api, errMsg, fmtDay, fmtMoney, Btn, Card, SearchInput, Select, type ExpenseItem } from "../_lib/ui";
import ExpenseForm from "./ExpenseForm";

interface ExpenseSummary {
  year: number;
  currentMonthKey: string;
  thisMonthTotal: number;
  thisYearTotal: number;
  allTimeTotal: number;
  monthlySummary: { month: string; total: number }[];
  byCategory: { key: ExpenseCategoryKey; label: string; total: number }[];
}

function monthName(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
}

/**
 * The expense list, shown inside Reports → Expenses (there is no separate page).
 * Reports owns the year picker and the "Add expense" button; `refreshKey`
 * changes when Reports adds one, so this list reloads.
 */
export default function ExpensesTab({
  showToast,
  onChanged,
  myArtistId,
  year,
  refreshKey = 0,
}: {
  showToast: (m: string) => void;
  /** Called after an add, edit or delete here, so Reports can refresh its totals. */
  onChanged?: () => void;
  myArtistId: string;
  year: number;
  refreshKey?: number;
}) {
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [version, setVersion] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseItem | null>(null);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const r = await api<{ expenses: ExpenseItem[]; summary: ExpenseSummary }>(`/api/expenses?year=${year}`);
      if (cancelled) return;
      setLoading(false);
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load expenses")); return; }
      setExpenses(r.data.expenses);
      setSummary(r.data.summary);
    })();
    return () => { cancelled = true; };
  }, [year, version, refreshKey, showToast]);

  function openNew() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(item: ExpenseItem) {
    setEditing(item);
    setModalOpen(true);
  }

  async function removeExpense(item: ExpenseItem) {
    if (!confirm(`Delete ${EXPENSE_CATEGORIES[item.category]?.label ?? item.category} expense of ${fmtMoney(item.amount)}?`)) return;
    const r = await api("/api/expenses", "DELETE", { expenseId: item.id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete expense")); return; }
    showToast("Expense deleted");
    if (onChanged) onChanged(); else reload();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (catFilter !== "ALL" && e.category !== catFilter) return false;
      if (!q) return true;
      const label = EXPENSE_CATEGORIES[e.category]?.label.toLowerCase() ?? "";
      return label.includes(q) || (e.description ?? "").toLowerCase().includes(q) || e.expenseDate.slice(0, 10).includes(q)
        || (e.booking?.clientName ?? "").toLowerCase().includes(q) || (e.booking?.occasion ?? "").toLowerCase().includes(q);
    });
  }, [expenses, search, catFilter]);

  const activeMonths = summary?.monthlySummary.filter((m) => m.total > 0) ?? [];

  return (
    <div className="space-y-5">
      {/* Monthly & Yearly summary cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-stone-500">This Month</p>
          <p className="mt-1 text-xl font-bold text-[#6b0f2b]">{fmtMoney(summary?.thisMonthTotal ?? 0)}</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[11px] font-medium text-stone-500">Yearly ({year})</p>
          <p className="mt-1 text-xl font-bold text-stone-900">{fmtMoney(summary?.thisYearTotal ?? 0)}</p>
        </Card>
        <Card className="col-span-2 p-3.5 sm:col-span-1">
          <p className="text-[11px] font-medium text-stone-500">All-Time Total</p>
          <p className="mt-1 text-xl font-bold text-stone-900">{fmtMoney(summary?.allTimeTotal ?? 0)}</p>
        </Card>
      </div>

      {/* Monthly Breakdown for selected year */}
      {activeMonths.length > 0 && (
        <Card className="p-4 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">Monthly Summary ({year})</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {activeMonths.map((m) => (
              <div key={m.month} className="rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2">
                <p className="text-[11px] text-stone-500">{monthName(m.month)}</p>
                <p className="text-sm font-bold text-stone-900">{fmtMoney(m.total)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Where the money went this year */}
      {summary && summary.thisYearTotal > 0 && (
        <Card className="p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">By category ({year})</p>
          <div className="space-y-2.5">
            {summary.byCategory.map((c) => {
              const pct = Math.round((c.total / summary.thisYearTotal) * 100);
              return (
                <div key={c.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-700">{c.label}</span>
                    <span className="text-stone-600">{fmtMoney(c.total)} <span className="text-stone-500">({pct}%)</span></span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-stone-100">
                    <div className="h-full rounded-full bg-[#6b0f2b]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Search & Category Filter */}
      <div className="grid gap-2 sm:grid-cols-[1fr_13rem]">
        <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search client, note, category or date" aria-label="Search expenses" />
        <Select aria-label="Filter category" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="ALL">All categories</option>
          {EXPENSE_CATEGORY_LIST.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </Select>
      </div>

      {/* Expense List */}
      {loading && expenses.length === 0 ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-stone-200/70" />)}</div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <Wallet className="mx-auto mb-3 h-10 w-10 text-stone-300" />
          <p className="font-semibold text-stone-700">{expenses.length === 0 ? "No expenses recorded yet" : "No matching expenses"}</p>
          <p className="mt-1 text-sm text-stone-500">
            {expenses.length === 0 ? "Add travel, makeup products, helper pay, or hotel costs to calculate your true Net Profit." : "Try clearing your search or category filter."}
          </p>
          {expenses.length === 0 && (
            <Btn className="mt-4" onClick={openNew}><Plus className="h-4 w-4" />Add your first expense</Btn>
          )}
        </Card>
      ) : (
        <Card className="divide-y divide-stone-100 overflow-hidden">
          {filtered.map((item) => (
            <div key={item.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#6b0f2b]/10 text-[#6b0f2b]">
                <Receipt className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-stone-900">
                  {EXPENSE_CATEGORIES[item.category]?.label ?? item.category}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                  <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" />{fmtDay(item.expenseDate)}</span>
                  {item.description && <span className="truncate">· {item.description}</span>}
                </p>
                {item.booking && (
                  <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs font-medium text-stone-600">
                    {item.booking.artistId === myArtistId
                      ? <UserRound className="h-3 w-3 shrink-0 text-[#6b0f2b]" aria-hidden />
                      : <HandHelping className="h-3 w-3 shrink-0 text-violet-700" aria-hidden />}
                    <span className="truncate">
                      For {item.booking.clientName}{item.booking.occasion ? ` · ${item.booking.occasion}` : ""}
                      {item.booking.artistId !== myArtistId && ` (helping ${item.booking.artist.displayName})`}
                    </span>
                  </p>
                )}
              </div>
              <p className="shrink-0 text-sm font-bold text-stone-900">{fmtMoney(item.amount)}</p>
              <button aria-label="Edit expense" onClick={() => openEdit(item)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-[#6b0f2b]">
                <Edit3 className="h-4 w-4" />
              </button>
              <button aria-label="Delete expense" onClick={() => void removeExpense(item)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-red-400 hover:bg-red-50 hover:text-red-600">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </Card>
      )}

      {modalOpen && (
        <ExpenseForm
          editing={editing}
          showToast={showToast}
          onClose={() => setModalOpen(false)}
          onSaved={() => { setModalOpen(false); if (onChanged) onChanged(); else reload(); }}
        />
      )}
    </div>
  );
}
