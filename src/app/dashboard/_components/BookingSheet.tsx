"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Bell, Edit3, MapPin, MessageCircle, Phone, Plus, Trash2, UserPlus, X } from "lucide-react";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";
import { pickCurrentBill } from "@/lib/bill";
import { useBackToClose } from "@/lib/backStack";
import HelperPicker from "./HelperPicker";
import PeopleServices from "./PeopleServices";
import BillSection, { type BillArtist } from "./BillSection";
import StatusPanel from "./StatusPanel";
import ReminderSheet from "./ReminderSheet";
import {
  api, errMsg, fmt, fmtDay, fmtMoney, Badge, Btn, DatesPicker, Input, Modal, SameDayList, Segmented, Textarea,
  type BookingItem, type CollabItem, type SameDayItem, type ServiceItem,
} from "../_lib/ui";

/**
 * Everything about one booking in one place:
 * Details (status, client, events) · People · Bill · Helpers.
 * Full screen on phones, a large panel on desktop.
 */

export type Section = "details" | "people" | "bill" | "helpers";

function detailState(b: BookingItem) {
  return {
    clientName: b.clientName, clientPhone: b.clientPhone, occasion: b.occasion ?? "", city: b.city ?? "",
    eventAddress: b.eventAddress ?? "", requirements: b.requirements ?? "", notes: b.notes ?? "",
  };
}

