"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft, CalendarPlus, ChevronRight, Edit3, ExternalLink, HandHelping, Home, Mail, MapPin, MessageCircle,
  Phone, Plus, ReceiptIndianRupee, Share2, StickyNote, Trash2, Users,
} from "lucide-react";
import { canTransition } from "@/lib/bookingStatus";
import { useBackToClose } from "@/lib/backStack";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";
import PeopleServices from "./PeopleServices";
import NewBookingForm from "./NewBookingForm";
import { pickCurrentBill } from "@/lib/bill";
import type { Section as BookingSection } from "./BookingSheet";
import {
  api, bookingFormLink, errMsg, fmtDay, fmtMoney, shareBookingForm, Btn, Card, DatesPicker, Input, Modal, SameDayList, SearchInput, SectionTitle, Select, STATUS_META, Textarea,
  type ClientBooking, type ClientItem, type CollabItem, type SameDayItem, type ServiceItem,
} from "../_lib/ui";

function clientStats(c: ClientItem) {
  const events = c.bookings.reduce((s, b) => s + b.events.length, 0);
  const people = c.bookings.reduce((s, b) => s + b.events.reduce((x, e) => x + (e._count?.serviceRecords ?? 0), 0), 0);
  const bills = c.bookings.map((b) => pickCurrentBill(b.invoices)).filter((x) => x !== null);
  return {
    events,
    people,
    invoiced: bills.reduce((s, i) => s + i.grandTotal, 0),
    paid: bills.reduce((s, i) => s + i.amountPaid, 0),
  };
}

// ─── Client detail ───────────────────────────────────────────────────────────
type BookingAction = { kind: "event"; booking: ClientBooking } | null;

