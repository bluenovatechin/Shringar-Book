"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Edit3, FileText, IndianRupee, Lock, MessageCircle, Printer, RotateCcw, Trash2, Unlock, Users } from "lucide-react";
import { billDay, billGrandTotal, groupBillLines, lineLabel, paymentDetailLines, pickCurrentBill, type BillLine } from "@/lib/bill";
import {
  api, errMsg, fmtDay, fmtMoney, todayKey, Badge, Btn, Input, Segmented, Select, Textarea,
  type InvoicePayment, type InvoiceRecord, type RecordItem,
} from "../_lib/ui";

/**
 * The booking's bill, in one place (replaces the old Quote and Payments tabs).
 *
 * - Built from the approved people & services, grouped by event date and event.
 *   While the bill is open it follows the People list automatically.
 * - The artist sees who made each person ready and what is still remaining;
 *   the client's copy (print, WhatsApp) shows only the main artist's name and
 *   "Paid so far", never a due amount.
 * - Travel, discount and an adjustment for whatever was agreed by conversation.
 * - Payments with mode and who received them; "Mark as final" locks the bill.
 */

export interface BillArtist {
  displayName: string;
  profileImage: string | null;
  city: string | null;
  state: string | null;
  phone: string;
  upiId?: string | null;
  bankDetails?: string | null;
}

interface Props {
  bookingId: string;
  /** Confirmed bookings get their bill made automatically. */
  confirmed: boolean;
  client: { name: string; phone: string; occasion: string | null; city: string | null; address: string | null };
  artist: BillArtist;
  /** Helpers on this booking, for "received by". */
  helperNames: string[];
  showToast: (m: string) => void;
  /** Refresh the dashboard lists (totals on Home and Clients). */
  onChanged: () => void;
  onGoPeople: () => void;
  onPaymentReminder: () => void;
  onEditPaymentDetails?: () => void;
}

const METHODS: Record<string, string> = { UPI: "UPI", CASH: "Cash", BANK_TRANSFER: "Bank Transfer", OTHER: "Other" };
const KINDS: Record<string, string> = { ADVANCE: "Advance", PARTIAL: "Partial", FULL: "Full" };

/** Approved, priced rows in the order the bill uses: the same rule as the API. */
function billableFrom(records: RecordItem[]): BillLine[] {
  return records
    .filter((r) => r.approvalStatus === "APPROVED" && r.actualAmount > 0)
    .map((r) => ({
      serviceName: r.serviceName || "Make-ready",
      participant: r.participant,
      quantity: r.quantity,
      unitPrice: r.actualAmount,
      totalPrice: r.actualAmount * r.quantity,
      eventTitle: r.event?.title ?? null,
      eventDate: r.event?.eventDate ?? null,
      artistName: r.artist.displayName,
    }));
}

/** Same items? (order-independent) — decides whether an open bill needs a refresh. */
function signature(lines: BillLine[]) {
  return lines
    .map((l) => [l.eventTitle ?? "", String(l.eventDate ?? "").slice(0, 10), l.participant ?? "", l.serviceName, l.quantity, l.unitPrice, l.artistName ?? ""].join("|"))
    .sort()
    .join("\n");
}

