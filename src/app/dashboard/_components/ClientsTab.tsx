"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft, CalendarCheck, CalendarPlus, ChevronDown, Edit3, ExternalLink, HandHelping, MapPin, MessageCircle, MoreHorizontal,
  Phone, Plus, RotateCcw, Search, Sparkles, Trash2, UserPlus, Users, UsersRound, Wallet, XCircle,
} from "lucide-react";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";
import PeopleServices from "./PeopleServices";
import NewBookingForm from "./NewBookingForm";
import {
  api, errMsg, fmtDay, fmtMoney, Badge, Btn, Card, DatesPicker, Input, Modal, SameDayList, SectionTitle, Textarea,
  type ClientBooking, type ClientItem, type CollabItem, type SameDayItem, type ServiceItem,
} from "../_lib/ui";

function clientStats(c: ClientItem) {
  const events = c.bookings.reduce((s, b) => s + b.events.length, 0);
  const people = c.bookings.reduce((s, b) => s + b.events.reduce((x, e) => x + (e._count?.serviceRecords ?? 0), 0), 0);
  const budget = c.bookings.reduce((s, b) => s + (b.budget ?? 0), 0);
  const live = c.bookings.flatMap((b) => b.invoices.filter((i) => i.status !== "CANCELLED"));
  return {
    events,
    people,
    budget,
    invoiced: live.reduce((s, i) => s + i.grandTotal, 0),
    paid: live.reduce((s, i) => s + i.amountPaid, 0),
  };
}

// ─── Client detail ───────────────────────────────────────────────────────────
type BookingAction = { kind: "budget" | "event" | "more"; booking: ClientBooking } | null;

