"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CheckCircle2, ChevronDown, Edit3, Plus, Trash2, UserRound, Users, XCircle } from "lucide-react";
import AddPeopleSheet from "./AddPeopleSheet";
import {
  api, errMsg, fmtMoney, useSingleFlight, Badge, Btn, Input,
  type RecordItem, type ServiceItem,
} from "../_lib/ui";

/**
 * People made ready for ONE client booking — the whole team on one list.
 *
 * - The main artist and every helper who accepted work on this booking use the
 *   same events (same event names), so everyone's people add up per event.
 * - Write names one per line (or paste a list). Service and rate are optional.
 * - Main artist: sees all rows, approves helpers' rows.
 * - Main artist and helpers can add a new event (name + date) or fix one here;
 *   the main artist is told when a helper does.
 * - Helper: sees the team's people but no prices (only the main artist bills);
 *   own rows wait for the main artist's approval.
 */

const ALL = "__all__";
const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

interface TeamEvent { id: string; title: string; eventDate: string; venue?: string | null }
type Rec = RecordItem & { amountHidden?: boolean; agreedAmount?: number };

interface Props {
  bookingId: string;
  services: ServiceItem[];
  myArtistId: string;
  showToast: (m: string) => void;
  onRecords?: (records: RecordItem[]) => void;
  /** Called after a new event is created here, so the parent can refresh. */
  onEventsChanged?: () => void;
  /** Increment to open the "Add people" form from outside (e.g. a client card button). */
  openSignal?: number;
}