const STATUS_CHOICES: { value: string; label: string }[] = [
  { value: "NEW_ENQUIRY", label: "Enquiry" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

function statusTone(status: string) {
  if (status === "CONFIRMED") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "COMPLETED") return "border-teal-200 bg-teal-50 text-teal-800";
  if (status === "CANCELLED" || status === "REJECTED") return "border-stone-200 bg-stone-100 text-stone-600";
  return "border-amber-200 bg-amber-50 text-amber-800";
}

/** Status as ONE dropdown — only the moves that make sense are offered. */
function StatusSelect({ status, busy, onChange }: { status: string; busy: boolean; onChange: (to: string) => void }) {
  const options = [
    { value: status, label: STATUS_CHOICES.find((c) => c.value === status)?.label ?? STATUS_META[status]?.label ?? status },
    ...STATUS_CHOICES.filter((c) => c.value !== status && canTransition(status, c.value)),
  ];
  return (
    <Select aria-label="Booking status" value={status} disabled={busy} onChange={(e) => onChange(e.target.value)} className="shrink-0"
      triggerClassName={`inline-flex h-9 items-center gap-1.5 rounded-full border pl-3 pr-2.5 text-sm font-semibold transition disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#c8963e]/50 ${statusTone(status)}`}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </Select>
  );
}

function ClientBookingCard({
  b, services, myArtistId, showToast, reload, onAction, onStatus, onBill, onOpen, busy,
}: {
  b: ClientBooking; services: ServiceItem[]; myArtistId: string; busy: boolean;
  showToast: (m: string) => void; reload: () => void;
  onAction: (a: BookingAction) => void; onStatus: (b: ClientBooking, to: string) => void; onBill: () => void; onOpen: () => void;
}) {
  const bill = pickCurrentBill(b.invoices);
  const paid = bill?.amountPaid ?? 0;
  const closed = b.status === "CANCELLED" || b.status === "REJECTED";
  const accent = b.status === "CONFIRMED" ? "border-l-emerald-500" : b.status === "COMPLETED" ? "border-l-teal-500" : closed ? "border-l-stone-300" : "border-l-amber-400";

  return (
    <article className={`overflow-hidden rounded-2xl border border-l-4 border-stone-200 bg-white shadow-sm ${accent}`}>
      <div className="space-y-3 p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-base font-bold leading-snug text-stone-900">{b.occasion ?? "Event"}</h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-stone-500">
              {b.city && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{b.city}</span>}
              {paid > 0 && <span className="font-semibold text-emerald-700">Paid {fmtMoney(paid)}</span>}
            </p>
          </div>
          <StatusSelect status={b.status} busy={busy} onChange={(to) => onStatus(b, to)} />
        </div>

        {(b.eventAddress || b.requirements || b.notes) && (
          <dl className="space-y-1.5 rounded-xl bg-stone-50 px-3 py-2.5 text-sm">
            {b.eventAddress && <div><dt className="text-xs text-stone-500">Event address</dt><dd className="whitespace-pre-line wrap-break-word text-stone-800">{b.eventAddress}</dd></div>}
            {b.requirements && <div><dt className="text-xs text-stone-500">What they asked for</dt><dd className="whitespace-pre-line wrap-break-word text-stone-800">{b.requirements}</dd></div>}
            {b.notes && <div><dt className="text-xs text-stone-500">Notes</dt><dd className="whitespace-pre-line wrap-break-word text-stone-800">{b.notes}</dd></div>}
          </dl>
        )}

        {/* Events → people made ready (pick the event from the dropdown) */}
        <PeopleServices bookingId={b.id} services={services} myArtistId={myArtistId} showToast={showToast} onEventsChanged={reload} />
      </div>
      {/* Booking actions, always visible */}
      <div className="border-t border-stone-100 bg-stone-50/60">
        <button onClick={onBill} className="flex min-h-12 w-full items-center gap-2 px-3 text-left text-sm hover:bg-stone-50 sm:px-4">
          <ReceiptIndianRupee className="h-4 w-4 shrink-0 text-[#6b0f2b]" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold text-stone-800">Bill & payments</span>
            <span className="block truncate text-xs text-stone-500">
              {bill ? `Total ${fmtMoney(bill.grandTotal)} · paid so far ${fmtMoney(paid)}` : "Made from the people above when you confirm"}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />
        </button>
        <div className="grid grid-cols-2 border-t border-stone-100">
          {[
            { label: "Helpers & details", icon: ExternalLink, run: onOpen },
            { label: "Add event date", icon: CalendarPlus, run: () => onAction({ kind: "event", booking: b }) },
          ].map(({ label, icon: Icon, run }) => (
            <button key={label} onClick={run} className="flex min-h-12 items-center justify-center gap-2 px-2 text-center text-xs font-semibold text-stone-700 hover:bg-stone-50 [&:not(:first-child)]:border-l [&:not(:first-child)]:border-stone-100">
              <Icon className="h-4 w-4 shrink-0 text-[#6b0f2b]" aria-hidden />{label}
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}

function DetailRow({ icon: Icon, label, wide, children }: { icon: typeof Phone; label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 items-start gap-2 ${wide ? "sm:col-span-2" : ""}`} title={label}>
      <dt className="shrink-0 pt-0.5"><Icon className="h-4 w-4 text-stone-400" aria-hidden /><span className="sr-only">{label}</span></dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

function ClientDetail({
  client, services, myArtistId, showToast, reload, onBack, openBooking,
}: {
  client: ClientItem; services: ServiceItem[]; myArtistId: string;
  showToast: (m: string) => void; reload: () => void; onBack: () => void; openBooking: (id: string, section?: BookingSection) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: client.name, phone: client.phone, email: client.email ?? "", city: client.city ?? "", address: client.address ?? "", notes: client.notes ?? "" });
  const [addingEvent, setAddingEvent] = useState(false);
  const [action, setAction] = useState<BookingAction>(null);
  const [eventForm, setEventForm] = useState({ title: "", venue: "", dates: [] as string[] });
  const [sameDay, setSameDay] = useState<{ booking: ClientBooking; items: SameDayItem[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const stats = clientStats(client);
  // Older clients may only have these on a booking they sent; fall back to the newest one.
  const email = client.email ?? client.bookings.find((b) => b.clientEmail)?.clientEmail ?? null;
  const address = client.address ?? client.bookings.find((b) => b.eventAddress)?.eventAddress ?? null;
  const missing = [!email && "email", !client.city && "city", !address && "address"].filter((x): x is string => !!x);

  async function save() {
    if (busy) return;
    setBusy(true);
    const r = await api("/api/clients", "PATCH", { clientId: client.id, ...form });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save client")); return; }
    setEditing(false);
    showToast("Client saved");
    reload();
  }

  async function remove() {
    if (busy || !confirm(`Delete ${client.name}? Their bookings are kept, but unlinked from this client.`)) return;
    setBusy(true);
    const r = await api("/api/clients", "DELETE", { clientId: client.id });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Client deleted");
    onBack();
    reload();
  }

  // Show the new status at once; it is dropped automatically when fresh data
  // arrives (the server status no longer equals `from`), or undone on failure.
  const [optimistic, setOptimistic] = useState<Record<string, { to: string; from: string }>>({});
  const undoOptimistic = (id: string) => setOptimistic((o) => { const next = { ...o }; delete next[id]; return next; });
  const shownStatus = (b: ClientBooking) => (optimistic[b.id]?.from === b.status ? optimistic[b.id].to : b.status);

  async function setStatus(b: ClientBooking, to: string, forceOverride = false) {
    if (to === "CANCELLED" && !confirm("Cancel this booking? Helpers booked for it will be released.")) return;
    setBusy(true);
    setOptimistic((o) => ({ ...o, [b.id]: { to, from: b.status } }));
    const r = await api<{ needsConfirmation?: boolean; sameDay?: SameDayItem[] }>("/api/bookings", "PATCH", { bookingId: b.id, status: to, forceOverride });
    setBusy(false);
    if (r.status === 409 && r.data?.needsConfirmation) { undoOptimistic(b.id); setSameDay({ booking: b, items: r.data.sameDay ?? [] }); return; }
    if (!r.ok) { undoOptimistic(b.id); showToast(errMsg(r, "Could not update")); return; }
    setSameDay(null);
    setAction(null);
    showToast(to === "CONFIRMED" ? "Booking confirmed" : to === "CANCELLED" ? "Booking cancelled" : to === "COMPLETED" ? "Marked as done" : "Updated");
    reload();
  }

  async function addEventDates() {
    if (!action || busy) return;
    if (!eventForm.title.trim() || eventForm.dates.length === 0) { showToast("Enter the event name and pick a date"); return; }
    setBusy(true);
    const r = await api("/api/events", "POST", { bookingId: action.booking.id, titlePrefix: eventForm.title.trim(), dates: eventForm.dates, venue: eventForm.venue || null });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not add event")); return; }
    setAction(null);
    setEventForm({ title: "", venue: "", dates: [] });
    showToast("Event added");
    reload();
  }

  const openAction = (a: BookingAction) => {
    if (a?.kind === "event") setEventForm({ title: a.booking.occasion ?? "", venue: "", dates: [] });
    setAction(a);
  };

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-[#6b0f2b]"><ArrowLeft className="h-4 w-4" />All clients</button>

      {/* Client header */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
          <div className="flex min-w-0 items-center gap-3 lg:flex-1">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6b0f2b] to-[#4a081c] text-xl font-bold text-amber-100">{client.name[0]?.toUpperCase()}</div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold leading-tight text-stone-900 wrap-break-word">{client.name}</h2>
              <p className="mt-0.5 text-sm text-stone-500">
                {client.bookings.length} {client.bookings.length === 1 ? "booking" : "bookings"}
                {client.createdAt && <> · Client since {new Date(client.createdAt).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</>}
              </p>
            </div>
          </div>

          {/* Every saved detail, compact: beside the name on laptops, under it on phones */}
          <dl className="grid min-w-0 gap-x-5 gap-y-1.5 text-sm sm:grid-cols-2 lg:w-[30rem] lg:shrink-0 lg:border-l lg:border-stone-100 lg:pl-6">
            <DetailRow icon={Phone} label="Mobile">
              <a href={`tel:${client.phone}`} className="font-medium text-stone-800 hover:text-[#6b0f2b]">{client.phone}</a>
            </DetailRow>
            {email && (
              <DetailRow icon={Mail} label="Email">
                <a href={`mailto:${email}`} className="block truncate font-medium text-stone-800 hover:text-[#6b0f2b]" title={email}>{email}</a>
              </DetailRow>
            )}
            {client.city && (
              <DetailRow icon={MapPin} label="City / area"><span className="font-medium text-stone-800">{client.city}</span></DetailRow>
            )}
            {address && (
              <DetailRow icon={Home} label="Address">
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([address, client.city].filter(Boolean).join(", "))}`} target="_blank" rel="noopener noreferrer"
                  className="line-clamp-2 wrap-break-word font-medium text-stone-800 hover:text-[#6b0f2b]" title={address}>{address}</a>
              </DetailRow>
            )}
            {client.notes && (
              <DetailRow icon={StickyNote} label="Notes" wide>
                <span className="line-clamp-2 whitespace-pre-line wrap-break-word text-stone-600" title={client.notes}>{client.notes}</span>
              </DetailRow>
            )}
            {missing.length > 0 && (
              <div className="sm:col-span-2">
                <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[#6b0f2b] hover:underline">
                  <Plus className="h-3.5 w-3.5" />Add {missing.join(", ")}
                </button>
              </div>
            )}
          </dl>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          <a href={`tel:${client.phone}`} className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"><Phone className="h-4 w-4 text-[#6b0f2b]" />Call</a>
          <a href={buildWhatsAppShareUrl(client.phone, `Hello ${client.name},`)} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"><MessageCircle className="h-4 w-4 text-emerald-600" />WhatsApp</a>
          <button onClick={() => setEditing(true)} className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"><Edit3 className="h-4 w-4 text-stone-600" />Edit</button>
          <button onClick={remove} className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" />Delete</button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[["Events", String(stats.events)], ["People", String(stats.people)], ["Billed", stats.invoiced ? fmtMoney(stats.invoiced) : "—"]].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-stone-100 bg-stone-50 px-2.5 py-2 min-[360px]:px-3">
              <p className="text-[11px] text-stone-500">{label}</p>
              <p className="truncate text-sm font-bold text-stone-900 min-[360px]:text-base">{value}</p>
            </div>
          ))}
        </div>
        {(stats.invoiced > 0 || stats.paid > 0) && (
          <p className="mt-2 text-xs text-stone-500">Paid so far <span className="font-semibold text-emerald-700">{fmtMoney(stats.paid)}</span>{stats.invoiced > stats.paid ? <> · Remaining <span className="font-semibold text-stone-800">{fmtMoney(stats.invoiced - stats.paid)}</span></> : null}</p>
        )}
      </section>

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-stone-900">Bookings</h3>
        <Btn size="sm" className="min-h-10" onClick={() => setAddingEvent(true)}><Plus className="h-4 w-4" />New occasion</Btn>
      </div>

      {client.bookings.length === 0 ? (
        <button onClick={() => setAddingEvent(true)} className="flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-stone-300 p-8 text-center hover:bg-white">
          <CalendarPlus className="h-7 w-7 text-[#6b0f2b]" />
          <span className="text-sm font-semibold text-stone-800">Add this client&apos;s first event</span>
          <span className="text-xs text-stone-500">Occasion, dates and venue</span>
        </button>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {client.bookings.map((b) => (
            <ClientBookingCard key={b.id} b={{ ...b, status: shownStatus(b) }} services={services} myArtistId={myArtistId} busy={busy} showToast={showToast} reload={reload}
              onAction={openAction} onStatus={(bk, to) => void setStatus(bk, to)} onBill={() => openBooking(b.id, "bill")} onOpen={() => openBooking(b.id)} />
          ))}
        </div>
      )}

      {/* ── dialogs ── */}
      {editing && (
        <Modal onClose={() => setEditing(false)}>
          <p className="pr-12 mb-4 text-lg font-bold text-stone-900">Edit client</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Name" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            <Input label="Phone" type="tel" inputMode="tel" required value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
            <Input label="Address" className="sm:col-span-2" value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} />
            <Textarea label="Notes" className="sm:col-span-2" rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Btn onClick={save}>Save</Btn>
            <Btn variant="ghost" onClick={() => setEditing(false)}>Cancel</Btn>
          </div>
        </Modal>
      )}

      {addingEvent && (
        <Modal onClose={() => setAddingEvent(false)} wide>
          <NewBookingForm client={{ id: client.id, name: client.name, phone: client.phone }} showToast={showToast}
            onCancel={() => setAddingEvent(false)} onDone={() => { setAddingEvent(false); reload(); }} />
        </Modal>
      )}

      {action?.kind === "event" && (
        <Modal onClose={() => setAction(null)}>
          <p className="pr-12 mb-3 text-lg font-bold text-stone-900">Add event date</p>
          <div className="space-y-3">
            <Input label="Event name" value={eventForm.title} onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))} placeholder="Haldi, Sangeet, Wedding…" />
            <Input label="Venue (optional)" value={eventForm.venue} onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))} />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-stone-600">Date(s)</p>
              <DatesPicker dates={eventForm.dates} onChange={(dates) => setEventForm((p) => ({ ...p, dates }))} />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Btn onClick={addEventDates}>Add</Btn>
            <Btn variant="ghost" onClick={() => setAction(null)}>Cancel</Btn>
          </div>
        </Modal>
      )}

      {sameDay && (
        <Modal onClose={() => setSameDay(null)}>
          <p className="pr-12 text-lg font-bold text-stone-900">You already have work on this day</p>
          <p className="mb-3 mt-1 text-sm text-stone-500">You can take more than one client on a day. It&apos;s your choice.</p>
          <SameDayList items={sameDay.items} />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Btn disabled={busy} onClick={() => void setStatus(sameDay.booking, "CONFIRMED", true)}>Confirm anyway</Btn>
            <Btn variant="ghost" onClick={() => setSameDay(null)}>Go back</Btn>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ─── Helper jobs (I was invited by another artist) ───────────────────────────
type HelperClient = {
  key: string; clientName: string; occasion: string | null; city: string | null;
  mainArtist?: { displayName: string; username: string };
  work: string[];
  days: { id: string; title: string; eventDate: string; venue: string | null; assignedWork: string; agreedPay: number; status: string }[];
};

function helperClients(invites: CollabItem[]): HelperClient[] {
  const map = new Map<string, HelperClient>();
  for (const inv of invites) {
    if (inv.status !== "ACCEPTED" && inv.status !== "COMPLETED") continue;
    const key = inv.event.booking?.id ?? inv.event.id;
    const g = map.get(key) ?? {
      key,
      clientName: inv.event.booking?.clientName ?? "Client",
      occasion: inv.event.booking?.occasion ?? null,
      city: inv.event.booking?.city ?? null,
      mainArtist: inv.event.mainArtist,
      work: [],
      days: [],
    };
    g.days.push({ id: inv.id, title: inv.event.title, eventDate: inv.event.eventDate, venue: inv.event.venue, assignedWork: inv.assignedWork, agreedPay: inv.agreedPay, status: inv.status });
    if (!g.work.includes(inv.assignedWork)) g.work.push(inv.assignedWork);
    map.set(key, g);
  }
  return [...map.values()]
    .map((g) => ({ ...g, days: g.days.sort((a, z) => a.eventDate.localeCompare(z.eventDate)) }))
    // Clients with a coming date first, then the most recent past ones.
    .sort((a, z) => nextDate(a).localeCompare(nextDate(z)));
}

const todayIso = () => new Date().toISOString().slice(0, 10);
function nextDate(g: HelperClient) {
  const today = todayIso();
  const coming = g.days.find((d) => d.eventDate.slice(0, 10) >= today);
  // Past-only clients sort after upcoming ones ("~" sorts after digits).
  return coming ? coming.eventDate.slice(0, 10) : `~${g.days[g.days.length - 1]?.eventDate.slice(0, 10) ?? ""}`;
}

/** One helper client on its own page: dates, my work, and the people I made ready. */
function HelperClientDetail({ g, services, myArtistId, showToast, onBack }: {
  g: HelperClient; services: ServiceItem[]; myArtistId: string; showToast: (m: string) => void; onBack: () => void;
}) {
  const today = todayIso();
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="inline-flex min-h-9 items-center gap-1 rounded-lg text-sm font-semibold text-violet-800"><ArrowLeft className="h-4 w-4" />All helper jobs</button>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-xl font-bold text-violet-800">{g.clientName[0]?.toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-xl font-bold leading-tight text-stone-900">{g.clientName}</h2>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-stone-500">
              {g.occasion && <span>{g.occasion}</span>}
              {g.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{g.city}</span>}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-stone-600">
              <HandHelping className="h-4 w-4 shrink-0 text-violet-700" aria-hidden />
              <span>Helping <span className="font-semibold text-stone-800">{g.mainArtist?.displayName}</span>{g.mainArtist?.username ? ` (@${g.mainArtist.username})` : ""}</span>
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-base font-bold text-stone-900">Your days</h3>
        <ul className="mt-2 divide-y divide-stone-100">
          {g.days.map((d) => (
            <li key={d.id} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-stone-800">{d.title} · {fmtDay(d.eventDate)}</p>
                <p className="text-xs text-stone-500">
                  {[d.assignedWork, d.agreedPay ? `Pay ${fmtMoney(d.agreedPay)}` : null, d.venue].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${d.eventDate.slice(0, 10) >= today ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-500"}`}>
                {d.eventDate.slice(0, 10) >= today ? "Coming" : "Done"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-base font-bold text-stone-900">People you made ready</h3>
        <p className="mt-0.5 text-xs text-stone-500">Add the people and services you did. The main artist sees them and approves them.</p>
        <div className="mt-3">
          <PeopleServices bookingId={g.key} services={services} myArtistId={myArtistId} showToast={showToast} />
        </div>
      </section>
    </div>
  );
}

function HelperJobs({ invites, services, myArtistId, showToast }: { invites: CollabItem[]; services: ServiceItem[]; myArtistId: string; showToast: (m: string) => void }) {
  const pendingCount = invites.filter((i) => i.status === "PENDING").length;
  const groups = useMemo(() => helperClients(invites), [invites]);
  const [search, setSearch] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  // On phones the helper client opens as its own screen: back returns to the list.
  useBackToClose(!!openKey, () => setOpenKey(null));

  const open = groups.find((g) => g.key === openKey) ?? null;
  if (open) {
    return <HelperClientDetail key={open.key} g={open} services={services} myArtistId={myArtistId} showToast={showToast} onBack={() => setOpenKey(null)} />;
  }

  const q = search.trim().toLowerCase();
  const shown = groups.filter((g) => !q || g.clientName.toLowerCase().includes(q) || (g.mainArtist?.displayName ?? "").toLowerCase().includes(q) || (g.occasion ?? "").toLowerCase().includes(q));
  const today = todayIso();

  return (
    <div className="space-y-3">
      {pendingCount > 0 && (
        <p className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {pendingCount} invitation{pendingCount > 1 ? "s are" : " is"} waiting for your answer in the Helpers tab.
        </p>
      )}
      {groups.length === 0 ? (
        <Card className="p-10 text-center">
          <HandHelping className="mx-auto mb-3 h-10 w-10 text-stone-300" />
          <p className="text-sm text-stone-500">No helper jobs yet. When another artist invites you and you accept, their client shows here.</p>
        </Card>
      ) : (
        <>
          <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search client or artist" aria-label="Search helper jobs" />
          {shown.length === 0 ? (
            <Card className="p-8 text-center text-sm text-stone-500">No helper job matches your search.</Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((g) => {
                const coming = g.days.find((d) => d.eventDate.slice(0, 10) >= today);
                return (
                  <button key={g.key} onClick={() => setOpenKey(g.key)} className="rounded-2xl text-left">
                    <Card className="h-full p-4 transition hover:border-violet-300">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100">
                          <span className="text-sm font-bold text-violet-800">{g.clientName[0]?.toUpperCase()}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-stone-900">{g.clientName}</p>
                          <p className="mt-0.5 truncate text-xs text-stone-500">Helping {g.mainArtist?.displayName}{g.occasion ? ` · ${g.occasion}` : ""}</p>
                        </div>
                        <ChevronRight className="mt-2.5 h-4 w-4 shrink-0 text-stone-300" aria-hidden />
                      </div>
                      {coming && <p className="mt-3 border-t border-stone-100 pt-2.5 text-xs font-medium text-emerald-700">Date: {fmtDay(coming.eventDate)}</p>}
                    </Card>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── Tab ─────────────────────────────────────────────────────────────────────
export default function ClientsTab({
  clients, receivedInvites, services, myArtistId, artist, showToast, reload, openBooking,
}: {
  clients: ClientItem[]; receivedInvites: CollabItem[]; services: ServiceItem[]; myArtistId: string;
  /** For the "Send booking link" button. */
  artist: { displayName: string; username: string };
  showToast: (m: string) => void; reload: () => void; openBooking: (bookingId: string, section?: BookingSection) => void;
}) {
  const [view, setView] = useState<"mine" | "helper">("mine");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // On phones a client opens as its own screen: back returns to the list.
  useBackToClose(!!selectedId, () => setSelectedId(null));
  const [showForm, setShowForm] = useState(false);

  const helperCount = receivedInvites.filter((i) => i.status === "ACCEPTED" || i.status === "COMPLETED").length;
  const selected = clients.find((c) => c.id === selectedId) ?? null;
  const q = search.trim().toLowerCase();
  const filtered = clients.filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));

  if (view === "mine" && selected) {
    return (
      <ClientDetail key={selected.id} client={selected} services={services} myArtistId={myArtistId} showToast={showToast} reload={reload}
        onBack={() => setSelectedId(null)} openBooking={openBooking} />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <SectionTitle>Clients</SectionTitle>
        </div>
        <div className="w-full sm:w-auto sm:ml-auto flex gap-1 rounded-xl border border-stone-200 bg-white p-1">
          <button onClick={() => setView("mine")} className={`flex-1 sm:flex-none rounded-lg px-3 py-2 text-xs font-semibold ${view === "mine" ? "bg-[#6b0f2b] text-white" : "text-stone-600"}`}>
            <Users className="inline h-3.5 w-3.5 mr-1" />My clients ({clients.length})
          </button>
          <button onClick={() => setView("helper")} className={`flex-1 sm:flex-none rounded-lg px-3 py-2 text-xs font-semibold ${view === "helper" ? "bg-[#6b0f2b] text-white" : "text-stone-600"}`}>
            <HandHelping className="inline h-3.5 w-3.5 mr-1" />Helper jobs ({helperCount})
          </button>
        </div>
      </div>

      {view === "helper" ? (
        <HelperJobs invites={receivedInvites} services={services} myArtistId={myArtistId} showToast={showToast} />
      ) : (
        <>
          {/* Two ways to get a client in: add them yourself, or send your booking form link. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Btn onClick={() => setShowForm(true)}><Plus className="h-4 w-4" />Add client</Btn>
            <Btn variant="ghost" onClick={() => void shareBookingForm(artist.displayName, bookingFormLink(artist.username), showToast)}>
              <Share2 className="h-4 w-4" />Send booking link
            </Btn>
          </div>
          <p className="-mt-2 text-xs text-stone-500">
            The client fills in their dates, venue and services, and appears here as a new enquiry.
          </p>
          <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or phone" aria-label="Search clients" />

          {showForm && (
            <Modal onClose={() => setShowForm(false)} wide>
              <NewBookingForm title="New client" showToast={showToast} onCancel={() => setShowForm(false)}
                onDone={({ clientId }) => { setShowForm(false); if (clientId) setSelectedId(clientId); reload(); }} />
            </Modal>
          )}

          {filtered.length === 0 ? (
            <Card className="p-10 text-center">
              <Users className="h-10 w-10 text-stone-300 mx-auto mb-3" />
              <p className="text-stone-500 text-sm">{search ? "No clients match your search." : "No clients yet."}</p>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((c) => {
                const next = c.bookings.flatMap((b) => b.events).map((e) => e.eventDate).filter((d) => d.slice(0, 10) >= new Date().toISOString().slice(0, 10)).sort()[0];
                return (
                  <button key={c.id} onClick={() => setSelectedId(c.id)} className="rounded-2xl text-left">
                    <Card className="p-4 h-full hover:border-[#c8963e]/50 transition">
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-full bg-[#6b0f2b]/10 flex items-center justify-center flex-shrink-0">
                          <span className="text-sm font-bold text-[#6b0f2b]">{c.name[0]?.toUpperCase()}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-stone-900 truncate">{c.name}</p>
                          <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5"><Phone className="h-3 w-3" />{c.phone}</p>
                          {c.city && <p className="text-xs text-stone-400 flex items-center gap-1 mt-0.5"><MapPin className="h-3 w-3" />{c.city}</p>}
                        </div>
                      </div>
                      {next && <p className="mt-3 pt-2.5 border-t border-stone-100 text-xs font-medium text-emerald-700">Date: {fmtDay(next)}</p>}
                    </Card>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