function ClientBookingCard({
  b, services, myArtistId, showToast, reload, openBooking, onAction, onStatus, busy,
}: {
  b: ClientBooking; services: ServiceItem[]; myArtistId: string; busy: boolean;
  showToast: (m: string) => void; reload: () => void; openBooking: (id: string) => void;
  onAction: (a: BookingAction) => void; onStatus: (b: ClientBooking, to: string) => void;
}) {
  const [showPeople, setShowPeople] = useState(false);
  const [signal, setSignal] = useState(0);
  const people = b.events.reduce((s, e) => s + (e._count?.serviceRecords ?? 0), 0);
  const paid = b.invoices.filter((i) => i.status !== "CANCELLED").reduce((s, i) => s + i.amountPaid, 0);
  const closed = b.status === "CANCELLED" || b.status === "REJECTED";
  const accent = b.status === "CONFIRMED" ? "border-l-emerald-500" : b.status === "COMPLETED" ? "border-l-teal-500" : closed ? "border-l-stone-300" : "border-l-amber-400";

  return (
    <article className={`@container overflow-hidden rounded-2xl border border-l-4 border-stone-200 bg-white shadow-sm ${accent}`}>
      <div className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold leading-snug text-stone-900">{b.occasion ?? "Event"}</h3>
            {b.city && <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500"><MapPin className="h-3 w-3" />{b.city}</p>}
          </div>
          <Badge status={b.status} />
        </div>

        {/* Event dates */}
        {b.events.length === 0 ? (
          <button onClick={() => onAction({ kind: "event", booking: b })} className="w-full rounded-xl border border-dashed border-stone-300 py-2.5 text-sm font-semibold text-[#6b0f2b]">+ Add event date</button>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4 no-scrollbar">
            <div className="flex gap-2">
              {b.events.map((e) => (
                <div key={e.id} className="flex shrink-0 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 py-1.5 pl-1.5 pr-3">
                  <div className="flex h-9 w-9 flex-col items-center justify-center rounded-lg bg-white text-[#6b0f2b] shadow-sm">
                    <span className="text-sm font-bold leading-none">{new Date(e.eventDate).getUTCDate()}</span>
                    <span className="text-[9px] font-semibold uppercase">{new Date(e.eventDate).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}</span>
                  </div>
                  <div className="max-w-[10rem]">
                    <p className="truncate text-xs font-semibold text-stone-800">{e.title}</p>
                    <p className="text-[11px] text-stone-500">{(e._count?.serviceRecords ?? 0)} people</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Numbers */}
        <div className="grid grid-cols-3 divide-x divide-stone-100 rounded-xl bg-stone-50 py-2 text-center">
          <div><p className="text-[11px] text-stone-500">People</p><p className="text-sm font-bold text-stone-900">{people}</p></div>
          <button onClick={() => onAction({ kind: "budget", booking: b })} className="group">
            <p className="text-[11px] text-stone-500">Budget</p>
            <p className="text-sm font-bold text-stone-900 group-hover:text-[#6b0f2b]">{b.budget != null ? fmtMoney(b.budget) : <span className="text-[#6b0f2b]">+ Add</span>}</p>
          </button>
          <div><p className="text-[11px] text-stone-500">Paid</p><p className="text-sm font-bold text-emerald-700">{fmtMoney(paid)}</p></div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
          <Btn size="sm" className="min-h-10 whitespace-nowrap" onClick={() => openBooking(b.id)}><ExternalLink className="h-3.5 w-3.5" />Open booking</Btn>
          <Btn size="sm" variant="ghost" className="min-h-10" onClick={() => { setShowPeople(true); setSignal((n) => n + 1); }}><UserPlus className="h-3.5 w-3.5" />Add people</Btn>
          {closed ? (
            <Btn size="sm" variant="ghost" className="min-h-10" disabled={busy} onClick={() => onStatus(b, "NEW_ENQUIRY")}><RotateCcw className="h-3.5 w-3.5" />Reopen</Btn>
          ) : b.status === "CONFIRMED" ? (
            <Btn size="sm" variant="ghost" className="min-h-10" disabled={busy} onClick={() => onStatus(b, "COMPLETED")}><Sparkles className="h-3.5 w-3.5" />Mark done</Btn>
          ) : b.status === "COMPLETED" ? (
            <Btn size="sm" variant="ghost" className="min-h-10" onClick={() => onAction({ kind: "event", booking: b })}><CalendarPlus className="h-3.5 w-3.5" />Add date</Btn>
          ) : (
            <button disabled={busy} onClick={() => onStatus(b, "CONFIRMED")}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50">
              <CalendarCheck className="h-3.5 w-3.5" />Confirm
            </button>
          )}
          <Btn size="sm" variant="ghost" className="min-h-10" onClick={() => onAction({ kind: "more", booking: b })}><MoreHorizontal className="h-3.5 w-3.5" />More</Btn>
        </div>
      </div>

      {/* People made ready */}
      <button onClick={() => setShowPeople((v) => !v)} className="flex w-full items-center justify-between border-t border-stone-100 bg-stone-50/60 px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50">
        <span className="flex items-center gap-2"><UsersRound className="h-4 w-4 text-[#6b0f2b]" />People made ready{people ? ` (${people})` : ""}</span>
        <ChevronDown className={`h-4 w-4 text-stone-400 transition ${showPeople ? "rotate-180" : ""}`} />
      </button>
      {showPeople && (
        <div className="border-t border-stone-100 bg-stone-50/50 p-3 sm:p-4">
          <PeopleServices bookingId={b.id} services={services} myArtistId={myArtistId} showToast={showToast} onEventsChanged={reload} openSignal={signal} />
        </div>
      )}
    </article>
  );
}

function ClientDetail({
  client, services, myArtistId, showToast, reload, onBack, openBooking,
}: {
  client: ClientItem; services: ServiceItem[]; myArtistId: string;
  showToast: (m: string) => void; reload: () => void; onBack: () => void; openBooking: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: client.name, phone: client.phone, email: client.email ?? "", city: client.city ?? "", address: client.address ?? "", notes: client.notes ?? "" });
  const [addingEvent, setAddingEvent] = useState(false);
  const [action, setAction] = useState<BookingAction>(null);
  const [budget, setBudget] = useState("");
  const [eventForm, setEventForm] = useState({ title: "", venue: "", dates: [] as string[] });
  const [sameDay, setSameDay] = useState<{ booking: ClientBooking; items: SameDayItem[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const stats = clientStats(client);

  async function save() {
    const r = await api("/api/clients", "PATCH", { clientId: client.id, ...form });
    if (!r.ok) { showToast(errMsg(r, "Could not save client")); return; }
    setEditing(false);
    showToast("Client saved");
    reload();
  }

  async function remove() {
    if (!confirm(`Delete ${client.name}? Their bookings are kept, but unlinked from this client.`)) return;
    const r = await api("/api/clients", "DELETE", { clientId: client.id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Client deleted");
    onBack();
    reload();
  }

  async function setStatus(b: ClientBooking, to: string, forceOverride = false) {
    if (to === "CANCELLED" && !confirm("Cancel this booking? Helpers booked for it will be released.")) return;
    setBusy(true);
    const r = await api<{ needsConfirmation?: boolean; sameDay?: SameDayItem[] }>("/api/bookings", "PATCH", { bookingId: b.id, status: to, forceOverride });
    setBusy(false);
    if (r.status === 409 && r.data?.needsConfirmation) { setSameDay({ booking: b, items: r.data.sameDay ?? [] }); return; }
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    setSameDay(null);
    setAction(null);
    showToast(to === "CONFIRMED" ? "Booking confirmed" : to === "CANCELLED" ? "Booking cancelled" : to === "COMPLETED" ? "Marked as done" : "Updated");
    reload();
  }

  async function saveBudget() {
    if (!action) return;
    const r = await api("/api/bookings", "PATCH", { bookingId: action.booking.id, budget: budget === "" ? null : Math.max(0, Math.round(Number(budget))) });
    if (!r.ok) { showToast(errMsg(r, "Could not save budget")); return; }
    setAction(null);
    showToast("Budget saved");
    reload();
  }

  async function addEventDates() {
    if (!action) return;
    if (!eventForm.title.trim() || eventForm.dates.length === 0) { showToast("Enter the event name and pick a date"); return; }
    const r = await api("/api/events", "POST", { bookingId: action.booking.id, titlePrefix: eventForm.title.trim(), dates: eventForm.dates, venue: eventForm.venue || null });
    if (!r.ok) { showToast(errMsg(r, "Could not add event")); return; }
    setAction(null);
    setEventForm({ title: "", venue: "", dates: [] });
    showToast("Event added");
    reload();
  }

  const openAction = (a: BookingAction) => {
    if (a?.kind === "budget") setBudget(a.booking.budget != null ? String(a.booking.budget) : "");
    if (a?.kind === "event") setEventForm({ title: a.booking.occasion ?? "", venue: "", dates: [] });
    setAction(a);
  };

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-[#6b0f2b]"><ArrowLeft className="h-4 w-4" />All clients</button>

      {/* Client header */}
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6b0f2b] to-[#4a081c] text-xl font-bold text-amber-100">{client.name[0]?.toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight text-stone-900 break-words">{client.name}</h2>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-stone-500">
              <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{client.phone}</span>
              {client.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{client.city}</span>}
            </div>
            {client.notes && <p className="mt-2 whitespace-pre-line text-sm text-stone-600">{client.notes}</p>}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2">
          <a href={`tel:${client.phone}`} className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"><Phone className="h-4 w-4 text-[#6b0f2b]" />Call</a>
          <a href={buildWhatsAppShareUrl(client.phone, `Hello ${client.name},`)} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"><MessageCircle className="h-4 w-4 text-emerald-600" />WhatsApp</a>
          <button onClick={() => setEditing(true)} className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"><Edit3 className="h-4 w-4 text-stone-600" />Edit</button>
          <button onClick={remove} className="flex flex-col items-center gap-1 rounded-xl bg-stone-50 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" />Delete</button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[["Events", String(stats.events)], ["People", String(stats.people)], ["Budget", stats.budget ? fmtMoney(stats.budget) : "—"]].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-stone-100 bg-stone-50 px-3 py-2">
              <p className="text-[11px] text-stone-500">{label}</p>
              <p className="truncate text-base font-bold text-stone-900">{value}</p>
            </div>
          ))}
        </div>
        {(stats.invoiced > 0 || stats.paid > 0) && (
          <p className="mt-2 text-xs text-stone-500">Billed {fmtMoney(stats.invoiced)} · Received <span className="font-semibold text-emerald-700">{fmtMoney(stats.paid)}</span>{stats.invoiced > stats.paid ? <> · Due <span className="font-semibold text-red-600">{fmtMoney(stats.invoiced - stats.paid)}</span></> : null}</p>
        )}
      </section>

      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-stone-900">Bookings & events</h3>
        <Btn size="sm" className="min-h-10" onClick={() => setAddingEvent(true)}><Plus className="h-4 w-4" />New booking</Btn>
      </div>

      {client.bookings.length === 0 ? (
        <button onClick={() => setAddingEvent(true)} className="flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-stone-300 p-8 text-center hover:bg-white">
          <CalendarPlus className="h-7 w-7 text-[#6b0f2b]" />
          <span className="text-sm font-semibold text-stone-800">Add this client&apos;s first event</span>
          <span className="text-xs text-stone-500">Occasion, dates, venue and budget</span>
        </button>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {client.bookings.map((b) => (
            <ClientBookingCard key={b.id} b={b} services={services} myArtistId={myArtistId} busy={busy} showToast={showToast} reload={reload}
              openBooking={openBooking} onAction={openAction} onStatus={(bk, to) => void setStatus(bk, to)} />
          ))}
        </div>
      )}

      {/* ── dialogs ── */}
      {editing && (
        <Modal onClose={() => setEditing(false)}>
          <p className="mb-4 text-lg font-bold text-stone-900">Edit client</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            <Input label="Phone" type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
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

      {action?.kind === "budget" && (
        <Modal onClose={() => setAction(null)}>
          <p className="text-lg font-bold text-stone-900">Client&apos;s budget</p>
          <p className="mb-3 text-sm text-stone-500">{action.booking.occasion ?? "Event"}</p>
          <Input label="Budget ₹" type="number" inputMode="numeric" min={0} autoFocus value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 50000" />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Btn onClick={saveBudget}>Save</Btn>
            <Btn variant="ghost" onClick={() => setAction(null)}>Cancel</Btn>
          </div>
        </Modal>
      )}

      {action?.kind === "event" && (
        <Modal onClose={() => setAction(null)}>
          <p className="mb-3 text-lg font-bold text-stone-900">Add event date</p>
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

      {action?.kind === "more" && (
        <Modal onClose={() => setAction(null)}>
          <p className="text-lg font-bold text-stone-900">{action.booking.occasion ?? "Booking"}</p>
          <p className="mb-3 text-sm text-stone-500">{client.name}</p>
          <ul className="overflow-hidden rounded-2xl border border-stone-200 divide-y divide-stone-100">
            {[
              { label: "Open full booking", hint: "Quote, payments, helpers", icon: ExternalLink, onClick: () => { setAction(null); openBooking(action.booking.id); } },
              { label: "Add event date", hint: "Another function or day", icon: CalendarPlus, onClick: () => openAction({ kind: "event", booking: action.booking }) },
              { label: action.booking.budget != null ? "Change budget" : "Add budget", hint: action.booking.budget != null ? fmtMoney(action.booking.budget) : "Client's budget", icon: Wallet, onClick: () => openAction({ kind: "budget", booking: action.booking }) },
            ].map((it) => (
              <li key={it.label}>
                <button onClick={it.onClick} className="flex min-h-14 w-full items-center gap-3 px-4 text-left hover:bg-stone-50">
                  <it.icon className="h-5 w-5 text-[#6b0f2b]" />
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-stone-900">{it.label}</span><span className="block truncate text-xs text-stone-500">{it.hint}</span></span>
                </button>
              </li>
            ))}
            {action.booking.status !== "CANCELLED" && action.booking.status !== "REJECTED" && action.booking.status !== "COMPLETED" && (
              <li>
                <button disabled={busy} onClick={() => void setStatus(action.booking, "CANCELLED")} className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-red-600 hover:bg-red-50">
                  <XCircle className="h-5 w-5" /><span className="text-sm font-semibold">Cancel booking</span>
                </button>
              </li>
            )}
          </ul>
          <Btn variant="ghost" className="mt-3 w-full" onClick={() => setAction(null)}>Close</Btn>
        </Modal>
      )}

      {sameDay && (
        <Modal onClose={() => setSameDay(null)}>
          <p className="text-lg font-bold text-stone-900">You already have work on this day</p>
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
function HelperJobs({ invites, services, myArtistId, showToast }: { invites: CollabItem[]; services: ServiceItem[]; myArtistId: string; showToast: (m: string) => void }) {
  const accepted = invites.filter((i) => i.status === "ACCEPTED" || i.status === "COMPLETED");
  const pendingCount = invites.filter((i) => i.status === "PENDING").length;

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; clientName: string; occasion: string | null; city: string | null; mainArtist?: { displayName: string; username: string }; work: string[]; events: CollabItem["event"][] }>();
    for (const inv of accepted) {
      const key = inv.event.booking?.id ?? inv.event.id;
      const g = map.get(key) ?? {
        key,
        clientName: inv.event.booking?.clientName ?? "Client",
        occasion: inv.event.booking?.occasion ?? null,
        city: inv.event.booking?.city ?? null,
        mainArtist: inv.event.mainArtist,
        work: [],
        events: [],
      };
      g.events.push(inv.event);
      if (!g.work.includes(inv.assignedWork)) g.work.push(inv.assignedWork);
      map.set(key, g);
    }
    return [...map.values()].map((g) => ({ ...g, events: g.events.sort((a, z) => a.eventDate.localeCompare(z.eventDate)) }));
  }, [accepted]);

  return (
    <div className="space-y-3">
      <p className="text-xs text-stone-500">
        Clients of other artists you are helping. Add the people you made ready and the services you did — the main artist sees them in their client record and approves them.
      </p>
      {pendingCount > 0 && (
        <p className="text-xs rounded-xl bg-amber-50 border border-amber-100 text-amber-800 px-3 py-2">
          {pendingCount} invitation{pendingCount > 1 ? "s are" : " is"} waiting for your answer in the Helpers tab.
        </p>
      )}
      {groups.length === 0 ? (
        <Card className="p-8 text-center text-sm text-stone-500">No accepted helper jobs yet.</Card>
      ) : (
        groups.map((g) => (
          <Card key={g.key} className="overflow-hidden">
            <div className="p-4 border-b border-stone-100">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-stone-900">{g.clientName}</p>
                {g.occasion && <span className="text-xs text-stone-500">{g.occasion}</span>}
                {g.city && <span className="text-xs text-stone-500 flex items-center gap-1"><MapPin className="h-3 w-3" />{g.city}</span>}
              </div>
              <p className="mt-0.5 text-xs text-stone-500">
                Main artist: <span className="font-semibold text-stone-700">{g.mainArtist?.displayName}</span> (@{g.mainArtist?.username}) · Your work: {g.work.join(", ")}
              </p>
            </div>
            <div className="p-4 bg-stone-50/50">
              <PeopleServices bookingId={g.key} services={services} myArtistId={myArtistId} showToast={showToast} />
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

// ─── Tab ─────────────────────────────────────────────────────────────────────
export default function ClientsTab({
  clients, receivedInvites, services, myArtistId, showToast, reload, openBooking,
}: {
  clients: ClientItem[]; receivedInvites: CollabItem[]; services: ServiceItem[]; myArtistId: string;
  showToast: (m: string) => void; reload: () => void; openBooking: (bookingId: string) => void;
}) {
  const [view, setView] = useState<"mine" | "helper">("mine");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", city: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const helperCount = receivedInvites.filter((i) => i.status === "ACCEPTED" || i.status === "COMPLETED").length;
  const selected = clients.find((c) => c.id === selectedId) ?? null;
  const q = search.trim().toLowerCase();
  const filtered = clients.filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));

  async function addClient(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const r = await api<{ client: { id: string } }>("/api/clients", "POST", form);
    setSaving(false);
    if (!r.ok || !r.data?.client) { showToast(errMsg(r, "Could not add client")); return; }
    showToast("Client added — now add their event");
    setShowForm(false);
    setForm({ name: "", phone: "", email: "", city: "", notes: "" });
    setSelectedId(r.data.client.id);
    reload();
  }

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
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[12rem]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or phone" type="search"
                className="h-11 w-full rounded-xl border border-stone-200 bg-white pl-8 pr-3 text-base sm:text-sm focus:outline-none focus:border-[#6b0f2b]" />
            </div>
            <Btn onClick={() => setShowForm((v) => !v)}><Plus className="h-4 w-4" />Add client</Btn>
          </div>

          {showForm && (
            <Card className="p-5">
              <form onSubmit={addClient} className="grid gap-3 sm:grid-cols-2">
                <Input label="Full name *" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Priya Shah" />
                <Input label="Phone *" required type="tel" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} placeholder="9876543210" />
                <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
                <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
                <Textarea label="Notes" className="sm:col-span-2" rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
                <div className="sm:col-span-2 flex gap-2">
                  <Btn type="submit" disabled={saving}>{saving ? "Saving…" : "Save client"}</Btn>
                  <Btn variant="ghost" onClick={() => setShowForm(false)}>Cancel</Btn>
                </div>
              </form>
            </Card>
          )}

          {filtered.length === 0 ? (
            <Card className="p-10 text-center">
              <Users className="h-10 w-10 text-stone-300 mx-auto mb-3" />
              <p className="text-stone-500 text-sm">{search ? "No clients match your search." : "No clients yet."}</p>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((c) => {
                const s = clientStats(c);
                const next = c.bookings.flatMap((b) => b.events).map((e) => e.eventDate).filter((d) => d.slice(0, 10) >= new Date().toISOString().slice(0, 10)).sort()[0];
                return (
                  <button key={c.id} onClick={() => setSelectedId(c.id)} className="text-left">
                    <Card className="p-4 h-full hover:border-[#c8963e]/50 transition">
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-full bg-[#6b0f2b]/10 flex items-center justify-center flex-shrink-0">
                          <span className="text-sm font-bold text-[#6b0f2b]">{c.name[0]?.toUpperCase()}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-stone-900 truncate">{c.name}</p>
                          <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5"><Phone className="h-3 w-3" />{c.phone}</p>
                          {c.city && <p className="text-xs text-stone-400 flex items-center gap-1"><MapPin className="h-3 w-3" />{c.city}</p>}
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-stone-100 grid grid-cols-3 gap-1 text-center">
                        <div><p className="text-sm font-bold text-stone-900">{s.events}</p><p className="text-[10px] text-stone-500">events</p></div>
                        <div><p className="text-sm font-bold text-stone-900">{s.people}</p><p className="text-[10px] text-stone-500">people/services</p></div>
                        <div><p className="text-sm font-bold text-stone-900">{s.budget ? fmtMoney(s.budget) : "—"}</p><p className="text-[10px] text-stone-500">budget</p></div>
                      </div>
                      {next && <p className="mt-2 text-xs text-emerald-700">Next: {fmtDay(next)}</p>}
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