export default function BillSection({ bookingId, confirmed, client, artist, helperNames, showToast, onChanged, onGoPeople, onPaymentReminder, onEditPaymentDetails }: Props) {
  const [invoice, setInvoice] = useState<InvoiceRecord | null>(null);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [charges, setCharges] = useState<{ travel: string; discount: string; adjDir: "less" | "more"; adj: string; adjNote: string; notes: string; dueDate: string } | null>(null);
  const [pay, setPay] = useState<{ id?: string; amount: string; kind: "ADVANCE" | "PARTIAL" | "FULL"; method: string; date: string; receivedBy: string; reference: string; notes: string } | null>(null);
  /** When set: the time Print was pressed (the bill date for an open bill). */
  const [printing, setPrinting] = useState<number | null>(null);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [inv, rec] = await Promise.all([
        api<{ invoices: InvoiceRecord[] }>(`/api/invoices?bookingId=${encodeURIComponent(bookingId)}`),
        api<{ records: RecordItem[] }>(`/api/service-records?bookingId=${encodeURIComponent(bookingId)}`),
      ]);
      if (cancelled) return;
      if (!inv.ok || !rec.ok) { setLoadError(errMsg(!inv.ok ? inv : rec, "Could not load the bill")); setLoading(false); return; }
      const recs = rec.data?.records ?? [];
      let current = pickCurrentBill(inv.data?.invoices ?? []);
      // A confirmed booking always has its bill (older bookings get it on first open).
      if (!current && confirmed && billableFrom(recs).length > 0) {
        const c = await api<{ invoice: InvoiceRecord }>("/api/invoices", "POST", { bookingId });
        if (cancelled) return;
        if (c.ok && c.data?.invoice) { current = c.data.invoice; onChanged(); }
      }
      // An open bill follows the People list.
      if (current && !current.finalizedAt && signature(current.items) !== signature(billableFrom(recs))) {
        const s = await api<{ invoice: InvoiceRecord }>("/api/invoices", "POST", { action: "SYNC", invoiceId: current.id });
        if (cancelled) return;
        if (s.ok && s.data?.invoice) { current = s.data.invoice; onChanged(); }
      }
      setLoadError("");
      setRecords(recs);
      setInvoice(current);
      setLoading(false);
    })();
    return () => { cancelled = true; };
    // onChanged is a stable dashboard callback; re-running on its identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, confirmed, version]);

  // Print: render the bill into #print-root, print, then remove it.
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener("afterprint", done);
    const t = window.setTimeout(() => window.print(), 50);
    return () => { window.clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [printing]);

  const preview = useMemo(() => billableFrom(records), [records]);
  const pending = records.filter((r) => r.approvalStatus === "PENDING").length;
  const unpriced = records.filter((r) => r.approvalStatus === "APPROVED" && r.serviceName && r.actualAmount === 0).length;
  const final = !!invoice?.finalizedAt;
  const receivers = useMemo(() => [...new Set([artist.displayName, ...helperNames])], [artist.displayName, helperNames]);
  const payLines = paymentDetailLines(artist);

  async function act(body: Record<string, unknown>, okMsg?: string) {
    setBusy(true);
    const r = await api<{ invoice: InvoiceRecord }>("/api/invoices", "POST", body);
    setBusy(false);
    if (!r.ok || !r.data?.invoice) { showToast(errMsg(r, "Could not save")); return false; }
    setInvoice(r.data.invoice.status === "CANCELLED" ? null : r.data.invoice);
    if (okMsg) showToast(okMsg);
    onChanged();
    return true;
  }

  async function createBill() {
    if (await act({ bookingId }, "Bill created")) reload();
  }

  async function saveCharges() {
    if (!invoice || !charges) return;
    const n = (v: string) => Math.max(0, Math.round(Number(v) || 0));
    const adj = n(charges.adj) * (charges.adjDir === "less" ? -1 : 1);
    if (await act({
      action: "UPDATE", invoiceId: invoice.id,
      travelFee: n(charges.travel), discount: n(charges.discount),
      adjustment: adj, adjustmentNote: adj ? charges.adjNote.trim() || null : null,
      notes: charges.notes.trim() || null, dueDate: charges.dueDate || null,
    }, "Bill updated")) setCharges(null);
  }

  async function savePayment() {
    if (!invoice || !pay) return;
    const amount = Math.round(Number(pay.amount));
    if (!amount || amount <= 0) { showToast("Enter the amount received"); return; }
    const payload = {
      amount,
      kind: pay.kind,
      method: pay.method,
      paymentDate: pay.date,
      receivedBy: pay.receivedBy || null,
      reference: pay.reference.trim() || null,
      notes: pay.notes.trim() || null,
    };
    const ok = pay.id
      ? await act({ action: "EDIT_PAYMENT", invoiceId: invoice.id, paymentId: pay.id, payment: payload }, "Payment updated")
      : await act({ action: "RECORD_PAYMENT", invoiceId: invoice.id, payment: payload }, `${fmtMoney(amount)} received`);
    if (ok) setPay(null);
  }

  function startEditPayment(p: InvoicePayment) {
    setPay({
      id: p.id,
      amount: String(p.amount),
      kind: (p.kind as "ADVANCE" | "PARTIAL" | "FULL") ?? "PARTIAL",
      method: p.method,
      date: p.paymentDate.slice(0, 10),
      receivedBy: p.receivedBy ?? artist.displayName,
      reference: p.reference ?? "",
      notes: p.notes ?? "",
    });
  }

  async function sendWhatsApp() {
    if (!invoice) return;
    const r = await api<{ url: string }>("/api/invoices", "POST", { action: "WHATSAPP", invoiceId: invoice.id });
    if (r.ok && r.data?.url) window.open(r.data.url, "_blank", "noopener");
    else showToast(errMsg(r, "Could not build the bill message"));
  }

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading bill">
        <div className="h-24 animate-pulse rounded-2xl bg-stone-200/70" />
        <div className="h-40 animate-pulse rounded-2xl bg-stone-100" />
      </div>
    );
  }
  if (loadError) return <p className="text-sm text-red-600">{loadError}</p>;

  const notes = (
    <>
      {pending > 0 && (
        <button onClick={onGoPeople} className="flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900">
          <Users className="h-4 w-4 shrink-0" /><span className="flex-1">{pending} {pending === 1 ? "entry is" : "entries are"} waiting for your approval in People. Approved entries join the bill.</span>
        </button>
      )}
      {unpriced > 0 && (
        <button onClick={onGoPeople} className="flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900">
          <IndianRupee className="h-4 w-4 shrink-0" /><span className="flex-1">{unpriced} approved {unpriced === 1 ? "service has" : "services have"} no price yet. Set the price in People.</span>
        </button>
      )}
    </>
  );

  // ── No bill yet: preview from People ─────────────────────────────────────
  if (!invoice) {
    const total = preview.reduce((s, l) => s + l.totalPrice, 0);
    return (
      <div className="space-y-3">
        {notes}
        {preview.length === 0 ? (
          <button onClick={onGoPeople} className="flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-stone-300 p-6 text-center hover:bg-white">
            <FileText className="h-7 w-7 text-[#6b0f2b]" />
            <span className="text-sm font-semibold text-stone-800">Nothing to bill yet</span>
            <span className="text-xs text-stone-500">Add the people you made ready, with their services, in People. The bill is made from them.</span>
          </button>
        ) : (
          <>
            <BillLines lines={preview} showWho />
            <div className="flex items-center justify-between rounded-xl bg-[#6b0f2b]/5 px-3 py-2.5">
              <span className="text-sm text-stone-600">Services total</span>
              <span className="text-lg font-bold text-stone-900">{fmtMoney(total)}</span>
            </div>
            <Btn className="w-full" disabled={busy} onClick={createBill}><FileText className="h-4 w-4" />{busy ? "Creating…" : "Create bill now"}</Btn>
            <p className="text-center text-xs text-stone-500">The bill is made automatically when you confirm the booking. Create it now if you want to record an advance first.</p>
          </>
        )}
      </div>
    );
  }

  const remaining = Math.max(0, invoice.grandTotal - invoice.amountPaid);
  const settled = invoice.amountPaid >= invoice.grandTotal && invoice.grandTotal > 0;

  return (
    <div className="space-y-3">
      {/* Summary */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-stone-500">Bill {invoice.invoiceNumber}{invoice.dueDate ? ` · Due ${fmtDay(invoice.dueDate)}` : ""}</p>
            <p className="text-2xl font-bold text-stone-900">{fmtMoney(invoice.grandTotal)}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Badge status={invoice.status} />
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${final ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
              {final ? <><Lock className="h-3 w-3" />Final</> : "Open"}
            </span>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          <div className="rounded-xl bg-emerald-50 px-3 py-2">
            <p className="text-[11px] text-emerald-800">Paid so far</p>
            <p className="text-base font-bold text-emerald-800">{fmtMoney(invoice.amountPaid)}</p>
          </div>
          <div className="rounded-xl bg-stone-50 px-3 py-2">
            <p className="text-[11px] text-stone-500">Remaining <span className="text-stone-500">(only you see this)</span></p>
            <p className="text-base font-bold text-stone-900">{settled ? "Settled" : fmtMoney(remaining)}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
          <Btn variant="gold" onClick={sendWhatsApp}><MessageCircle className="h-4 w-4" />Send on WhatsApp</Btn>
          <Btn variant="ghost" onClick={() => setPrinting(Date.now())}><Printer className="h-4 w-4" />Print / PDF</Btn>
        </div>
        {payLines.length === 0 && (
          <p className="mt-2 text-xs text-stone-500">
            Add your UPI ID or bank details in Profile so they print on the bill.
            {onEditPaymentDetails && <> <button onClick={onEditPaymentDetails} className="font-semibold text-[#6b0f2b] underline-offset-2 hover:underline">Add now</button></>}
          </p>
        )}
      </section>

      {notes}
      {final && (
        <p className="rounded-xl bg-stone-100 px-3 py-2 text-xs text-stone-600">This is the final bill. People added later don&apos;t change it. Reopen it to make changes.</p>
      )}

      {/* Items */}
      <BillLines lines={invoice.items} showWho />

      {/* Charges */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4">
        {charges ? (
          <div className="space-y-3">
            <p className="text-sm font-bold text-stone-900">Travel, discount and adjustment</p>
            <div className="grid grid-cols-2 gap-2">
              <Input label="Travel ₹" type="number" inputMode="numeric" min={0} value={charges.travel} onChange={(e) => setCharges((c) => c && { ...c, travel: e.target.value })} />
              <Input label="Discount ₹" type="number" inputMode="numeric" min={0} value={charges.discount} onChange={(e) => setCharges((c) => c && { ...c, discount: e.target.value })} />
            </div>
            <div className="space-y-2 rounded-xl bg-stone-50 p-3">
              <p className="text-xs font-semibold text-stone-700">Adjustment <span className="font-normal text-stone-500">· for an amount you agreed with the client</span></p>
              <Segmented value={charges.adjDir} onChange={(v) => setCharges((c) => c && { ...c, adjDir: v })}
                options={[{ key: "less", label: "Reduce bill" }, { key: "more", label: "Add to bill" }]} />
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                <Input label="Amount ₹" type="number" inputMode="numeric" min={0} value={charges.adj} onChange={(e) => setCharges((c) => c && { ...c, adj: e.target.value })} />
                <Input label="Reason (shows on bill)" value={charges.adjNote} maxLength={200} placeholder="e.g. Settled as discussed" onChange={(e) => setCharges((c) => c && { ...c, adjNote: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input label="Payment due date (optional)" type="date" value={charges.dueDate} onChange={(e) => setCharges((c) => c && { ...c, dueDate: e.target.value })} />
            </div>
            <Textarea label="Note on the bill (optional)" rows={2} maxLength={1000} value={charges.notes} onChange={(e) => setCharges((c) => c && { ...c, notes: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Btn disabled={busy} onClick={saveCharges}>{busy ? "Saving…" : "Save"}</Btn>
              <Btn variant="ghost" onClick={() => setCharges(null)}>Cancel</Btn>
            </div>
          </div>
        ) : (
          <>
            <Totals invoice={invoice} />
            {!final && (
              <button
                onClick={() => setCharges({
                  travel: invoice.travelFee ? String(invoice.travelFee) : "", discount: invoice.discount ? String(invoice.discount) : "",
                  adjDir: invoice.adjustment > 0 ? "more" : "less", adj: invoice.adjustment ? String(Math.abs(invoice.adjustment)) : "",
                  adjNote: invoice.adjustmentNote ?? "", notes: invoice.notes ?? "",
                  dueDate: invoice.dueDate ? invoice.dueDate.slice(0, 10) : "",
                })}
                className="mt-2 min-h-9 text-sm font-semibold text-[#6b0f2b]">
                Edit travel, discount or due date
              </button>
            )}
          </>
        )}
      </section>

      {/* Payments */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-stone-900">Payments</p>
          {!pay && !settled && (
            <button onClick={onPaymentReminder} className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-emerald-700"><Bell className="h-3.5 w-3.5" />Payment reminder</button>
          )}
        </div>
        {invoice.payments.length === 0 && !pay && <p className="text-sm text-stone-500">No payments recorded yet.</p>}
        {invoice.payments.length > 0 && (
          <ul className="space-y-1.5">
            {invoice.payments.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-emerald-800">
                    {fmtMoney(p.amount)}{" "}
                    <span className="font-normal text-stone-600">
                      · {KINDS[p.kind ?? "PARTIAL"] ?? "Partial"} · {METHODS[p.method] ?? p.method}
                    </span>
                  </p>
                  <p className="truncate text-xs text-stone-500">{fmtDay(p.paymentDate)}{p.receivedBy ? ` · received by ${p.receivedBy}` : ""}{p.reference ? ` · ${p.reference}` : ""}</p>
                  {p.notes && <p className="truncate text-[11px] text-stone-500">{p.notes}</p>}
                </div>
                {!final && (
                  <div className="flex shrink-0 items-center">
                    <button aria-label="Edit payment" disabled={busy} onClick={() => startEditPayment(p)}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 hover:bg-white hover:text-[#6b0f2b]"><Edit3 className="h-4 w-4" /></button>
                    <button aria-label="Remove payment" disabled={busy}
                      onClick={() => { if (confirm(`Remove the payment of ${fmtMoney(p.amount)}?`)) void act({ action: "DELETE_PAYMENT", invoiceId: invoice.id, paymentId: p.id }, "Payment removed"); }}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 hover:bg-red-50 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {pay ? (
          <div className="space-y-3 rounded-xl bg-stone-50 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-stone-700">{pay.id ? "Edit payment" : "Record payment"}</p>
              {!pay.id && remaining > 0 && (
                <button type="button" onClick={() => setPay((p) => p && { ...p, kind: "FULL", amount: String(remaining) })}
                  className="text-xs font-semibold text-[#6b0f2b] hover:underline">
                  Fill full pending ({fmtMoney(remaining)})
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select label="Payment type" value={pay.kind} onChange={(e) => {
                const k = e.target.value as "ADVANCE" | "PARTIAL" | "FULL";
                setPay((p) => p && { ...p, kind: k, ...(k === "FULL" && !p.id && remaining > 0 ? { amount: String(remaining) } : {}) });
              }}>
                <option value="ADVANCE">Advance</option>
                <option value="PARTIAL">Partial</option>
                <option value="FULL">Full</option>
              </Select>
              <Input label="Amount received ₹" required type="number" inputMode="numeric" min={1} autoFocus value={pay.amount} onChange={(e) => setPay((p) => p && { ...p, amount: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select label="Method" value={pay.method} onChange={(e) => setPay((p) => p && { ...p, method: e.target.value })}>
                {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Input label="Date" type="date" value={pay.date} onChange={(e) => setPay((p) => p && { ...p, date: e.target.value })} />
            </div>
            <Select label="Received by" value={pay.receivedBy} onChange={(e) => setPay((p) => p && { ...p, receivedBy: e.target.value })}>
              {receivers.map((n) => <option key={n} value={n}>{n === artist.displayName ? `${n} (you)` : n}</option>)}
            </Select>
            <Input label="UPI / reference (optional)" value={pay.reference} maxLength={100} onChange={(e) => setPay((p) => p && { ...p, reference: e.target.value })} />
            <Input label="Payment note (optional)" value={pay.notes} maxLength={500} placeholder="e.g. Booking advance" onChange={(e) => setPay((p) => p && { ...p, notes: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <Btn disabled={busy} onClick={savePayment}>{busy ? "Saving…" : pay.id ? "Update payment" : "Save payment"}</Btn>
              <Btn variant="ghost" onClick={() => setPay(null)}>Cancel</Btn>
            </div>
          </div>
        ) : (
          <Btn className="w-full" onClick={() => setPay({ amount: "", kind: invoice.payments.length === 0 ? "ADVANCE" : "PARTIAL", method: "UPI", date: todayKey(), receivedBy: artist.displayName, reference: "", notes: "" })}>
            <IndianRupee className="h-4 w-4" />Payment received
          </Btn>
        )}
      </section>

      {/* Final / reopen / cancel */}
      <div className="grid grid-cols-1 gap-2">
        {final ? (
          <Btn variant="ghost" disabled={busy} onClick={() => act({ action: "REOPEN", invoiceId: invoice.id }, "Bill reopened")}><Unlock className="h-4 w-4" />Reopen to make changes</Btn>
        ) : (
          <Btn variant="ghost" disabled={busy}
            onClick={() => { if (confirm("Mark this as the final bill? It stops changing when people are added or edited.")) void act({ action: "FINALIZE", invoiceId: invoice.id }, "Final bill ready to print"); }}>
            <Lock className="h-4 w-4" />Mark as final bill
          </Btn>
        )}
        {invoice.payments.length === 0 && (
          <button disabled={busy}
            onClick={() => { if (confirm("Cancel this bill? It's kept for your records and you can create a new one.")) void act({ action: "CANCEL", invoiceId: invoice.id }, "Bill cancelled"); }}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-red-600"><RotateCcw className="h-3.5 w-3.5" />Cancel this bill</button>
        )}
      </div>

      {printing !== null && typeof document !== "undefined" && createPortal(
        <PrintableBill invoice={invoice} client={client} artist={artist} payLines={payLines} printedAt={printing} />,
        document.body,
      )}
    </div>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

/** Items grouped by event date & event; `showWho` adds who made each person ready (artist's view only). */
function BillLines({ lines, showWho }: { lines: BillLine[]; showWho?: boolean }) {
  const groups = groupBillLines(lines);
  return (
    <div className="space-y-2.5">
      {groups.map((g) => (
        <section key={g.key} className="overflow-hidden rounded-2xl border border-[#6b0f2b]/15 bg-white">
          <div className="flex items-center justify-between gap-2 border-b border-[#6b0f2b]/10 bg-[#6b0f2b]/[0.06] px-3 py-2">
            <p className="min-w-0 text-sm font-bold text-[#6b0f2b]">
              {g.title}{g.date && <span className="ml-1.5 font-normal text-stone-500">{billDay(g.date)}</span>}
            </p>
            <span className="shrink-0 text-sm font-semibold text-stone-700">{fmtMoney(g.total)}</span>
          </div>
          <ul className="divide-y divide-stone-100">
            {g.lines.map((l, i) => (
              <li key={i} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="text-stone-800">{lineLabel(l)}</p>
                  {showWho && l.artistName && <p className="text-[11px] text-stone-500">by {l.artistName}{l.quantity > 1 ? ` · ${fmtMoney(l.unitPrice)} each` : ""}</p>}
                </div>
                <span className="shrink-0 font-medium text-stone-900">{fmtMoney(l.totalPrice)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Totals({ invoice }: { invoice: InvoiceRecord }) {
  const rows: [string, number, string?][] = [["Services", invoice.subtotal]];
  if (invoice.travelFee) rows.push(["Travel", invoice.travelFee]);
  if (invoice.discount) rows.push(["Discount", -invoice.discount]);
  if (invoice.adjustment) rows.push([`Adjustment${invoice.adjustmentNote ? ` · ${invoice.adjustmentNote}` : ""}`, invoice.adjustment]);
  return (
    <dl className="space-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3">
          <dt className="min-w-0 text-stone-600">{k}</dt>
          <dd className={`shrink-0 ${v < 0 ? "text-red-600" : "text-stone-800"}`}>{v < 0 ? `−${fmtMoney(-v)}` : fmtMoney(v)}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t border-stone-100 pt-2 text-base font-bold text-stone-900">
        <dt>Total</dt><dd>{fmtMoney(billGrandTotal(invoice.subtotal, invoice.discount, invoice.travelFee, invoice.adjustment))}</dd>
      </div>
      {invoice.notes && <p className="whitespace-pre-line pt-1 text-xs text-stone-500">{invoice.notes}</p>}
    </dl>
  );
}

/**
 * The client's copy, laid out like a standard bill: artist name and logo,
 * bill details, items by event, totals, payments, where to pay.
 * Only the main artist's name appears. Shown only when printing (see globals.css).
 */
function PrintableBill({ invoice, client, artist, payLines, printedAt }: {
  invoice: InvoiceRecord; client: Props["client"]; artist: BillArtist; payLines: string[]; printedAt: number;
}) {
  const groups = groupBillLines(invoice.items);
  const final = !!invoice.finalizedAt;
  const place = [artist.city, artist.state].filter(Boolean).join(", ");
  const settled = invoice.amountPaid >= invoice.grandTotal && invoice.grandTotal > 0;
  const money = (n: number) => (n < 0 ? `−${fmtMoney(-n)}` : fmtMoney(n));
  return (
    <div id="print-root" className="bill-print">
      <header className="bill-head">
        <div className="bill-brand">
          {artist.profileImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={artist.profileImage} alt="" className="bill-logo" />
          )}
          <div>
            <p className="bill-artist">{artist.displayName}</p>
            {place && <p className="bill-muted">{place}</p>}
            <p className="bill-muted">{artist.phone}</p>
          </div>
        </div>
        <div className="bill-meta">
          <p className="bill-title">{final ? "Bill" : "Bill (so far)"}</p>
          <p>No. <strong>{invoice.invoiceNumber}</strong></p>
          <p>Date: {new Date(invoice.finalizedAt ?? printedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
        </div>
      </header>

      <section className="bill-to">
        <p className="bill-label">Billed to</p>
        <p className="bill-strong">{client.name}</p>
        <p>{client.phone}</p>
        {(client.address || client.city) && <p>{[client.address, client.city].filter(Boolean).join(", ")}</p>}
        {client.occasion && <p>Occasion: {client.occasion}</p>}
      </section>

      <table className="bill-table">
        <thead>
          <tr><th>Service</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th></tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.key}>
            <tr className="bill-group"><td colSpan={4}>{g.date ? `${billDay(g.date)} · ` : ""}{g.title}</td></tr>
            {g.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.participant ? `${l.participant} – ` : ""}{l.serviceName || "Make-ready"}</td>
                <td className="num">{l.quantity}</td>
                <td className="num">{fmtMoney(l.unitPrice)}</td>
                <td className="num">{fmtMoney(l.totalPrice)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>

      <table className="bill-totals">
        <tbody>
          <tr><td>Services</td><td className="num">{fmtMoney(invoice.subtotal)}</td></tr>
          {invoice.travelFee > 0 && <tr><td>Travel</td><td className="num">{fmtMoney(invoice.travelFee)}</td></tr>}
          {invoice.discount > 0 && <tr><td>Discount</td><td className="num">{money(-invoice.discount)}</td></tr>}
          {invoice.adjustment !== 0 && <tr><td>Adjustment{invoice.adjustmentNote ? ` (${invoice.adjustmentNote})` : ""}</td><td className="num">{money(invoice.adjustment)}</td></tr>}
          <tr className="bill-grand"><td>Total</td><td className="num">{fmtMoney(invoice.grandTotal)}</td></tr>
          {invoice.amountPaid > 0 && <tr><td>Paid so far</td><td className="num">{fmtMoney(invoice.amountPaid)}</td></tr>}
        </tbody>
      </table>
      {settled && <p className="bill-paid">Paid in full · Thank you</p>}

      {invoice.payments.length > 0 && (
        <section className="bill-section">
          <p className="bill-label">Payments received</p>
          {invoice.payments.map((p) => (
            <p key={p.id}>{fmtDay(p.paymentDate)} · {METHODS[p.method] ?? p.method} · {fmtMoney(p.amount)}</p>
          ))}
        </section>
      )}

      {payLines.length > 0 && !settled && (
        <section className="bill-section">
          <p className="bill-label">Payment details</p>
          {payLines.map((l) => <p key={l}>{l}</p>)}
        </section>
      )}
      {invoice.notes && <p className="bill-section bill-notes">{invoice.notes}</p>}

      <footer className="bill-foot">Thank you for choosing {artist.displayName}.</footer>
    </div>
  );
}
