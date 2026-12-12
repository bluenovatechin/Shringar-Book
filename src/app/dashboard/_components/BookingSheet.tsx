"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft, CheckCircle2, Edit3, FileText, IndianRupee, MapPin, MessageCircle,
  Phone, Plus, Send, Trash2, UserPlus, X,
} from "lucide-react";
import { INDIAN_WEDDING_SERVICE_CATALOG } from "@/lib/serviceCatalog";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";
import { canTransition } from "@/lib/bookingStatus";
import PeopleServices from "./PeopleServices";
import {
  api, errMsg, fmt, fmtDay, fmtMoney, todayKey, Badge, Btn, DatesPicker, Input, Modal, SameDayList, Segmented, Select, Textarea, fieldCls,
  type BookingItem, type CollabItem, type Quotation, type RecordItem, type SameDayItem, type ServiceItem,
} from "../_lib/ui";

/**
 * Everything about one booking in one place:
 * Details (status, client, budget, events) · People · Quote · Payments · Helpers.
 * Full screen on phones, a large panel on desktop.
 */

type Section = "details" | "people" | "quote" | "payments" | "helpers";

const STATUS_ACTIONS: { to: string; label: string; variant: "primary" | "ghost" | "danger" }[] = [
  { to: "CONFIRMED", label: "Confirm booking", variant: "primary" },
  { to: "COMPLETED", label: "Mark completed", variant: "primary" },
  { to: "UNDER_REVIEW", label: "Mark reviewing", variant: "ghost" },
  { to: "CONFIRMED", label: "Undo completed", variant: "ghost" },
  { to: "NEW_ENQUIRY", label: "Reopen", variant: "ghost" },
  { to: "REJECTED", label: "Reject", variant: "ghost" },
  { to: "CANCELLED", label: "Cancel booking", variant: "danger" },
];

function actionsFor(status: string) {
  return STATUS_ACTIONS.filter((a) => {
    if (!canTransition(status, a.to)) return false;
    if (a.label === "Undo completed") return status === "COMPLETED";
    if (a.label === "Confirm booking") return status !== "COMPLETED";
    if (a.to === "UNDER_REVIEW") return status === "NEW_ENQUIRY";
    return true;
  });
}

// ─── Quotation editor ────────────────────────────────────────────────────────
interface QItem { serviceName: string; participant: string; quantity: number; unitPrice: number }

