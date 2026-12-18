"use client";

import { useEffect, useMemo, useState } from "react";
import { HandHelping, Search, UserRound, X } from "lucide-react";
import { EXPENSE_CATEGORY_LIST, type ExpenseCategoryKey } from "@/lib/expenses";
import {
  api, errMsg, fmtDay, labelCls, todayKey, useUnsavedGuard, Btn, Input, Modal, Select, Textarea,
  type ExpenseClientOption, type ExpenseItem,
} from "../_lib/ui";

/** One line describing which client an expense was for. */
export function expenseClientLabel(o: { clientName: string; occasion: string | null; helpingFor?: string | null }) {
  const base = o.occasion ? `${o.clientName} · ${o.occasion}` : o.clientName;
  return o.helpingFor ? `${base} (helping ${o.helpingFor})` : base;
}

/**
 * Add / edit an expense. Used on the Expenses page and from Reports.
 * The client is optional: the artist's own bookings and the jobs they helped on are offered.
 */
export default function ExpenseForm({
  editing, onClose, onSaved, showToast,
}: {
  editing: ExpenseItem | null;
  onClose: () => void;
  onSaved: () => void;
  showToast: (m: string) => void;
}) {
  const [form, setForm] = useState<{ category: ExpenseCategoryKey; amount: string; expenseDate: string; description: string; bookingId: string }>(() => editing
    ? { category: editing.category, amount: String(editing.amount), expenseDate: editing.expenseDate.slice(0, 10), description: editing.description ?? "", bookingId: editing.bookingId ?? "" }
    : { category: "PRODUCTS_COSMETICS", amount: "", expenseDate: todayKey(), description: "", bookingId: "" });
  const [saving, setSaving] = useState(false);
  const [options, setOptions] = useState<ExpenseClientOption[] | null>(null);
  const [query, setQuery] = useState("");

  useUnsavedGuard(form.amount !== (editing ? String(editing.amount) : "") || form.description.trim() !== (editing?.description ?? ""));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ clientOptions: ExpenseClientOption[] }>("/api/expenses?only=clients");
      if (!cancelled) setOptions(r.ok && r.data ? r.data.clientOptions : []);
    })();
    return () => { cancelled = true; };
  }, []);

  // The linked client, even if it is older than the choices loaded.
  const selected: ExpenseClientOption | null = useMemo(() => {
    if (!form.bookingId) return null;
    const hit = options?.find((o) => o.bookingId === form.bookingId);
    if (hit) return hit;
    if (editing?.booking && editing.booking.id === form.bookingId) {
      return { bookingId: editing.booking.id, clientName: editing.booking.clientName, occasion: editing.booking.occasion, firstDate: null, helpingFor: null };
    }
    return null;
  }, [form.bookingId, options, editing]);

  const q = query.trim().toLowerCase();
  // Nothing is listed until the artist types: a long list of every client is noise.
  const matches = !q ? [] : (options ?? []).filter((o) => o.clientName.toLowerCase().includes(q) || (o.occasion ?? "").toLowerCase().includes(q) || (o.helpingFor ?? "").toLowerCase().includes(q)).slice(0, 6);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const amount = Math.round(Number(form.amount));
    if (!amount || amount <= 0) { showToast("Enter a valid expense amount"); return; }
    if (!form.expenseDate) { showToast("Pick an expense date"); return; }
    setSaving(true);
    const payload = {
      category: form.category,
      amount,
      expenseDate: form.expenseDate,
      description: form.description.trim() || null,
      bookingId: form.bookingId || null,
    };
    const r = editing
      ? await api("/api/expenses", "PATCH", { expenseId: editing.id, ...payload })
      : await api("/api/expenses", "POST", payload);
    setSaving(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save expense")); return; }
    showToast(editing ? "Expense updated" : "Expense added");
    onSaved();
  }

  return (
    <Modal onClose={onClose} label={editing ? "Edit expense" : "Add expense"}>
      <form onSubmit={save} className="space-y-4">
        <h2 className="pr-12 text-lg font-bold text-stone-900">{editing ? "Edit expense" : "Add new expense"}</h2>
        <Select label="Expense category *" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as ExpenseCategoryKey }))}>
          {EXPENSE_CATEGORY_LIST.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Amount (₹) *" type="number" inputMode="numeric" min={1} required autoFocus value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} />
          <Input label="Date *" type="date" required value={form.expenseDate} onChange={(e) => setForm((p) => ({ ...p, expenseDate: e.target.value }))} />
        </div>

        {/* Which client was this for? (optional) */}
        <div className="space-y-1.5">
          <span className={labelCls}>Which client was this for? (optional)</span>
          {selected || form.bookingId ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#6b0f2b]/25 bg-[#6b0f2b]/5 py-1.5 pl-3 pr-1.5">
              {selected?.helpingFor ? <HandHelping className="h-4 w-4 shrink-0 text-violet-700" aria-hidden /> : <UserRound className="h-4 w-4 shrink-0 text-[#6b0f2b]" aria-hidden />}
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-800">
                {selected ? expenseClientLabel(selected) : "Linked client"}
              </span>
              <button type="button" onClick={() => setForm((p) => ({ ...p, bookingId: "" }))} aria-label="Remove client from this expense"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-white hover:text-red-600">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" aria-hidden />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search your clients and helper jobs"
                  placeholder={options === null ? "Loading clients…" : "Search client name or occasion"}
                  className="w-full rounded-md border border-stone-300 bg-white py-2.5 pl-9 pr-3 text-base text-stone-900 placeholder:text-stone-500 outline-none focus:border-b-[#6b0f2b] sm:text-sm" />
              </div>
              {options !== null && (
                options.length === 0 ? (
                  <p className="text-xs text-stone-500">No clients yet. You can still save this as a general business expense.</p>
                ) : !q ? (
                  <p className="text-xs text-stone-500">Type a client&apos;s name to link this cost to them, or leave it empty for a general business expense.</p>
                ) : matches.length === 0 ? (
                  <p className="text-xs text-stone-500">No client matches &ldquo;{query}&rdquo;.</p>
                ) : (
                  <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
                    {matches.map((o) => (
                      <li key={o.bookingId}>
                        <button type="button" onClick={() => { setForm((p) => ({ ...p, bookingId: o.bookingId })); setQuery(""); }}
                          className="flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-stone-50">
                          {o.helpingFor ? <HandHelping className="h-4 w-4 shrink-0 text-violet-700" aria-hidden /> : <UserRound className="h-4 w-4 shrink-0 text-stone-500" aria-hidden />}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-stone-800">{o.clientName}</span>
                            <span className="block truncate text-xs text-stone-500">
                              {[o.occasion, o.firstDate && fmtDay(o.firstDate), o.helpingFor && `Helper job for ${o.helpingFor}`].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              )}
            </div>
          )}
        </div>

        <Textarea label="Description (optional)" rows={2} maxLength={500} placeholder="e.g. MAC foundation, cab to venue, helper Riya…" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
        <div className="grid grid-cols-2 gap-2">
          <Btn type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add expense"}</Btn>
          <Btn type="button" variant="ghost" onClick={onClose}>Cancel</Btn>
        </div>
      </form>
    </Modal>
  );
}