export default function PeopleServices({ bookingId, services, myArtistId, showToast, onRecords, onEventsChanged, openSignal = 0 }: Props) {
  const [records, setRecords] = useState<Rec[]>([]);
  const [events, setEvents] = useState<TeamEvent[]>([]);
  const [isMain, setIsMain] = useState(true);
  const [mainServices, setMainServices] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((v) => v + 1), []);
  const onRecordsRef = useRef(onRecords);
  useEffect(() => { onRecordsRef.current = onRecords; });

  // which event's people are shown ("" = first event that has people)
  const [picked, setPicked] = useState("");
  // add form (full-screen sheet)
  const [addFor, setAddFor] = useState<{ eventId?: string } | null>(null);
  const lastSignal = useRef(openSignal);
  useEffect(() => {
    if (openSignal !== lastSignal.current) { lastSignal.current = openSignal; setAddFor({}); }
  }, [openSignal]);
  // edit
  const [editing, setEditing] = useState<Rec | null>(null);
  const [editForm, setEditForm] = useState({ participant: "", serviceName: "", quantity: 1, actualAmount: 0 });
  const [editingEvent, setEditingEvent] = useState<TeamEvent | null>(null);
  const [eventEditForm, setEventEditForm] = useState({ title: "", eventDate: "", venue: "" });
  const { isBusy, runOnce } = useSingleFlight();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ records: Rec[]; events: TeamEvent[]; isMain: boolean; mainServices?: string[] }>(`/api/service-records?bookingId=${encodeURIComponent(bookingId)}`);
      if (cancelled) return;
      if (!r.ok || !r.data) { setLoadError(errMsg(r, "Could not load people")); setLoading(false); return; }
      setLoadError("");
      setRecords(r.data.records ?? []);
      setEvents(r.data.events ?? []);
      setIsMain(r.data.isMain);
      setMainServices(r.data.mainServices ?? []);
      onRecordsRef.current?.(r.data.records ?? []);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [bookingId, version]);

  // ── grouping & counts ────────────────────────────────────────────────────
  const byEvent = useMemo(() => {
    const map = new Map<string, Map<string, Rec[]>>();
    for (const r of records) {
      const people = map.get(r.eventId) ?? new Map<string, Rec[]>();
      const name = r.participant?.trim() || "Unnamed";
      people.set(name, [...(people.get(name) ?? []), r]);
      map.set(r.eventId, people);
    }
    return map;
  }, [records]);

  const summary = useMemo(() => {
    const personKey = (r: Rec) => `${r.eventId}::${(r.participant ?? "").trim().toLowerCase()}`;
    const perArtist = new Map<string, { name: string; people: Set<string> }>();
    for (const r of records) {
      const entry = perArtist.get(r.artistId) ?? { name: r.artistId === myArtistId ? "You" : r.artist.displayName, people: new Set<string>() };
      entry.people.add(personKey(r));
      perArtist.set(r.artistId, entry);
    }
    return {
      people: new Set(records.map(personKey)).size,
      perArtist: [...perArtist.entries()]
        .sort(([a], [b]) => (a === myArtistId ? -1 : b === myArtistId ? 1 : 0))
        .map(([id, v]) => ({ id, name: v.name, count: v.people.size })),
      total: isMain ? records.filter((r) => r.approvalStatus === "APPROVED").reduce((s, r) => s + r.quantity * r.actualAmount, 0) : 0,
      pending: records.filter((r) => r.approvalStatus === "PENDING").length,
    };
  }, [records, myArtistId, isMain]);

  // ── actions ───────────────────────────────────────────────────────────────
  async function decide(rec: Rec, action: "APPROVE" | "REJECT") {
    await runOnce(`decide:${rec.id}`, async () => {
      const r = await api("/api/service-records", "PATCH", { recordId: rec.id, action });
      if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
      load();
    });
  }

  async function approveAllPending() {
    await runOnce("approve-all", async () => {
      const pending = records.filter((r) => r.approvalStatus === "PENDING");
      let ok = 0;
      let failed = 0;
      for (const rec of pending) {
        const r = await api("/api/service-records", "PATCH", { recordId: rec.id, action: "APPROVE" });
        if (r.ok) ok++; else failed++;
      }
      if (failed > 0) showToast(`Approved ${ok}, ${failed} failed`);
      else showToast(`Approved ${ok}`);
      load();
    });
  }

  async function remove(rec: Rec) {
    if (!confirm(`Remove ${rec.participant ?? "this person"}${rec.serviceName ? ` (${rec.serviceName})` : ""}?`)) return;
    await runOnce(`remove:${rec.id}`, async () => {
      const r = await api("/api/service-records", "DELETE", { recordId: rec.id });
      if (!r.ok) { showToast(errMsg(r, "Could not remove")); return; }
      load();
    });
  }

  async function saveEdit() {
    if (!editing) return;
    const r = await api("/api/service-records", "PATCH", {
      recordId: editing.id, action: "EDIT",
      participant: editForm.participant.trim(), serviceName: editForm.serviceName.trim(),
      quantity: Math.max(1, Math.round(editForm.quantity)),
      ...(isMain ? { actualAmount: Math.max(0, Math.round(editForm.actualAmount)) } : {}),
    });
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
    setEditing(null);
    load();
  }

  async function saveEventEdit() {
    if (!editingEvent || !eventEditForm.title.trim()) return;
    const r = await api("/api/events", "PATCH", {
      eventId: editingEvent.id,
      title: eventEditForm.title.trim(),
      eventDate: eventEditForm.eventDate || undefined,
      venue: eventEditForm.venue.trim() || null,
    });
    if (!r.ok) { showToast(errMsg(r, "Could not update event")); return; }
    setEditingEvent(null);
    showToast("Event updated");
    load();
    onEventsChanged?.();
  }

  const firstWithPeople = events.find((ev) => byEvent.has(ev.id))?.id ?? events[0]?.id ?? "";
  const current = picked === ALL || events.some((ev) => ev.id === picked) ? picked : firstWithPeople;
  const shown = current === ALL ? events : events.filter((ev) => ev.id === current);
  const openAdd = () => setAddFor({ eventId: current && current !== ALL ? current : undefined });

  const canChange = (rec: Rec) => isMain || (rec.artistId === myArtistId && rec.approvalStatus !== "APPROVED");

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading people">
        <div className="h-4 w-44 animate-pulse rounded bg-stone-200/80" />
        <div className="flex gap-2"><div className="h-11 flex-1 animate-pulse rounded-xl bg-stone-200/80" /><div className="h-11 w-20 animate-pulse rounded-xl bg-stone-200/80" /></div>
        <div className="h-16 animate-pulse rounded-2xl bg-stone-100" />
      </div>
    );
  }
  if (loadError) return <p className="text-sm text-red-600">{loadError}</p>;

  return (
    <div className="space-y-3">
      {!isMain && mainServices.length > 0 && (
        <datalist id="main-service-names">{mainServices.map((n) => <option key={n} value={n} />)}</datalist>
      )}
      {/* Summary: total + who made how many ready */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1.5 pr-1 text-sm font-bold text-stone-900"><Users className="h-4 w-4 text-[#6b0f2b]" />{summary.people} {summary.people === 1 ? "person" : "people"} made ready</span>
        {summary.perArtist.length > 1 && summary.perArtist.map((a) => (
          <span key={a.id} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.id === myArtistId ? "bg-[#6b0f2b]/10 text-[#6b0f2b]" : "bg-violet-50 text-violet-700"}`}>{a.name}: {a.count}</span>
        ))}
        {summary.total > 0 && <span className="text-xs text-stone-500">· approved {fmtMoney(summary.total)}</span>}
        {summary.pending > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">{summary.pending} to approve</span>}
        {isMain && summary.pending > 0 && (
          <button disabled={isBusy("approve-all")} onClick={() => void approveAllPending()} className="min-h-7 px-1 text-xs font-semibold text-emerald-700 disabled:opacity-50">
            {isBusy("approve-all") ? "Approving…" : "Approve all"}
          </button>
        )}
      </div>

      {addFor && (
        <AddPeopleSheet bookingId={bookingId} events={events} isMain={isMain} services={services} mainServices={mainServices} defaultEventId={addFor.eventId}
          showToast={showToast} onClose={() => setAddFor(null)} onSaved={load}
          onEventsChanged={() => { load(); onEventsChanged?.(); }} />
      )}

      {events.length === 0 ? (
        <button onClick={() => setAddFor({})}
          className="flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-stone-300 p-5 text-center hover:bg-white">
          <Plus className="h-6 w-6 text-[#6b0f2b]" />
          <span className="text-sm font-semibold text-stone-800">Add an event and the people you made ready</span>
          <span className="text-xs text-stone-500">Write each name and tap the services they got</span>
        </button>
      ) : (
        <div className="space-y-2.5">
          {events.map((ev) => {
            const people = byEvent.get(ev.id);
            const count = people?.size ?? 0;
            return (
              <section key={ev.id} aria-label={`${ev.title}, ${shortDay(ev.eventDate)}`} className="overflow-hidden rounded-2xl border border-[#6b0f2b]/15 bg-white">
                {/* Event header: tinted band so each event reads as its own section */}
                <div className="border-b border-[#6b0f2b]/10 bg-[#6b0f2b]/[0.06] py-2 pl-3 pr-1.5">
                  {editingEvent?.id === ev.id ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <Input
                          value={eventEditForm.title}
                          onChange={(e) => setEventEditForm((p) => ({ ...p, title: e.target.value }))}
                          placeholder="Event name"
                        />
                        <Input
                          type="date"
                          value={eventEditForm.eventDate}
                          onChange={(e) => setEventEditForm((p) => ({ ...p, eventDate: e.target.value }))}
                        />
                        <Input
                          value={eventEditForm.venue}
                          onChange={(e) => setEventEditForm((p) => ({ ...p, venue: e.target.value }))}
                          placeholder="Venue (optional)"
                        />
                      </div>
                      <div className="flex gap-2">
                        <Btn size="sm" onClick={saveEventEdit}>Save</Btn>
                        <Btn size="sm" variant="ghost" onClick={() => setEditingEvent(null)}>Cancel</Btn>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <CalendarDays className="hidden h-4 w-4 shrink-0 text-[#6b0f2b] min-[380px]:block" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 break-words text-[15px] font-bold leading-snug text-[#6b0f2b]">{ev.title}</p>
                        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-stone-500">
                          <span className="shrink-0 rounded-md bg-white px-1.5 py-px font-semibold text-[#6b0f2b] ring-1 ring-[#6b0f2b]/15">{shortDay(ev.eventDate)}</span>
                          <span className="truncate">
                            {count === 0 ? "No one yet" : `${count} ${count === 1 ? "person" : "people"}`}
                            {ev.venue ? ` · ${ev.venue}` : ""}
                          </span>
                        </p>
                      </div>
                      <button
                        onClick={() => setAddFor({ eventId: ev.id })}
                        aria-label={`Add person to ${ev.title}`}
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-[#6b0f2b] ring-1 ring-[#6b0f2b]/20 hover:bg-[#6b0f2b]/5"
                      >
                        <Plus className="h-3.5 w-3.5" />Add<span className="hidden min-[380px]:inline"> person</span>
                      </button>
                      {(
                        <button
                          aria-label={`Edit event ${ev.title}`}
                          onClick={() => {
                            setEditingEvent(ev);
                            setEventEditForm({
                              title: ev.title,
                              eventDate: ev.eventDate.slice(0, 10),
                              venue: ev.venue ?? "",
                            });
                          }}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-white hover:text-[#6b0f2b]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {people && (
                  <>
                    <ul className="divide-y divide-stone-100">
                      {[...people.entries()].map(([name, recs]) => (
                  <li key={name} className="px-3 py-2">
                    <p className="flex items-center gap-1.5 text-[15px] font-semibold text-stone-900"><UserRound className="h-4 w-4 text-[#6b0f2b]" />{name}</p>
                    <ul className="mt-1 space-y-0.5">
                      {recs.map((rec) => (
                        <li key={rec.id} className="text-xs">
                          <div className="flex items-center gap-2">
                          <span className={`shrink-0 rounded-md px-1.5 py-0.5 ${rec.artistId === myArtistId ? "bg-[#6b0f2b]/5 text-[#6b0f2b]" : "bg-violet-50 text-violet-700"}`}>
                            by {rec.artistId === myArtistId ? "You" : rec.artist.displayName}
                          </span>
                          {/* Name, price and status wrap inside this block; the buttons stay on the right. */}
                          <p className="min-w-0 flex-1 leading-snug">
                          <span className="font-medium text-stone-800">{rec.serviceName || <span className="text-stone-400">no service noted</span>}</span>
                          {isMain && !rec.amountHidden && rec.actualAmount > 0 && (
                            <span className="whitespace-nowrap text-stone-500">
                              {" "}{rec.quantity > 1 ? `${rec.quantity} × ` : ""}{fmtMoney(rec.actualAmount)}
                            </span>
                          )}
                          {isMain && rec.approvalStatus === "APPROVED" && rec.serviceName && rec.actualAmount === 0 && (
                            <span className="whitespace-nowrap text-[11px] font-medium text-amber-700"> · no price yet, tap edit</span>
                          )}
                          {rec.quantity > 1 && !isMain && <span className="text-stone-500"> × {rec.quantity}</span>}
                          {rec.approvalStatus !== "APPROVED" && <> <Badge status={rec.approvalStatus} /></>}
                          </p>
                          <span className="flex shrink-0 items-center">
                            {isMain && rec.approvalStatus !== "APPROVED" && (
                              <button disabled={isBusy(`decide:${rec.id}`)} onClick={() => void decide(rec, "APPROVE")} aria-label="Approve" className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-50 px-2.5 font-semibold text-emerald-700 disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /><span className="hidden sm:inline">{isBusy(`decide:${rec.id}`) ? "Saving…" : "Approve"}</span></button>
                            )}
                            {isMain && rec.approvalStatus === "PENDING" && (
                              <button disabled={isBusy(`decide:${rec.id}`)} onClick={() => void decide(rec, "REJECT")} aria-label="Reject" className="inline-flex min-h-9 items-center rounded-full bg-red-50 px-2.5 font-semibold text-red-600 disabled:opacity-50"><XCircle className="h-3.5 w-3.5" /></button>
                            )}
                            {canChange(rec) && (
                              <>
                                <button aria-label="Edit" onClick={() => { setEditing(rec); setEditForm({ participant: rec.participant ?? "", serviceName: rec.serviceName, quantity: rec.quantity, actualAmount: rec.actualAmount }); }}
                                  className="flex h-9 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100 sm:w-9"><Edit3 className="h-3.5 w-3.5" /></button>
                                <button disabled={isBusy(`remove:${rec.id}`)} aria-label="Remove" onClick={() => void remove(rec)} className="flex h-9 w-8 items-center justify-center rounded-full text-red-400 hover:bg-red-50 disabled:opacity-50 sm:w-9"><Trash2 className="h-3.5 w-3.5" /></button>
                              </>
                            )}
                          </span>
                          </div>
                          {editing?.id === rec.id && (
                            <div className="mt-1 grid grid-cols-2 gap-2 rounded-xl bg-stone-50 p-3 sm:grid-cols-5">
                              <Input className="col-span-2 sm:col-span-1" value={editForm.participant} onChange={(e) => setEditForm((p) => ({ ...p, participant: e.target.value }))} placeholder="Name" />
                              <Input className="col-span-2" list={isMain ? undefined : "main-service-names"} value={editForm.serviceName} onChange={(e) => setEditForm((p) => ({ ...p, serviceName: e.target.value }))} placeholder="Service (optional)" />
                              <Input type="number" inputMode="numeric" min={1} aria-label="Quantity" value={String(editForm.quantity)} onChange={(e) => setEditForm((p) => ({ ...p, quantity: Number(e.target.value) }))} />
                              {isMain && <Input type="number" inputMode="numeric" min={0} aria-label="Rate ₹" value={String(editForm.actualAmount)} onChange={(e) => setEditForm((p) => ({ ...p, actualAmount: Number(e.target.value) }))} />}
                              <div className="col-span-2 grid grid-cols-2 gap-2 sm:col-span-5 sm:flex">
                                <Btn size="sm" onClick={saveEdit}>Save</Btn>
                                <Btn size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Btn>
                              </div>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
                    </ul>
                  </>
                )}
            </section>
          );
        })}
          {(
            <button
              onClick={() => setAddFor({})}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#6b0f2b]/40 bg-white px-3 py-2.5 text-xs font-semibold text-[#6b0f2b] hover:bg-[#6b0f2b]/5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add new event
            </button>
          )}
        </div>
      )}
    </div>
  );
}