function QuoteEditor({
  bookingId, services, initial, editingId, records, onSaved, onCancel, showToast,
}: {
  bookingId: string; services: ServiceItem[]; initial?: Quotation; editingId?: string; records: RecordItem[];
  onSaved: () => void; onCancel: () => void; showToast: (m: string) => void;
}) {
  const [items, setItems] = useState<QItem[]>(
    initial?.items.length
      ? initial.items.map((i) => ({ serviceName: i.serviceName, participant: i.participant ?? "", quantity: i.quantity, unitPrice: i.unitPrice }))
      : records.filter((r) => r.approvalStatus !== "REJECTED" && r.serviceName).length
        ? records.filter((r) => r.approvalStatus !== "REJECTED" && r.serviceName).map((r) => ({ serviceName: r.serviceName, participant: r.participant ?? "", quantity: r.quantity, unitPrice: r.actualAmount }))
        : [{ serviceName: "", participant: "", quantity: 1, unitPrice: 0 }]
  );
  const [discount, setDiscount] = useState(initial?.discount ?? 0);
  const [travelFee, setTravelFee] = useState(initial?.travelFee ?? 0);
  const [advance, setAdvance] = useState(initial?.advance ?? 0);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const priceOf = (name: string) =>
    services.find((s) => s.name === name)?.price ??
    INDIAN_WEDDING_SERVICE_CATALOG.flatMap((c) => c.items).find((i) => i.name === name)?.defaultPrice;

  const subtotal = items.reduce((s, i) => s + (i.unitPrice || 0) * (i.quantity || 0), 0);
  const total = subtotal - discount + travelFee;
  const listId = `svc-${bookingId}`;

  function fillFromPeople() {
    const usable = records.filter((r) => r.approvalStatus !== "REJECTED" && r.serviceName);
    if (usable.length === 0) { showToast("No services noted yet — add a service to people in the People tab"); return; }
    setItems(usable.map((r) => ({ serviceName: r.serviceName, participant: r.participant ?? "", quantity: r.quantity, unitPrice: r.actualAmount })));
  }

  async function save() {
    const clean = items
      .filter((i) => i.serviceName.trim())
      .map((i) => ({ serviceName: i.serviceName.trim(), participant: i.participant.trim() || null, quantity: Math.max(1, Math.round(i.quantity || 1)), unitPrice: Math.max(0, Math.round(i.unitPrice || 0)) }));
    if (clean.length === 0) { showToast("Add at least one service"); return; }
    if (total < 0) { showToast("Discount can't be more than the total"); return; }
    setSaving(true);
    const body = { items: clean, discount, travelFee, advance, notes: notes || null };
    const r = editingId
      ? await api("/api/quotations", "PATCH", { quotationId: editingId, ...body })
      : await api("/api/quotations", "POST", { bookingId, ...body });
    setSaving(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save quotation")); return; }
    showToast(editingId ? "Quotation updated" : "Quotation saved");
    onSaved();
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-stone-900">{editingId ? "Edit quotation" : initial ? "New version" : "New quotation"}</p>
        <button onClick={fillFromPeople} className="text-xs font-semibold text-[#6b0f2b] underline-offset-2 hover:underline">Fill from People</button>
      </div>
      <datalist id={listId}>
        {services.map((s) => <option key={s.id} value={s.name} />)}
        {INDIAN_WEDDING_SERVICE_CATALOG.flatMap((c) => c.items).map((i) => <option key={i.name} value={i.name} />)}
      </datalist>
      <div className="space-y-2.5">
        {items.map((item, idx) => (
          <div key={idx} className="rounded-xl bg-stone-50 p-2.5 sm:p-0 sm:bg-transparent grid grid-cols-6 sm:grid-cols-12 gap-2 items-center">
            <input list={listId} placeholder="Service" value={item.serviceName} aria-label="Service"
              onChange={(e) => { const v = e.target.value; const p = priceOf(v); setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, serviceName: v, unitPrice: p ?? x.unitPrice } : x))); }}
              className={`${fieldCls} col-span-6 sm:col-span-5`} />
            <input placeholder="For whom" value={item.participant} aria-label="For whom"
              onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, participant: e.target.value } : x)))}
              className={`${fieldCls} col-span-6 sm:col-span-3`} />
            <input type="number" inputMode="numeric" min={1} aria-label="Quantity" value={item.quantity}
              onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))}
              className={`${fieldCls} col-span-2 sm:col-span-1`} />
            <input type="number" inputMode="numeric" min={0} aria-label="Price ₹" value={item.unitPrice}
              onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x)))}
              className={`${fieldCls} col-span-3 sm:col-span-2`} />
            <button aria-label="Remove line" disabled={items.length === 1} onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
              className="col-span-1 flex h-11 items-center justify-center rounded-lg text-red-400 hover:bg-red-50 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <button onClick={() => setItems((p) => [...p, { serviceName: "", participant: "", quantity: 1, unitPrice: 0 }])} className="text-sm font-semibold text-[#6b0f2b]">+ Add line</button>
      </div>
      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-stone-100">
        <Input label="Discount ₹" type="number" inputMode="numeric" min={0} value={String(discount)} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))} />
        <Input label="Travel ₹" type="number" inputMode="numeric" min={0} value={String(travelFee)} onChange={(e) => setTravelFee(Math.max(0, Number(e.target.value)))} />
        <Input label="Advance ₹" type="number" inputMode="numeric" min={0} value={String(advance)} onChange={(e) => setAdvance(Math.max(0, Number(e.target.value)))} />
      </div>
      <Textarea label="Note for client" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex items-center justify-between rounded-xl bg-[#6b0f2b]/5 px-3 py-2.5">
        <span className="text-sm text-stone-600">Total</span>
        <span className="text-lg font-bold text-stone-900">{fmtMoney(total)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Btn onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Btn>
        <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
      </div>
    </div>
  );
}

function quoteMessage(b: BookingItem, q: Quotation, artistName: string) {
  return [
    `Hello ${b.clientName},`,
    ``,
    `Here is your quotation for ${b.occasion ?? "your event"}${b.events.length ? ` (${b.events.map((e) => fmtDay(e.eventDate)).join(", ")})` : ""}:`,
    ``,
    ...q.items.map((i) => `• ${i.serviceName}${i.participant ? ` (${i.participant})` : ""} × ${i.quantity} = ${fmtMoney(i.totalPrice)}`),
    ...(q.discount ? [`Discount: -${fmtMoney(q.discount)}`] : []),
    ...(q.travelFee ? [`Travel: ${fmtMoney(q.travelFee)}`] : []),
    `Total: ${fmtMoney(q.totalAmount)}`,
    ...(q.advance ? [`Advance to confirm: ${fmtMoney(q.advance)}`] : []),
    ...(q.notes ? [``, q.notes] : []),
    ``,
    `— ${artistName}`,
  ].join("\n");
}

function detailState(b: BookingItem) {
  return {
    clientName: b.clientName, clientPhone: b.clientPhone, occasion: b.occasion ?? "", city: b.city ?? "",
    eventAddress: b.eventAddress ?? "", requirements: b.requirements ?? "", notes: b.notes ?? "",
    budget: b.budget != null ? String(b.budget) : "",
  };
}

