"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar, ChevronDown, ChevronUp, Edit3, FileText, IndianRupee, MapPin, MessageCircle,
  Phone, Plus, Search, Send, Trash2, UsersRound, Wallet,
} from "lucide-react";
import { INDIAN_WEDDING_SERVICE_CATALOG } from "@/lib/serviceCatalog";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";
import { canTransition } from "@/lib/bookingStatus";
import PeopleServices from "./PeopleServices";
import NewBookingForm from "./NewBookingForm";
import {
  api, errMsg, fmt, fmtDay, fmtMoney, Badge, Btn, Card, DatesPicker, Input, Modal, SameDayList, SectionTitle, SubTitle, Textarea,
  type BookingItem, type Quotation, type RecordItem, type SameDayItem, type ServiceItem,
} from "../_lib/ui";

// ─── Filters ─────────────────────────────────────────────────────────────────
const FILTERS: { key: string; label: string; match: (s: string) => boolean }[] = [
  { key: "OPEN", label: "Open", match: (s) => !["CONFIRMED", "COMPLETED", "CANCELLED", "REJECTED"].includes(s) },
  { key: "CONFIRMED", label: "Confirmed", match: (s) => s === "CONFIRMED" },
  { key: "COMPLETED", label: "Completed", match: (s) => s === "COMPLETED" },
  { key: "CLOSED", label: "Cancelled / Rejected", match: (s) => s === "CANCELLED" || s === "REJECTED" },
  { key: "ALL", label: "All", match: () => true },
];

// Status buttons shown for each state (filtered by the shared workflow rules).
const STATUS_ACTIONS: { to: string; label: string; variant: "primary" | "ghost" | "danger" }[] = [
  { to: "UNDER_REVIEW", label: "Mark reviewing", variant: "ghost" },
  { to: "CONFIRMED", label: "Confirm booking", variant: "primary" },
  { to: "COMPLETED", label: "Mark completed", variant: "primary" },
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
    const usable = records.filter((r) => r.approvalStatus !== "REJECTED");
    if (usable.length === 0) { showToast("No people & services added yet"); return; }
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
    <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-stone-900">{editingId ? "Edit quotation" : initial ? "Revise quotation (new version)" : "New quotation"}</p>
        <button onClick={fillFromPeople} className="text-xs font-semibold text-[#6b0f2b] hover:underline">Fill from people & services</button>
      </div>
      <datalist id={listId}>
        {services.map((s) => <option key={s.id} value={s.name} />)}
        {INDIAN_WEDDING_SERVICE_CATALOG.flatMap((c) => c.items).map((i) => <option key={i.name} value={i.name} />)}
      </datalist>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <input list={listId} placeholder="Service" value={item.serviceName}
              onChange={(e) => { const v = e.target.value; const p = priceOf(v); setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, serviceName: v, unitPrice: p ?? x.unitPrice } : x))); }}
              className="col-span-12 sm:col-span-5 rounded-xl border border-stone-200 px-3 py-2 text-sm" />
            <input placeholder="For whom" value={item.participant}
              onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, participant: e.target.value } : x)))}
              className="col-span-5 sm:col-span-3 rounded-xl border border-stone-200 px-3 py-2 text-sm" />
            <input type="number" min={1} aria-label="Quantity" value={item.quantity}
              onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))}
              className="col-span-2 sm:col-span-1 rounded-xl border border-stone-200 px-2 py-2 text-sm" />
            <input type="number" min={0} aria-label="Price" value={item.unitPrice}
              onChange={(e) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x)))}
              className="col-span-4 sm:col-span-2 rounded-xl border border-stone-200 px-2 py-2 text-sm" />
            <button aria-label="Remove line" disabled={items.length === 1} onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="col-span-1 rounded-lg p-2 text-red-400 hover:bg-red-50 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        <button onClick={() => setItems((p) => [...p, { serviceName: "", participant: "", quantity: 1, unitPrice: 0 }])} className="text-xs font-semibold text-[#6b0f2b] hover:underline">+ Add line</button>
      </div>
      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-100">
        <Input label="Discount (₹)" type="number" min={0} value={String(discount)} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))} />
        <Input label="Travel (₹)" type="number" min={0} value={String(travelFee)} onChange={(e) => setTravelFee(Math.max(0, Number(e.target.value)))} />
        <Input label="Advance (₹)" type="number" min={0} value={String(advance)} onChange={(e) => setAdvance(Math.max(0, Number(e.target.value)))} />
      </div>
      <Textarea label="Notes for client" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={save} disabled={saving}>{saving ? "Saving…" : "Save quotation"}</Btn>
        <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
        <span className="ml-auto text-sm">Total <strong className="text-stone-900">{fmtMoney(total)}</strong></span>
      </div>
    </div>
  );
}