// ─── Sheet ───────────────────────────────────────────────────────────────────
export default function BookingSheet({
  b, services, myArtistId, artist, sentInvites, showToast, reload, onClose, onEditPaymentDetails, initialSection = "details",
}: {
  b: BookingItem; services: ServiceItem[]; myArtistId: string; artist: BillArtist; sentInvites: CollabItem[];
  showToast: (m: string) => void; reload: () => void; onClose: () => void; onEditPaymentDetails?: () => void; initialSection?: Section;
}) {
  const artistName = artist.displayName;
  useBackToClose(true, onClose);
  const [section, setSection] = useState<Section>(initialSection);
  const [editingDetails, setEditingDetails] = useState(false);
  const [details, setDetails] = useState(() => detailState(b));
  const [addingEvent, setAddingEvent] = useState(false);
  const [eventForm, setEventForm] = useState({ title: "", venue: "", dates: [] as string[] });
  const [editingEvent, setEditingEvent] = useState<{ id: string; title: string; date: string; venue: string } | null>(null);
  const [sameDay, setSameDay] = useState<{ items: SameDayItem[]; status?: string; info?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [helperForm, setHelperForm] = useState({ open: false, username: "", work: "", pay: "", eventIds: [] as string[] });
  const [reminder, setReminder] = useState<"event" | "payment" | null>(null);

  // Lock page scroll behind the sheet; close with the Escape key.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  const peopleCount = b.events.reduce((s, e) => s + (e._count?.serviceRecords ?? 0), 0);
  const bill = pickCurrentBill(b.invoices);
  const paid = bill?.amountPaid ?? 0;
  const pending = bill ? Math.max(0, bill.grandTotal - paid) : 0;
  const myInvites = sentInvites.filter((i) => i.event.booking?.id === b.id);
  // One card per helper, their days listed underneath in date order.
  const helperGroups = [...myInvites.reduce((m, inv) => {
    const key = inv.helper?.username ?? "";
    const g = m.get(key) ?? { username: key, name: inv.helper?.displayName ?? key, work: inv.assignedWork, pay: inv.agreedPay, invites: [] as CollabItem[] };
    g.invites.push(inv);
    return m.set(key, g);
  }, new Map<string, { username: string; name: string; work: string; pay: number; invites: CollabItem[] }>()).values()]
    .map((g) => ({ ...g, invites: [...g.invites].sort((a, z) => a.event.eventDate.localeCompare(z.event.eventDate)) }));
  const helperNames = [...new Set(myInvites.filter((i) => i.status === "ACCEPTED" || i.status === "COMPLETED").map((i) => i.helper?.displayName).filter((n): n is string => !!n))];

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
    setBusy(true);
    const r = await api("/api/bookings", "PATCH", {
      bookingId: b.id,
      clientName: details.clientName.trim(), clientPhone: details.clientPhone.trim(),
      occasion: details.occasion || null, city: details.city || null, eventAddress: details.eventAddress || null,
      requirements: details.requirements || null, notes: details.notes || null,
    });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
    setEditingDetails(false);
    showToast("Saved");
    reload();
  }

  async function addEvents() {
    if (!eventForm.title.trim() || eventForm.dates.length === 0) { showToast("Enter event name and pick a date"); return; }
    setBusy(true);
    const r = await api<{ sameDay?: SameDayItem[] }>("/api/events", "POST", { bookingId: b.id, titlePrefix: eventForm.title, dates: eventForm.dates, venue: eventForm.venue || null });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not add event")); return; }
    setAddingEvent(false);
    setEventForm({ title: "", venue: "", dates: [] });
    if (r.data?.sameDay?.length) setSameDay({ items: r.data.sameDay, info: true });
    showToast("Event added");
    reload();
  }

  async function saveEvent() {
    if (!editingEvent) return;
    setBusy(true);
    const r = await api<{ sameDay?: SameDayItem[] }>("/api/events", "PATCH", { eventId: editingEvent.id, title: editingEvent.title, eventDate: editingEvent.date, venue: editingEvent.venue || null });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save event")); return; }
    setEditingEvent(null);
    if (r.data?.sameDay?.length) setSameDay({ items: r.data.sameDay, info: true });
    reload();
  }

  async function deleteEvent(id: string, title: string) {
    if (!confirm(`Remove "${title}"? People added for it are removed too.`)) return;
    setBusy(true);
    const r = await api("/api/events", "DELETE", { eventId: id });
    setBusy(false);
    if (!r.ok) { showToast(errMsg(r, "Could not remove event")); return; }
    reload();
  }

  async function inviteHelper() {
    const ids = helperForm.eventIds.length ? helperForm.eventIds : b.events.map((e) => e.id);
    if (!helperForm.username) { showToast("Choose the helper artist"); return; }
    if (!helperForm.work.trim()) { showToast("Enter the work for the helper"); return; }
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
      reload();
    } else showToast(msg || "Already invited");
  }

  async function cancelInvite(inv: CollabItem) {
    if (!confirm(`Remove ${inv.helper?.displayName ?? "this helper"} from "${inv.event.title}" on ${fmtDay(inv.event.eventDate)}?\n\nOnly this day is removed. They will be told, and you can invite them again.`)) return;
    const r = await api("/api/collaborations", "POST", { action: "CANCEL", invitationId: inv.id });
    if (!r.ok) { showToast(errMsg(r, "Could not remove")); return; }
    showToast("Helper removed from this day");
    reload();
  }

  async function inviteAgain(inv: CollabItem) {
    const r = await api("/api/collaborations", "POST", {
      eventId: inv.event.id, helperUsername: inv.helper?.username ?? "", assignedWork: inv.assignedWork, agreedPay: inv.agreedPay,
    });
    if (!r.ok) { showToast(errMsg(r, "Could not invite")); return; }
    showToast("Invited again");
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
    { key: "bill", label: "Bill" },
    { key: "helpers", label: "Helpers", count: myInvites.filter((i) => i.status !== "CANCELLED" && i.status !== "REJECTED").length || undefined },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex md:items-center md:justify-center md:bg-black/40 md:p-6 lg:items-stretch lg:justify-end lg:p-0" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex h-[100dvh] w-full flex-col bg-[#fdf8f3] md:h-[92vh] md:max-w-3xl md:rounded-3xl md:shadow-2xl lg:h-[100dvh] lg:max-w-2xl lg:rounded-none lg:rounded-l-3xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#6b0f2b] text-white pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2 px-2 py-2">
            <button onClick={onClose} aria-label="Close" title="Close" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><ArrowLeft className="h-5 w-5 md:hidden" /><X className="hidden h-5 w-5 md:block" /></button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold leading-tight">{b.clientName}</p>
              <p className="truncate text-xs text-amber-100/80">{[b.occasion, b.events[0] && fmtDay(b.events[0].eventDate)].filter(Boolean).join(" · ")}</p>
            </div>
            <a href={`tel:${b.clientPhone}`} aria-label="Call client" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><Phone className="h-5 w-5" /></a>
            <a href={buildWhatsAppShareUrl(b.clientPhone, `Hello ${b.clientName},`)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp client" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><MessageCircle className="h-5 w-5" /></a>
            <button onClick={() => setReminder("event")} aria-label="Send reminder" title="Send reminder" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><Bell className="h-5 w-5" /></button>
          </div>
          <div className="px-4 pb-3">
            <Segmented value={section} onChange={setSection} options={tabs} tone="dark" />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4">
          {/* ── DETAILS ── */}
          {section === "details" && (
            <>
              <StatusPanel status={b.status} busy={busy} eventsCount={b.events.length}
                onChange={(to) => void changeStatus(to)} />

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-2xl bg-white border border-stone-200 px-3 py-2.5">
                  <p className="text-[11px] text-stone-500">People</p>
                  <p className="text-base font-bold text-stone-900">{peopleCount}</p>
                </div>
                <div className="rounded-2xl bg-white border border-stone-200 px-3 py-2.5">
                  <p className="text-[11px] text-stone-500">Total Bill</p>
                  <p className="text-base font-bold text-stone-900">{bill ? fmtMoney(bill.grandTotal) : "—"}</p>
                </div>
                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 px-3 py-2.5">
                  <p className="text-[11px] text-emerald-800">Received</p>
                  <p className="text-base font-bold text-emerald-800">{fmtMoney(paid)}</p>
                </div>
                <button type="button" onClick={() => setSection("bill")} className="rounded-2xl bg-white border border-stone-200 px-3 py-2.5 text-left hover:border-[#6b0f2b]/40">
                  <p className="text-[11px] text-stone-500">Pending</p>
                  <p className={`text-base font-bold ${pending > 0 ? "text-[#6b0f2b]" : "text-emerald-700"}`}>
                    {bill ? (pending === 0 && bill.grandTotal > 0 ? "Settled" : fmtMoney(pending)) : "—"}
                  </p>
                </button>
              </div>

              {/* Client & booking info */}
              <div className="rounded-2xl bg-white border border-stone-200 p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-bold text-stone-900">Client & booking</p>
                  {!editingDetails && <Btn size="sm" variant="subtle" onClick={() => { setDetails(detailState(b)); setEditingDetails(true); }}><Edit3 className="h-3.5 w-3.5" />Edit</Btn>}
                </div>
                {editingDetails ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Client name" required value={details.clientName} onChange={(e) => setDetails((p) => ({ ...p, clientName: e.target.value }))} />
                    <Input label="Phone" type="tel" inputMode="tel" required value={details.clientPhone} onChange={(e) => setDetails((p) => ({ ...p, clientPhone: e.target.value }))} />
                    <Input label="Occasion" value={details.occasion} onChange={(e) => setDetails((p) => ({ ...p, occasion: e.target.value }))} />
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
                    <p className="text-xs text-stone-400">Enquiry received {fmt(b.createdAt)}</p>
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
                    <Input label="Event name" required value={eventForm.title} onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))} placeholder="Haldi, Wedding, Reception…" />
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
              <PeopleServices bookingId={b.id} services={services} myArtistId={myArtistId} showToast={showToast} onEventsChanged={reload} />
            </div>
          )}

          {/* ── BILL ── */}
          {section === "bill" && (
            <BillSection
              bookingId={b.id} confirmed={b.status === "CONFIRMED" || b.status === "COMPLETED"}
              client={{ name: b.clientName, phone: b.clientPhone, occasion: b.occasion, city: b.city, address: b.eventAddress }}
              artist={artist} helperNames={helperNames} showToast={showToast} onChanged={reload}
              onGoPeople={() => setSection("people")} onPaymentReminder={() => setReminder("payment")}
              onEditPaymentDetails={onEditPaymentDetails}
            />
          )}

          {/* ── HELPERS ── */}
          {section === "helpers" && (
            <div className="space-y-3">
              {helperForm.open ? (
                <div className="rounded-2xl bg-white border border-stone-200 p-4 space-y-3">
                  <p className="text-sm font-bold text-stone-900">Invite a helper artist</p>
                  <HelperPicker label="Helper artist" required onChange={(username) => setHelperForm((p) => ({ ...p, username }))} />
                  <Input label="Work" required value={helperForm.work} onChange={(e) => setHelperForm((p) => ({ ...p, work: e.target.value }))} placeholder="e.g. Makeup for 4 siders" />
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
                <div className="space-y-3">
                  {helperGroups.map((g) => (
                    <section key={g.username} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                      <div className="flex items-center gap-3 border-b border-stone-100 bg-stone-50/70 px-3 py-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#6b0f2b]/10 text-sm font-bold text-[#6b0f2b]">{g.name[0]?.toUpperCase()}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-stone-900">{g.name} <span className="font-normal text-stone-400">@{g.username}</span></p>
                          <p className="truncate text-xs text-stone-500">
                            {g.work}{g.pay ? ` · ${fmtMoney(g.pay)}` : ""} · {g.invites.length} {g.invites.length === 1 ? "day" : "days"}
                          </p>
                        </div>
                      </div>
                      <ul className="divide-y divide-stone-100">
                        {g.invites.map((inv) => (
                          <li key={inv.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
                            <div className="min-w-0 flex-1 basis-40">
                              <p className="truncate text-sm font-medium text-stone-800">{inv.event.title}</p>
                              <p className="text-xs text-stone-500">{fmtDay(inv.event.eventDate)}</p>
                            </div>
                            {inv.status === "CANCELLED" ? (
                              <span className="text-[11px] text-stone-500">{inv.cancelledBy === "HELPER" ? "Helper withdrew" : inv.cancelledBy === "BOOKING" ? "Booking cancelled" : "Removed by you"}</span>
                            ) : <Badge status={inv.status} />}
                            {inv.status === "PENDING" || inv.status === "ACCEPTED" ? (
                              <button onClick={() => cancelInvite(inv)} className="min-h-10 shrink-0 rounded-lg px-2 text-xs font-semibold text-red-600 hover:bg-red-50">Remove</button>
                            ) : (
                              <button onClick={() => inviteAgain(inv)} className="min-h-10 shrink-0 rounded-lg px-2 text-xs font-semibold text-[#6b0f2b] hover:bg-[#6b0f2b]/5">Invite again</button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
              <p className="text-xs text-stone-500">People your helpers make ready appear in the People tab for you to approve. Helpers don&apos;t add prices: your price for each service is used on the bill.</p>
            </div>
          )}
        </div>
      </div>

      {/* Same-day choice: the artist decides */}
      {sameDay && (
        <Modal onClose={() => setSameDay(null)}>
          <p className="pr-12 text-base font-bold text-stone-900">{sameDay.info ? "Other work on these days" : "You already have work on this day"}</p>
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

      {reminder && <ReminderSheet booking={b} artistName={artistName} payTo={artist} initialKind={reminder} onClose={() => setReminder(null)} showToast={showToast} />}
    </div>
  );
}