// ─── Sheet ───────────────────────────────────────────────────────────────────
export default function BookingSheet({
  b, services, myArtistId, artistName, sentInvites, showToast, reload, onClose, initialSection = "details",
}: {
  b: BookingItem; services: ServiceItem[]; myArtistId: string; artistName: string; sentInvites: CollabItem[];
  showToast: (m: string) => void; reload: () => void; onClose: () => void; initialSection?: Section;
}) {
  const [section, setSection] = useState<Section>(initialSection);
  const [quotes, setQuotes] = useState<Quotation[]>([]);
  const [quotesVersion, setQuotesVersion] = useState(0);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [quoteMode, setQuoteMode] = useState<{ kind: "new" | "edit" | "revise"; q?: Quotation } | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [details, setDetails] = useState(() => detailState(b));
  const [addingEvent, setAddingEvent] = useState(false);
  const [eventForm, setEventForm] = useState({ title: "", venue: "", dates: [] as string[] });
  const [editingEvent, setEditingEvent] = useState<{ id: string; title: string; date: string; venue: string } | null>(null);
  const [sameDay, setSameDay] = useState<{ items: SameDayItem[]; status?: string; info?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState<{ open: boolean; amount: string; method: string; reference: string; date: string }>({ open: false, amount: "", method: "UPI", reference: "", date: todayKey() });
  const [helperForm, setHelperForm] = useState({ open: false, username: "", work: "", pay: "", eventIds: [] as string[] });
  const [helperName, setHelperName] = useState<string | null | undefined>(undefined);

  // Lock page scroll behind the sheet; close with the Escape key.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ quotations: Quotation[] }>(`/api/quotations?bookingId=${encodeURIComponent(b.id)}`);
      if (!cancelled && r.ok) setQuotes(r.data?.quotations ?? []);
    })();
    return () => { cancelled = true; };
  }, [b.id, quotesVersion]);

  const reloadQuotes = () => setQuotesVersion((v) => v + 1);
  const peopleCount = b.events.reduce((s, e) => s + (e._count?.serviceRecords ?? 0), 0);
  const liveInvoices = b.invoices.filter((i) => i.status !== "CANCELLED");
  const invoiced = liveInvoices.reduce((s, i) => s + i.grandTotal, 0);
  const paid = liveInvoices.reduce((s, i) => s + i.amountPaid, 0);
  const currentQuotes = quotes.filter((q) => q.status !== "REVISED");
  const latestQuote = currentQuotes[0];
  const myInvites = sentInvites.filter((i) => i.event.booking?.id === b.id);
  const expected = latestQuote?.totalAmount ?? invoiced;

  // ── actions ────────────────────────────────────────────────────────────────
  async function changeStatus(status: string, forceOverride = false) {
    setBusy(true);
    const r = await api<{ needsConfirmation?: boolean; sameDay?: SameDayItem[] }>("/api/bookings", "PATCH", { bookingId: b.id, status, forceOverride });
    setBusy(false);
    if (r.status === 409 && r.data?.needsConfirmation) { setSameDay({ items: r.data.sameDay ?? [], status }); return; }
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    setSameDay(null);
    showToast(status === "CONFIRMED" ? "Booking confirmed" : "Status updated");
    reload();
  }

  async function saveDetails() {
    const r = await api("/api/bookings", "PATCH", {
      bookingId: b.id,
      clientName: details.clientName.trim(), clientPhone: details.clientPhone.trim(),
      occasion: details.occasion || null, city: details.city || null, eventAddress: details.eventAddress || null,
      requirements: details.requirements || null, notes: details.notes || null,
      budget: details.budget === "" ? null : Math.max(0, Math.round(Number(details.budget))),
    });
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
    setEditingDetails(false);
    showToast("Saved");
    reload();
  }

  async function addEvents() {
    if (!eventForm.title.trim() || eventForm.dates.length === 0) { showToast("Enter event name and pick a date"); return; }
    const r = await api<{ sameDay?: SameDayItem[] }>("/api/events", "POST", { bookingId: b.id, titlePrefix: eventForm.title, dates: eventForm.dates, venue: eventForm.venue || null });
    if (!r.ok) { showToast(errMsg(r, "Could not add event")); return; }
    setAddingEvent(false);
    setEventForm({ title: "", venue: "", dates: [] });
    if (r.data?.sameDay?.length) setSameDay({ items: r.data.sameDay, info: true });
    showToast("Event added");
    reload();
  }

  async function saveEvent() {
    if (!editingEvent) return;
    const r = await api<{ sameDay?: SameDayItem[] }>("/api/events", "PATCH", { eventId: editingEvent.id, title: editingEvent.title, eventDate: editingEvent.date, venue: editingEvent.venue || null });
    if (!r.ok) { showToast(errMsg(r, "Could not save event")); return; }
    setEditingEvent(null);
    if (r.data?.sameDay?.length) setSameDay({ items: r.data.sameDay, info: true });
    reload();
  }

  async function deleteEvent(id: string, title: string) {
    if (!confirm(`Remove "${title}"? People added for it are removed too.`)) return;
    const r = await api("/api/events", "DELETE", { eventId: id });
    if (!r.ok) { showToast(errMsg(r, "Could not remove event")); return; }
    reload();
  }

  async function quoteStatus(q: Quotation, status: "SENT" | "ACCEPTED" | "REJECTED") {
    const r = await api("/api/quotations", "POST", { action: "UPDATE_STATUS", quotationId: q.id, status });
    if (!r.ok) { showToast(errMsg(r, "Could not update quotation")); return; }
    reloadQuotes();
    reload();
  }

  /** Invoice from the latest quote if there is one, otherwise from approved people. */
  async function createInvoice(silent = false): Promise<string | null> {
    const items = latestQuote?.items.map((i) => ({ serviceName: i.serviceName, participant: i.participant, quantity: i.quantity, unitPrice: i.unitPrice })) ?? [];
    const r = await api<{ invoice: { id: string } }>("/api/invoices", "POST", {
      bookingId: b.id, items, discount: latestQuote?.discount ?? 0, travelFee: latestQuote?.travelFee ?? 0,
    });
    if (!r.ok || !r.data?.invoice) { showToast(errMsg(r, "Could not create bill")); return null; }
    if (!silent) { showToast("Bill created"); reload(); }
    return r.data.invoice.id;
  }

  async function recordPayment() {
    const amount = Math.round(Number(pay.amount));
    if (!amount || amount <= 0) { showToast("Enter the amount received"); return; }
    setBusy(true);
    let invoiceId: string | null = liveInvoices.find((i) => i.status !== "PAID")?.id ?? liveInvoices[0]?.id ?? null;
    if (!invoiceId) invoiceId = await createInvoice(true); // first payment creates the bill automatically
    if (!invoiceId) { setBusy(false); return; }
    const r = await api("/api/invoices", "POST", {
      action: "RECORD_PAYMENT", invoiceId,
      payment: { amount, method: pay.method, reference: pay.reference || null, paymentDate: pay.date },
    });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save payment")); return; }
    showToast(`${fmtMoney(amount)} received`);
    setPay({ open: false, amount: "", method: "UPI", reference: "", date: todayKey() });
    reload();
  }

  async function shareBill(invoiceId: string) {
    const r = await api<{ url: string }>("/api/invoices", "POST", { action: "WHATSAPP", invoiceId });
    if (r.ok && r.data?.url) window.open(r.data.url, "_blank", "noopener");
    else showToast(errMsg(r, "Could not build bill message"));
  }

  async function lookupHelper(username: string) {
    if (username.length < 3) { setHelperName(undefined); return; }
    const res = await fetch(`/api/artists/${encodeURIComponent(username)}/services`);
    const d = res.ok ? ((await res.json().catch(() => null)) as { displayName?: string } | null) : null;
    setHelperName(d?.displayName ?? null);
  }

  async function inviteHelper() {
    const ids = helperForm.eventIds.length ? helperForm.eventIds : b.events.map((e) => e.id);
    if (!helperForm.username || !helperForm.work.trim()) { showToast("Enter helper username and work"); return; }
    if (ids.length === 0) { showToast("Add an event date first"); return; }
    setBusy(true);
    let sent = 0; let msg = "";
    for (const eventId of ids) {
      const r = await api<{ error?: string }>("/api/collaborations", "POST", {
        eventId, helperUsername: helperForm.username, assignedWork: helperForm.work,
        agreedPay: helperForm.pay ? Math.max(0, Math.round(Number(helperForm.pay))) : 0,
      });
      if (r.status === 201) sent++; else if (r.data?.error !== "already_invited") msg = errMsg(r, "Could not invite");
    }
    setBusy(false);
    if (sent) {
      showToast(`Invitation sent for ${sent} day${sent > 1 ? "s" : ""}`);
      setHelperForm({ open: false, username: "", work: "", pay: "", eventIds: [] });
      setHelperName(undefined);
      reload();
    } else showToast(msg || "Already invited");
  }

  async function cancelInvite(id: string) {
    if (!confirm("Remove this helper for this day?")) return;
    const r = await api("/api/collaborations", "POST", { action: "CANCEL", invitationId: id });
    if (!r.ok) { showToast(errMsg(r, "Could not cancel")); return; }
    reload();
  }

  async function deleteBooking() {
    if (!confirm("Delete this booking? This cannot be undone.")) return;
    const r = await api("/api/bookings", "DELETE", { bookingId: b.id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Booking deleted");
    onClose();
    reload();
  }

  const tabs: { key: Section; label: string; count?: number }[] = [
    { key: "details", label: "Details" },
    { key: "people", label: "People", count: peopleCount },
    { key: "quote", label: "Quote", count: currentQuotes.length || undefined },
    { key: "payments", label: "Payments" },
    { key: "helpers", label: "Helpers", count: myInvites.filter((i) => i.status !== "CANCELLED" && i.status !== "REJECTED").length || undefined },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex md:items-center md:justify-center md:bg-black/40 md:p-6 lg:items-stretch lg:justify-end lg:p-0" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex h-[100dvh] w-full flex-col bg-[#fdf8f3] md:h-[92vh] md:max-w-3xl md:rounded-3xl md:shadow-2xl lg:h-[100dvh] lg:max-w-2xl lg:rounded-none lg:rounded-l-3xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#6b0f2b] text-white pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2 px-2 py-2">
            <button onClick={onClose} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><ArrowLeft className="h-5 w-5" /></button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold leading-tight">{b.clientName}</p>
              <p className="truncate text-xs text-amber-100/80">{[b.occasion, b.events[0] && fmtDay(b.events[0].eventDate)].filter(Boolean).join(" · ")}</p>
            </div>
            <a href={`tel:${b.clientPhone}`} aria-label="Call client" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><Phone className="h-5 w-5" /></a>
            <a href={buildWhatsAppShareUrl(b.clientPhone, `Hello ${b.clientName},`)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp client" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><MessageCircle className="h-5 w-5" /></a>
          </div>
          <div className="px-4 pb-3">
            <Segmented value={section} onChange={setSection} options={tabs} />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4">
          {/* ── DETAILS ── */}
          {section === "details" && (
            <>
              <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge status={b.status} />
                  <span className="text-xs text-stone-400">Received {fmt(b.createdAt)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {actionsFor(b.status).map((a) => (
                    <Btn key={a.label} variant={a.variant} disabled={busy}
                      className={a.label === "Confirm booking" || a.label === "Mark completed" ? "col-span-2" : ""}
                      onClick={() => { if (a.to === "CANCELLED" && !confirm("Cancel this booking? Its helpers are released.")) return; void changeStatus(a.to); }}>
                      {a.label}
                    </Btn>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[["Budget", b.budget != null ? fmtMoney(b.budget) : "—"], ["Quote", latestQuote ? fmtMoney(latestQuote.totalAmount) : "—"], ["Paid", fmtMoney(paid)]].map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-white border border-stone-200 px-3 py-2.5">
                    <p className="text-[11px] text-stone-500">{k}</p>
                    <p className="text-base font-bold text-stone-900">{v}</p>
                  </div>
                ))}
              </div>

              {/* Client & booking info */}
              <div className="rounded-2xl bg-white border border-stone-200 p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-bold text-stone-900">Client & booking</p>
                  {!editingDetails && <Btn size="sm" variant="subtle" onClick={() => { setDetails(detailState(b)); setEditingDetails(true); }}><Edit3 className="h-3.5 w-3.5" />Edit</Btn>}
                </div>
                {editingDetails ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Client name" value={details.clientName} onChange={(e) => setDetails((p) => ({ ...p, clientName: e.target.value }))} />
                    <Input label="Phone" type="tel" inputMode="tel" value={details.clientPhone} onChange={(e) => setDetails((p) => ({ ...p, clientPhone: e.target.value }))} />
                    <Input label="Occasion" value={details.occasion} onChange={(e) => setDetails((p) => ({ ...p, occasion: e.target.value }))} />
                    <Input label="Client's budget ₹" type="number" inputMode="numeric" min={0} value={details.budget} onChange={(e) => setDetails((p) => ({ ...p, budget: e.target.value }))} />
                    <Input label="City" value={details.city} onChange={(e) => setDetails((p) => ({ ...p, city: e.target.value }))} />
                    <Input label="Venue / address" value={details.eventAddress} onChange={(e) => setDetails((p) => ({ ...p, eventAddress: e.target.value }))} />
                    <Textarea label="Client requirements" className="sm:col-span-2" value={details.requirements} onChange={(e) => setDetails((p) => ({ ...p, requirements: e.target.value }))} />
                    <Textarea label="Private notes" className="sm:col-span-2" rows={2} value={details.notes} onChange={(e) => setDetails((p) => ({ ...p, notes: e.target.value }))} />
                    <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                      <Btn onClick={saveDetails}>Save</Btn>
                      <Btn variant="ghost" onClick={() => setEditingDetails(false)}>Cancel</Btn>
                    </div>
                  </div>
                ) : (
                  <dl className="space-y-2.5 text-sm">
                    <div className="flex gap-2"><Phone className="h-4 w-4 mt-0.5 text-stone-400 shrink-0" /><a href={`tel:${b.clientPhone}`} className="text-stone-800">{b.clientPhone}</a></div>
                    {(b.eventAddress || b.city) && <div className="flex gap-2"><MapPin className="h-4 w-4 mt-0.5 text-stone-400 shrink-0" /><span className="text-stone-800">{[b.eventAddress, b.city].filter(Boolean).join(", ")}</span></div>}
                    {b.requirements && <div><dt className="text-xs text-stone-400">Requirements</dt><dd className="whitespace-pre-line text-stone-700">{b.requirements}</dd></div>}
                    {b.notes && <div><dt className="text-xs text-stone-400">Private notes</dt><dd className="whitespace-pre-line text-stone-700">{b.notes}</dd></div>}
                  </dl>
                )}
              </div>

              {/* Events */}
              <div className="rounded-2xl bg-white border border-stone-200 p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-bold text-stone-900">Event dates</p>
                  <Btn size="sm" variant="subtle" onClick={() => setAddingEvent((v) => !v)}><Plus className="h-3.5 w-3.5" />Add</Btn>
                </div>
                {addingEvent && (
                  <div className="rounded-xl bg-amber-50/50 border border-amber-100 p-3 space-y-3 mb-3">
                    <Input label="Event name" value={eventForm.title} onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))} placeholder="Haldi, Wedding, Reception…" />
                    <Input label="Venue" value={eventForm.venue} onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))} />
                    <DatesPicker dates={eventForm.dates} onChange={(dates) => setEventForm((p) => ({ ...p, dates }))} />
                    <div className="grid grid-cols-2 gap-2">
                      <Btn onClick={addEvents}>Add</Btn>
                      <Btn variant="ghost" onClick={() => setAddingEvent(false)}>Cancel</Btn>
                    </div>
                  </div>
                )}
                {b.events.length === 0 ? (
                  <p className="text-sm text-stone-400">No dates yet.</p>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {b.events.map((e) =>
                      editingEvent?.id === e.id ? (
                        <li key={e.id} className="py-3 space-y-2">
                          <Input label="Name" value={editingEvent.title} onChange={(ev) => setEditingEvent((p) => p && { ...p, title: ev.target.value })} />
                          <div className="grid grid-cols-2 gap-2">
                            <Input label="Date" type="date" value={editingEvent.date} onChange={(ev) => setEditingEvent((p) => p && { ...p, date: ev.target.value })} />
                            <Input label="Venue" value={editingEvent.venue} onChange={(ev) => setEditingEvent((p) => p && { ...p, venue: ev.target.value })} />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <Btn onClick={saveEvent}>Save</Btn>
                            <Btn variant="ghost" onClick={() => setEditingEvent(null)}>Cancel</Btn>
                          </div>
                        </li>
                      ) : (
                        <li key={e.id} className="flex items-center gap-3 py-2.5">
                          <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                            <span className="text-sm font-bold leading-none">{new Date(e.eventDate).getUTCDate()}</span>
                            <span className="text-[10px] uppercase">{new Date(e.eventDate).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}</span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-stone-900">{e.title}</p>
                            <p className="truncate text-xs text-stone-500">{fmtDay(e.eventDate)}{e.venue ? ` · ${e.venue}` : ""}</p>
                          </div>
                          <button aria-label="Edit event" onClick={() => setEditingEvent({ id: e.id, title: e.title, date: e.eventDate.slice(0, 10), venue: e.venue ?? "" })} className="flex h-10 w-10 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"><Edit3 className="h-4 w-4" /></button>
                          <button aria-label="Remove event" onClick={() => deleteEvent(e.id, e.title)} className="flex h-10 w-10 items-center justify-center rounded-full text-red-400 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                        </li>
                      )
                    )}
                  </ul>
                )}
              </div>

              {b.invoices.length === 0 && !["CONFIRMED", "COMPLETED"].includes(b.status) && (
                <button onClick={deleteBooking} className="w-full py-3 text-sm font-semibold text-red-500">Delete booking</button>
              )}
            </>
          )}

          {/* ── PEOPLE ── */}
          {section === "people" && (
            <div className="space-y-3">
              <p className="text-sm text-stone-600">Everyone made ready for this client — by you and your helpers, under the same event names.</p>
              <PeopleServices bookingId={b.id} services={services} myArtistId={myArtistId} showToast={showToast} onRecords={setRecords} onEventsChanged={reload} />
            </div>
          )}

          {/* ── QUOTE ── */}
          {section === "quote" && (
            <div className="space-y-3">
              {quoteMode ? (
                <QuoteEditor
                  bookingId={b.id} services={services} records={records} initial={quoteMode.q}
                  editingId={quoteMode.kind === "edit" ? quoteMode.q?.id : undefined}
                  showToast={showToast} onCancel={() => setQuoteMode(null)}
                  onSaved={() => { setQuoteMode(null); reloadQuotes(); reload(); }}
                />
              ) : (
                <Btn className="w-full" onClick={() => setQuoteMode({ kind: "new", q: latestQuote })}><Plus className="h-4 w-4" />{latestQuote ? "New version" : "Create quotation"}</Btn>
              )}
              {!quoteMode && currentQuotes.length === 0 && <p className="text-sm text-stone-500 text-center">Tip: add people first — the quotation fills itself from them.</p>}
              {!quoteMode && currentQuotes.map((q) => (
                <div key={q.id} className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-stone-500">Version {q.version}</p>
                      <p className="text-xl font-bold text-stone-900">{fmtMoney(q.totalAmount)}</p>
                    </div>
                    <Badge status={q.status} />
                  </div>
                  <ul className="space-y-1.5 text-sm">
                    {q.items.map((it, idx) => (
                      <li key={idx} className="flex justify-between gap-3">
                        <span className="text-stone-700">{it.serviceName}{it.participant ? <span className="text-stone-400"> · {it.participant}</span> : ""}{it.quantity > 1 ? ` ×${it.quantity}` : ""}</span>
                        <span className="font-medium text-stone-900 whitespace-nowrap">{fmtMoney(it.totalPrice)}</span>
                      </li>
                    ))}
                    {q.discount > 0 && <li className="flex justify-between text-red-500"><span>Discount</span><span>-{fmtMoney(q.discount)}</span></li>}
                    {q.travelFee > 0 && <li className="flex justify-between text-stone-600"><span>Travel</span><span>{fmtMoney(q.travelFee)}</span></li>}
                    {q.advance > 0 && <li className="flex justify-between text-stone-500"><span>Advance to confirm</span><span>{fmtMoney(q.advance)}</span></li>}
                  </ul>
                  {q.notes && <p className="text-sm text-stone-500 whitespace-pre-line">{q.notes}</p>}
                  <a href={buildWhatsAppShareUrl(b.clientPhone, quoteMessage(b, q, artistName))} target="_blank" rel="noopener noreferrer"
                    onClick={() => { if (q.status === "DRAFT") void quoteStatus(q, "SENT"); }}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white">
                    <MessageCircle className="h-4 w-4" />Send on WhatsApp
                  </a>
                  <div className="grid grid-cols-2 gap-2">
                    {q.status === "DRAFT" && <Btn variant="ghost" onClick={() => setQuoteMode({ kind: "edit", q })}><Edit3 className="h-4 w-4" />Edit</Btn>}
                    {q.status === "DRAFT" && <Btn variant="ghost" onClick={() => quoteStatus(q, "SENT")}><Send className="h-4 w-4" />Mark sent</Btn>}
                    {q.status === "SENT" && <Btn variant="ghost" onClick={() => quoteStatus(q, "ACCEPTED")}><CheckCircle2 className="h-4 w-4" />Accepted</Btn>}
                    {q.status === "SENT" && <Btn variant="ghost" onClick={() => quoteStatus(q, "REJECTED")}><X className="h-4 w-4" />Declined</Btn>}
                    {q.status !== "DRAFT" && <Btn variant="ghost" className="col-span-2" onClick={() => setQuoteMode({ kind: "revise", q })}><Edit3 className="h-4 w-4" />Make new version</Btn>}
                  </div>
                </div>
              ))}
              {!quoteMode && quotes.some((q) => q.status === "REVISED") && (
                <p className="text-center text-xs text-stone-400">{quotes.filter((q) => q.status === "REVISED").length} older version(s) kept for your records</p>
              )}
            </div>
          )}

          {/* ── PAYMENTS ── */}
          {section === "payments" && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-white border border-stone-200 p-4">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><p className="text-[11px] text-stone-500">Total</p><p className="text-base font-bold">{fmtMoney(expected)}</p></div>
                  <div><p className="text-[11px] text-stone-500">Received</p><p className="text-base font-bold text-emerald-700">{fmtMoney(paid)}</p></div>
                  <div><p className="text-[11px] text-stone-500">Due</p><p className="text-base font-bold text-red-600">{fmtMoney(Math.max(0, expected - paid))}</p></div>
                </div>
              </div>

              {pay.open ? (
                <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-3">
                  <p className="text-sm font-bold text-stone-900">Payment received</p>
                  <Input label="Amount ₹" type="number" inputMode="numeric" min={1} autoFocus value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))}
                    placeholder={expected - paid > 0 ? String(expected - paid) : ""} />
                  <div className="grid grid-cols-2 gap-2">
                    <Select label="Mode" value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
                      <option value="UPI">UPI</option><option value="CASH">Cash</option><option value="BANK_TRANSFER">Bank</option><option value="OTHER">Other</option>
                    </Select>
                    <Input label="Date" type="date" value={pay.date} onChange={(e) => setPay((p) => ({ ...p, date: e.target.value }))} />
                  </div>
                  <Input label="UPI / reference (optional)" value={pay.reference} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} />
                  {liveInvoices.length === 0 && <p className="text-xs text-stone-500">A bill is created automatically {latestQuote ? "from your latest quotation" : "from approved people"}.</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <Btn disabled={busy} onClick={recordPayment}>{busy ? "Saving…" : "Save payment"}</Btn>
                    <Btn variant="ghost" onClick={() => setPay((p) => ({ ...p, open: false }))}>Cancel</Btn>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Btn className="col-span-2" onClick={() => setPay((p) => ({ ...p, open: true }))}><IndianRupee className="h-4 w-4" />Payment received</Btn>
                  {liveInvoices.length === 0 && <Btn variant="ghost" className="col-span-2" onClick={() => createInvoice()}><FileText className="h-4 w-4" />Create bill</Btn>}
                </div>
              )}

              {b.invoices.map((inv) => (
                <div key={inv.id} className={`rounded-2xl border border-stone-200 bg-white p-4 space-y-3 ${inv.status === "CANCELLED" ? "opacity-60" : ""}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs text-stone-500">{inv.invoiceNumber}</p>
                      <p className="text-base font-bold">{fmtMoney(inv.grandTotal)}</p>
                    </div>
                    <Badge status={inv.status} />
                  </div>
                  {inv.payments.length > 0 && (
                    <ul className="space-y-1.5">
                      {inv.payments.map((p) => (
                        <li key={p.id} className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-sm">
                          <span className="text-stone-700">{p.method.replace("_", " ")} · {fmtDay(p.paymentDate)}</span>
                          <span className="font-bold text-emerald-700">{fmtMoney(p.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {inv.status !== "CANCELLED" && (
                    <div className="grid grid-cols-2 gap-2">
                      <Btn variant="gold" onClick={() => shareBill(inv.id)}><MessageCircle className="h-4 w-4" />Send bill</Btn>
                      {inv.status === "DRAFT" ? (
                        <Btn variant="ghost" onClick={async () => { const r = await api("/api/invoices", "POST", { action: "FINALIZE", invoiceId: inv.id }); if (!r.ok) showToast(errMsg(r, "Could not finalize")); else reload(); }}>Finalize</Btn>
                      ) : inv.payments.length === 0 ? (
                        <Btn variant="ghost" onClick={async () => { if (!confirm("Cancel this bill?")) return; const r = await api("/api/invoices", "POST", { action: "CANCEL", invoiceId: inv.id }); if (!r.ok) showToast(errMsg(r, "Could not cancel")); else reload(); }}>Cancel bill</Btn>
                      ) : <span />}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ── HELPERS ── */}
          {section === "helpers" && (
            <div className="space-y-3">
              {helperForm.open ? (
                <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-3">
                  <p className="text-sm font-bold text-stone-900">Invite a helper artist</p>
                  <div className="space-y-1">
                    <Input label="Their username" value={helperForm.username} placeholder="e.g. priya_artist" autoCapitalize="none"
                      onChange={(e) => { setHelperForm((p) => ({ ...p, username: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })); setHelperName(undefined); }}
                      onBlur={() => lookupHelper(helperForm.username)} />
                    {helperName && <p className="text-xs font-semibold text-emerald-700">✓ {helperName}</p>}
                    {helperName === null && <p className="text-xs text-red-500">No artist with this username</p>}
                  </div>
                  <Input label="Work" value={helperForm.work} onChange={(e) => setHelperForm((p) => ({ ...p, work: e.target.value }))} placeholder="e.g. Makeup for 4 siders" />
                  <Input label="Agreed pay ₹ (optional)" type="number" inputMode="numeric" min={0} value={helperForm.pay} onChange={(e) => setHelperForm((p) => ({ ...p, pay: e.target.value }))} />
                  {b.events.length > 1 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-stone-600">Days <span className="font-normal text-stone-400">(none selected = all days)</span></p>
                      {b.events.map((e) => {
                        const on = helperForm.eventIds.includes(e.id);
                        return (
                          <label key={e.id} className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 ${on ? "border-[#6b0f2b] bg-[#6b0f2b]/5" : "border-stone-200"}`}>
                            <input type="checkbox" checked={on} className="h-5 w-5 accent-[#6b0f2b]"
                              onChange={() => setHelperForm((p) => ({ ...p, eventIds: on ? p.eventIds.filter((x) => x !== e.id) : [...p.eventIds, e.id] }))} />
                            <span className="text-sm">{e.title} · {fmtDay(e.eventDate)}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Btn disabled={busy} onClick={inviteHelper}>{busy ? "Sending…" : "Send invite"}</Btn>
                    <Btn variant="ghost" onClick={() => setHelperForm((p) => ({ ...p, open: false }))}>Cancel</Btn>
                  </div>
                </div>
              ) : (
                <Btn className="w-full" disabled={b.events.length === 0} onClick={() => setHelperForm((p) => ({ ...p, open: true }))}><UserPlus className="h-4 w-4" />Invite helper</Btn>
              )}
              {b.events.length === 0 && <p className="text-center text-sm text-stone-500">Add an event date first.</p>}
              {myInvites.length === 0 ? (
                <p className="text-center text-sm text-stone-400">No helpers on this booking.</p>
              ) : (
                <ul className="space-y-2">
                  {myInvites.map((inv) => (
                    <li key={inv.id} className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-stone-900">{inv.helper?.displayName} <span className="font-normal text-stone-400">@{inv.helper?.username}</span></p>
                        <p className="truncate text-xs text-stone-500">{inv.event.title} · {fmtDay(inv.event.eventDate)} · {inv.assignedWork}</p>
                      </div>
                      <Badge status={inv.status} />
                      {(inv.status === "PENDING" || inv.status === "ACCEPTED") && (
                        <button aria-label="Remove helper" onClick={() => cancelInvite(inv.id)} className="flex h-10 w-10 items-center justify-center rounded-full text-stone-400 hover:bg-red-50 hover:text-red-500"><X className="h-4 w-4" /></button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-stone-500">People your helpers make ready appear in the People tab for you to approve.</p>
            </div>
          )}
        </div>
      </div>

      {/* Same-day choice: the artist decides */}
      {sameDay && (
        <Modal onClose={() => setSameDay(null)}>
          <p className="text-base font-bold text-stone-900">{sameDay.info ? "Other work on these days" : "You already have work on this day"}</p>
          <p className="mt-1 mb-3 text-sm text-stone-500">{sameDay.info ? "Saved — just so you know." : "You can take more than one client on a day. It's your choice."}</p>
          <SameDayList items={sameDay.items} />
          <div className="mt-4 grid grid-cols-2 gap-2">
            {sameDay.info ? (
              <Btn className="col-span-2" onClick={() => setSameDay(null)}>OK</Btn>
            ) : (
              <>
                <Btn disabled={busy} onClick={() => changeStatus(sameDay.status!, true)}>Confirm anyway</Btn>
                <Btn variant="ghost" onClick={() => setSameDay(null)}>Go back</Btn>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