function quoteMessage(b: BookingItem, q: Quotation, artistName: string) {
  const lines = [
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
  ];
  return lines.join("\n");
}

// ─── One booking ─────────────────────────────────────────────────────────────
function BookingCard({
  b, services, myArtistId, artistName, showToast, reload, startOpen,
}: {
  b: BookingItem; services: ServiceItem[]; myArtistId: string; artistName: string;
  showToast: (m: string) => void; reload: () => void; startOpen?: boolean;
}) {
  const [open, setOpen] = useState(!!startOpen);
  const [quotes, setQuotes] = useState<Quotation[]>([]);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [quoteMode, setQuoteMode] = useState<{ kind: "new" | "edit" | "revise"; q?: Quotation } | null>(null);
  const [showOldQuotes, setShowOldQuotes] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [details, setDetails] = useState(() => detailState(b));
  const [addingEvent, setAddingEvent] = useState(false);
  const [eventForm, setEventForm] = useState({ title: "", venue: "", dates: [] as string[] });
  const [editingEvent, setEditingEvent] = useState<{ id: string; title: string; date: string; venue: string } | null>(null);
  const [sameDay, setSameDay] = useState<{ items: SameDayItem[]; status?: string; info?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const peopleCount = b.events.reduce((s, e) => s + (e._count?.serviceRecords ?? 0), 0);
  const latestQuote = b.quotations[0];
  const paid = b.invoices.reduce((s, i) => s + i.amountPaid, 0);
  const invoiced = b.invoices.filter((i) => i.status !== "CANCELLED").reduce((s, i) => s + i.grandTotal, 0);

  async function loadQuotes() {
    const r = await api<{ quotations: Quotation[] }>(`/api/quotations?bookingId=${encodeURIComponent(b.id)}`);
    if (r.ok) setQuotes(r.data?.quotations ?? []);
  }
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      const r = await api<{ quotations: Quotation[] }>(`/api/quotations?bookingId=${encodeURIComponent(b.id)}`);
      if (!cancelled && r.ok) setQuotes(r.data?.quotations ?? []);
    })();
    return () => { cancelled = true; };
  }, [open, b.id]);

  async function changeStatus(status: string, forceOverride = false) {
    setBusy(true);
    const r = await api<{ needsConfirmation?: boolean; sameDay?: SameDayItem[] }>("/api/bookings", "PATCH", { bookingId: b.id, status, forceOverride });
    setBusy(false);
    if (r.status === 409 && r.data?.needsConfirmation) {
      setSameDay({ items: r.data.sameDay ?? [], status });
      return;
    }
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    setSameDay(null);
    showToast(status === "CONFIRMED" ? "Booking confirmed" : "Status updated");
    reload();
  }

  async function saveDetails() {
    const r = await api("/api/bookings", "PATCH", {
      bookingId: b.id,
      clientName: details.clientName.trim(),
      clientPhone: details.clientPhone.trim(),
      occasion: details.occasion || null,
      city: details.city || null,
      eventAddress: details.eventAddress || null,
      requirements: details.requirements || null,
      notes: details.notes || null,
      budget: details.budget === "" ? null : Math.max(0, Math.round(Number(details.budget))),
    });
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
    setEditingDetails(false);
    showToast("Booking details saved");
    reload();
  }

  async function addEvents() {
    if (!eventForm.title.trim() || eventForm.dates.length === 0) { showToast("Enter event name and at least one date"); return; }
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
    if (!confirm(`Remove "${title}"? People & services recorded for it will also be removed.`)) return;
    const r = await api("/api/events", "DELETE", { eventId: id });
    if (!r.ok) { showToast(errMsg(r, "Could not remove event")); return; }
    reload();
  }

  async function quoteStatus(q: Quotation, status: "SENT" | "ACCEPTED" | "REJECTED") {
    const r = await api("/api/quotations", "POST", { action: "UPDATE_STATUS", quotationId: q.id, status });
    if (!r.ok) { showToast(errMsg(r, "Could not update quotation")); return; }
    void loadQuotes();
    reload();
  }

  async function createInvoice() {
    const r = await api("/api/invoices", "POST", { bookingId: b.id });
    if (!r.ok) { showToast(errMsg(r, "Could not create invoice")); return; }
    showToast("Invoice created from approved people & services — see Billing");
    reload();
  }

  async function deleteBooking() {
    if (!confirm("Delete this booking? This cannot be undone.")) return;
    const r = await api("/api/bookings", "DELETE", { bookingId: b.id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Booking deleted");
    reload();
  }

  const currentQuotes = quotes.filter((q) => q.status !== "REVISED");
  const oldQuotes = quotes.filter((q) => q.status === "REVISED");

  return (
    <Card className="overflow-hidden">
      {/* Same-day dialog: the artist decides */}
      {sameDay && (
        <Modal onClose={() => setSameDay(null)}>
          <p className="font-bold text-stone-900">{sameDay.info ? "Heads up: other work on these days" : "You already have work on this day"}</p>
          <p className="mt-1 mb-3 text-xs text-stone-500">
            {sameDay.info ? "Saved. This is just for your information." : "You can take more than one client on the same day — it's your choice."}
          </p>
          <SameDayList items={sameDay.items} />
          <div className="mt-4 flex gap-2">
            {sameDay.info ? (
              <Btn onClick={() => setSameDay(null)}>OK</Btn>
            ) : (
              <>
                <Btn disabled={busy} onClick={() => changeStatus(sameDay.status!, true)}>Yes, confirm anyway</Btn>
                <Btn variant="ghost" onClick={() => setSameDay(null)}>Go back</Btn>
              </>
            )}
          </div>
        </Modal>
      )}

      {/* Header */}
      <button onClick={() => setOpen((v) => !v)} className="w-full text-left p-4 sm:p-5 hover:bg-stone-50/40 transition">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-stone-900">{b.clientName}</h3>
              <Badge status={b.status} />
              {b.occasion && <span className="text-xs text-stone-500">{b.occasion}</span>}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-500">
              <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{b.clientPhone}</span>
              {b.city && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{b.city}</span>}
              {peopleCount > 0 && <span className="flex items-center gap-1"><UsersRound className="h-3 w-3" />{peopleCount} people/services</span>}
              {b.budget != null && <span className="flex items-center gap-1"><Wallet className="h-3 w-3" />Budget {fmtMoney(b.budget)}</span>}
              {latestQuote && <span>Quote {fmtMoney(latestQuote.totalAmount)}</span>}
              {paid > 0 && <span className="text-emerald-700">Paid {fmtMoney(paid)}</span>}
            </div>
            {b.events.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {b.events.map((e) => (
                  <span key={e.id} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-0.5 text-xs text-emerald-800">
                    <Calendar className="h-3 w-3" />{e.title} · {fmtDay(e.eventDate)}
                  </span>
                ))}
              </div>
            )}
          </div>
          {open ? <ChevronUp className="h-4 w-4 text-stone-400 mt-1" /> : <ChevronDown className="h-4 w-4 text-stone-400 mt-1" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-stone-100 bg-stone-50/50 p-4 sm:p-5 space-y-6">
          {/* Status */}
          <div>
            <SubTitle>Status</SubTitle>
            <div className="flex flex-wrap gap-2">
              {actionsFor(b.status).map((a) => (
                <Btn key={a.label} variant={a.variant} disabled={busy}
                  onClick={() => { if (a.to === "CANCELLED" && !confirm("Cancel this booking? Helpers booked for it will be released.")) return; void changeStatus(a.to); }}>
                  {a.label}
                </Btn>
              ))}
            </div>
          </div>

          {/* Details */}
          <div>
            <SubTitle action={!editingDetails && <Btn variant="subtle" className="!px-2 !py-1 !text-xs" onClick={() => { setDetails(detailState(b)); setEditingDetails(true); }}><Edit3 className="h-3.5 w-3.5" />Edit</Btn>}>
              Booking details
            </SubTitle>
            {editingDetails ? (
              <div className="rounded-xl border border-stone-200 bg-white p-4 grid gap-3 sm:grid-cols-2">
                <Input label="Client name" value={details.clientName} onChange={(e) => setDetails((p) => ({ ...p, clientName: e.target.value }))} />
                <Input label="Client phone" value={details.clientPhone} onChange={(e) => setDetails((p) => ({ ...p, clientPhone: e.target.value }))} />
                <Input label="Occasion" value={details.occasion} onChange={(e) => setDetails((p) => ({ ...p, occasion: e.target.value }))} />
                <Input label="Client's budget (₹)" type="number" min={0} value={details.budget} onChange={(e) => setDetails((p) => ({ ...p, budget: e.target.value }))} />
                <Input label="City" value={details.city} onChange={(e) => setDetails((p) => ({ ...p, city: e.target.value }))} />
                <Input label="Venue / address" value={details.eventAddress} onChange={(e) => setDetails((p) => ({ ...p, eventAddress: e.target.value }))} />
                <Textarea label="Client requirements" className="sm:col-span-2" value={details.requirements} onChange={(e) => setDetails((p) => ({ ...p, requirements: e.target.value }))} />
                <Textarea label="Private notes" className="sm:col-span-2" rows={2} value={details.notes} onChange={(e) => setDetails((p) => ({ ...p, notes: e.target.value }))} />
                <div className="sm:col-span-2 flex gap-2">
                  <Btn onClick={saveDetails}>Save</Btn>
                  <Btn variant="ghost" onClick={() => setEditingDetails(false)}>Cancel</Btn>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-stone-100 bg-white p-3 grid gap-2 sm:grid-cols-3 text-sm">
                <p><span className="text-xs text-stone-400 block">Budget</span>{b.budget != null ? fmtMoney(b.budget) : "—"}</p>
                <p><span className="text-xs text-stone-400 block">Venue</span>{b.eventAddress || b.city || "—"}</p>
                <p><span className="text-xs text-stone-400 block">Enquiry received</span>{fmt(b.createdAt)}</p>
                {b.requirements && <p className="sm:col-span-3 whitespace-pre-line text-stone-700"><span className="text-xs text-stone-400 block">Requirements</span>{b.requirements}</p>}
                {b.notes && <p className="sm:col-span-3 whitespace-pre-line text-stone-700"><span className="text-xs text-stone-400 block">Private notes</span>{b.notes}</p>}
              </div>
            )}
          </div>

          {/* Events */}
          <div>
            <SubTitle action={<Btn variant="subtle" className="!px-2 !py-1 !text-xs" onClick={() => setAddingEvent((v) => !v)}><Plus className="h-3.5 w-3.5" />Add event</Btn>}>
              Events
            </SubTitle>
            {addingEvent && (
              <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3 mb-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Event name *" value={eventForm.title} onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Haldi, Wedding, Reception" />
                  <Input label="Venue" value={eventForm.venue} onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))} />
                </div>
                <DatesPicker dates={eventForm.dates} onChange={(dates) => setEventForm((p) => ({ ...p, dates }))} />
                <p className="text-xs text-stone-400">Several dates are labelled Day 1/3, Day 2/3…</p>
                <div className="flex gap-2">
                  <Btn onClick={addEvents}>Add</Btn>
                  <Btn variant="ghost" onClick={() => setAddingEvent(false)}>Cancel</Btn>
                </div>
              </div>
            )}
            {b.events.length === 0 ? (
              <p className="text-xs text-stone-400">No event dates yet.</p>
            ) : (
              <div className="rounded-xl border border-stone-200 bg-white divide-y divide-stone-100">
                {b.events.map((e) =>
                  editingEvent?.id === e.id ? (
                    <div key={e.id} className="p-3 grid gap-2 sm:grid-cols-4 items-end">
                      <Input label="Name" value={editingEvent.title} onChange={(ev) => setEditingEvent((p) => p && { ...p, title: ev.target.value })} />
                      <Input label="Date" type="date" value={editingEvent.date} onChange={(ev) => setEditingEvent((p) => p && { ...p, date: ev.target.value })} />
                      <Input label="Venue" value={editingEvent.venue} onChange={(ev) => setEditingEvent((p) => p && { ...p, venue: ev.target.value })} />
                      <div className="flex gap-2">
                        <Btn onClick={saveEvent}>Save</Btn>
                        <Btn variant="ghost" onClick={() => setEditingEvent(null)}>Cancel</Btn>
                      </div>
                    </div>
                  ) : (
                    <div key={e.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                      <Calendar className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-stone-900">{e.title}</p>
                        <p className="text-xs text-stone-500">{fmtDay(e.eventDate)}{e.venue ? ` · ${e.venue}` : ""}{e._count?.serviceRecords ? ` · ${e._count.serviceRecords} people/services` : ""}</p>
                      </div>
                      <button aria-label="Edit event" onClick={() => setEditingEvent({ id: e.id, title: e.title, date: e.eventDate.slice(0, 10), venue: e.venue ?? "" })} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"><Edit3 className="h-3.5 w-3.5" /></button>
                      <button aria-label="Remove event" onClick={() => deleteEvent(e.id, e.title)} className="rounded-lg p-1.5 text-red-400 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          {/* People & services */}
          <div>
            <SubTitle>People & services</SubTitle>
            <PeopleServices mode="main" bookingId={b.id} events={b.events} services={services} myArtistId={myArtistId} showToast={showToast} onRecords={setRecords} />
          </div>

          {/* Quotations */}
          <div>
            <SubTitle action={!quoteMode && <Btn variant="subtle" className="!px-2 !py-1 !text-xs" onClick={() => setQuoteMode({ kind: "new", q: currentQuotes[0] })}><Plus className="h-3.5 w-3.5" />New quotation</Btn>}>
              Quotations
            </SubTitle>
            {quoteMode && (
              <div className="mb-3">
                <QuoteEditor
                  bookingId={b.id}
                  services={services}
                  records={records}
                  initial={quoteMode.q}
                  editingId={quoteMode.kind === "edit" ? quoteMode.q?.id : undefined}
                  showToast={showToast}
                  onCancel={() => setQuoteMode(null)}
                  onSaved={() => { setQuoteMode(null); void loadQuotes(); reload(); }}
                />
              </div>
            )}
            {currentQuotes.length === 0 && !quoteMode && <p className="text-xs text-stone-400">No quotation yet. Tip: add people & services first, then “Fill from people & services”.</p>}
            {currentQuotes.map((q) => (
              <div key={q.id} className="rounded-xl border border-stone-200 bg-white p-4 mb-2">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-sm font-bold text-stone-900">Version {q.version} · {fmtMoney(q.totalAmount)}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge status={q.status} />
                    {q.status === "DRAFT" && <>
                      <Btn variant="ghost" className="!px-2.5 !py-1 !text-xs" onClick={() => setQuoteMode({ kind: "edit", q })}><Edit3 className="h-3.5 w-3.5" />Edit</Btn>
                      <Btn variant="ghost" className="!px-2.5 !py-1 !text-xs" onClick={() => quoteStatus(q, "SENT")}><Send className="h-3.5 w-3.5" />Mark sent</Btn>
                    </>}
                    {q.status === "SENT" && <>
                      <Btn variant="ghost" className="!px-2.5 !py-1 !text-xs" onClick={() => quoteStatus(q, "ACCEPTED")}>Client accepted</Btn>
                      <Btn variant="ghost" className="!px-2.5 !py-1 !text-xs" onClick={() => quoteStatus(q, "REJECTED")}>Client declined</Btn>
                    </>}
                    {q.status !== "DRAFT" && <Btn variant="ghost" className="!px-2.5 !py-1 !text-xs" onClick={() => setQuoteMode({ kind: "revise", q })}><Edit3 className="h-3.5 w-3.5" />Revise</Btn>}
                    <a href={buildWhatsAppShareUrl(b.clientPhone, quoteMessage(b, q, artistName))} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                      <MessageCircle className="h-3.5 w-3.5" />WhatsApp
                    </a>
                  </div>
                </div>
                <div className="text-xs text-stone-600 space-y-1">
                  {q.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-3">
                      <span>{it.serviceName}{it.participant ? ` (${it.participant})` : ""} × {it.quantity}</span>
                      <span className="font-medium">{fmtMoney(it.totalPrice)}</span>
                    </div>
                  ))}
                  {q.discount > 0 && <div className="flex justify-between text-red-500"><span>Discount</span><span>-{fmtMoney(q.discount)}</span></div>}
                  {q.travelFee > 0 && <div className="flex justify-between"><span>Travel</span><span>{fmtMoney(q.travelFee)}</span></div>}
                  {q.advance > 0 && <div className="flex justify-between text-stone-500"><span>Advance to confirm</span><span>{fmtMoney(q.advance)}</span></div>}
                  {q.notes && <p className="pt-1 text-stone-500 whitespace-pre-line">{q.notes}</p>}
                </div>
              </div>
            ))}
            {oldQuotes.length > 0 && (
              <button onClick={() => setShowOldQuotes((v) => !v)} className="text-xs text-stone-500 hover:underline">
                {showOldQuotes ? "Hide" : "Show"} {oldQuotes.length} older version{oldQuotes.length > 1 ? "s" : ""}
              </button>
            )}
            {showOldQuotes && oldQuotes.map((q) => (
              <div key={q.id} className="mt-1 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-500 flex justify-between">
                <span>Version {q.version} · {fmt(q.createdAt)}</span><span>{fmtMoney(q.totalAmount)}</span>
              </div>
            ))}
          </div>

          {/* Billing */}
          <div>
            <SubTitle action={<Btn variant="subtle" className="!px-2 !py-1 !text-xs" onClick={createInvoice}><FileText className="h-3.5 w-3.5" />Invoice from approved people</Btn>}>
              Billing
            </SubTitle>
            {b.invoices.length === 0 ? (
              <p className="text-xs text-stone-400">No invoices yet.</p>
            ) : (
              <div className="space-y-1.5">
                {b.invoices.map((inv) => (
                  <div key={inv.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white border border-stone-200 px-3 py-2 text-xs">
                    <IndianRupee className="h-3.5 w-3.5 text-stone-400" />
                    <span className="font-semibold text-stone-800">{inv.invoiceNumber}</span>
                    <Badge status={inv.status} />
                    <span className="ml-auto">Total {fmtMoney(inv.grandTotal)} · Paid <strong className="text-emerald-700">{fmtMoney(inv.amountPaid)}</strong></span>
                  </div>
                ))}
                <p className="text-xs text-stone-500">Invoiced {fmtMoney(invoiced)} · Collected {fmtMoney(paid)}{b.budget != null ? ` · Budget ${fmtMoney(b.budget)}` : ""}</p>
              </div>
            )}
          </div>

          {b.invoices.length === 0 && !["CONFIRMED", "COMPLETED"].includes(b.status) && (
            <div className="pt-2 border-t border-stone-100">
              <button onClick={deleteBooking} className="text-xs font-semibold text-red-500 hover:underline">Delete booking</button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function detailState(b: BookingItem) {
  return {
    clientName: b.clientName,
    clientPhone: b.clientPhone,
    occasion: b.occasion ?? "",
    city: b.city ?? "",
    eventAddress: b.eventAddress ?? "",
    requirements: b.requirements ?? "",
    notes: b.notes ?? "",
    budget: b.budget != null ? String(b.budget) : "",
  };
}

// ─── Tab ─────────────────────────────────────────────────────────────────────
export default function BookingsTab({
  bookings, services, myArtistId, artistName, showToast, reload, focusBookingId,
}: {
  bookings: BookingItem[]; services: ServiceItem[]; myArtistId: string; artistName: string;
  showToast: (m: string) => void; reload: () => void; focusBookingId?: string | null;
}) {
  const [filter, setFilter] = useState(focusBookingId ? "ALL" : "OPEN");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.key, bookings.filter((b) => f.match(b.status)).length])), [bookings]);
  const q = search.trim().toLowerCase();
  const shown = bookings
    .filter((b) => FILTERS.find((f) => f.key === filter)!.match(b.status))
    .filter((b) => !q || b.clientName.toLowerCase().includes(q) || b.clientPhone.includes(q) || (b.occasion ?? "").toLowerCase().includes(q));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SectionTitle>Bookings</SectionTitle>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone, occasion"
              className="rounded-xl border border-stone-200 bg-white pl-8 pr-3 py-2 text-sm w-56 focus:outline-none focus:border-[#6b0f2b]" />
          </div>
          <Btn onClick={() => setCreating((v) => !v)}><Plus className="h-4 w-4" />New booking</Btn>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            className={`rounded-xl px-3 py-1 text-xs font-semibold transition ${filter === f.key ? "bg-[#6b0f2b] text-white" : "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}>
            {f.label} <span className="opacity-60">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {creating && <NewBookingForm showToast={showToast} onCancel={() => setCreating(false)} onDone={() => { setCreating(false); setFilter("OPEN"); reload(); }} />}

      {shown.length === 0 ? (
        <Card className="p-10 text-center">
          <Calendar className="h-10 w-10 text-stone-300 mx-auto mb-3" />
          <p className="text-stone-500 text-sm">{bookings.length === 0 ? "No bookings yet. Share your booking link or add one yourself." : "Nothing here."}</p>
        </Card>
      ) : (
        shown.map((b) => (
          <BookingCard key={b.id} b={b} services={services} myArtistId={myArtistId} artistName={artistName} showToast={showToast} reload={reload} startOpen={b.id === focusBookingId} />
        ))
      )}
    </div>
  );
}
