"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Edit3, Plus, Trash2, UserRound, Users, XCircle } from "lucide-react";
import AddPeopleSheet from "./AddPeopleSheet";
import {
  api, errMsg, fmtMoney, Badge, Btn, Input,
  type RecordItem, type ServiceItem,
} from "../_lib/ui";

/**
 * People made ready for ONE client booking — the whole team on one list.
 *
 * - The main artist and every helper who accepted work on this booking use the
 *   same events (same event names), so everyone's people add up per event.
 * - Write names one per line (or paste a list). Service and rate are optional.
 * - Main artist: sees all rows, approves helpers' rows, can add a new event here.
 * - Helper: sees the team's people (not other artists' rates); own rows wait
 *   for the main artist's approval.
 */

const ALL = "__all__";
const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

interface TeamEvent { id: string; title: string; eventDate: string; venue?: string | null }
type Rec = RecordItem & { amountHidden?: boolean };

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await api<{ records: Rec[]; events: TeamEvent[]; isMain: boolean }>(`/api/service-records?bookingId=${encodeURIComponent(bookingId)}`);
      if (cancelled) return;
      if (!r.ok || !r.data) { setLoadError(errMsg(r, "Could not load people")); setLoading(false); return; }
      setLoadError("");
      setRecords(r.data.records ?? []);
      setEvents(r.data.events ?? []);
      setIsMain(r.data.isMain);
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
    const mine = records.filter((r) => r.artistId === myArtistId);
    return {
      people: new Set(records.map(personKey)).size,
      perArtist: [...perArtist.entries()]
        .sort(([a], [b]) => (a === myArtistId ? -1 : b === myArtistId ? 1 : 0))
        .map(([id, v]) => ({ id, name: v.name, count: v.people.size })),
      total: (isMain ? records.filter((r) => r.approvalStatus === "APPROVED") : mine).reduce((s, r) => s + r.quantity * r.actualAmount, 0),
      pending: records.filter((r) => r.approvalStatus === "PENDING").length,
    };
  }, [records, myArtistId, isMain]);

  // ── actions ───────────────────────────────────────────────────────────────
  async function decide(rec: Rec, action: "APPROVE" | "REJECT") {
    const r = await api("/api/service-records", "PATCH", { recordId: rec.id, action });
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    load();
  }

  async function approveAllPending() {
    const pending = records.filter((r) => r.approvalStatus === "PENDING");
    for (const rec of pending) await api("/api/service-records", "PATCH", { recordId: rec.id, action: "APPROVE" });
    showToast(`Approved ${pending.length}`);
    load();
  }

  async function remove(rec: Rec) {
    if (!confirm(`Remove ${rec.participant ?? "this person"}${rec.serviceName ? ` (${rec.serviceName})` : ""}?`)) return;
    const r = await api("/api/service-records", "DELETE", { recordId: rec.id });
    if (!r.ok) { showToast(errMsg(r, "Could not remove")); return; }
    load();
  }

  async function saveEdit() {
    if (!editing) return;
    const r = await api("/api/service-records", "PATCH", {
      recordId: editing.id, action: "EDIT",
      participant: editForm.participant.trim(), serviceName: editForm.serviceName.trim(),
      quantity: Math.max(1, Math.round(editForm.quantity)), actualAmount: Math.max(0, Math.round(editForm.actualAmount)),
    });
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
    setEditing(null);
    load();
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
      {/* Summary: total + who made how many ready */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1.5 pr-1 text-sm font-bold text-stone-900"><Users className="h-4 w-4 text-[#6b0f2b]" />{summary.people} {summary.people === 1 ? "person" : "people"} made ready</span>
        {summary.perArtist.length > 1 && summary.perArtist.map((a) => (
          <span key={a.id} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.id === myArtistId ? "bg-[#6b0f2b]/10 text-[#6b0f2b]" : "bg-violet-50 text-violet-700"}`}>{a.name}: {a.count}</span>
        ))}
        {summary.total > 0 && <span className="text-xs text-stone-500">· {isMain ? "approved" : "yours"} {fmtMoney(summary.total)}</span>}
        {summary.pending > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">{summary.pending} to approve</span>}
        {isMain && summary.pending > 0 && <button onClick={approveAllPending} className="min-h-7 px-1 text-xs font-semibold text-emerald-700">Approve all</button>}
      </div>

      {/* One dropdown to pick the event, one button to add people to it */}
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <select aria-label="Event" value={current} onChange={(e) => setPicked(e.target.value)}
            className="h-11 w-full appearance-none truncate rounded-xl border border-stone-200 bg-white pl-3 pr-9 text-base font-semibold text-stone-800 focus:border-[#6b0f2b] focus:outline-none sm:text-sm">
            {events.length === 0 && <option value="">No events yet</option>}
            {events.map((ev) => {
              const n = byEvent.get(ev.id)?.size ?? 0;
              return <option key={ev.id} value={ev.id}>{ev.title} · {shortDay(ev.eventDate)} ({n})</option>;
            })}
            {events.length > 1 && <option value={ALL}>All events ({summary.people})</option>}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        </div>
        <Btn className="shrink-0" onClick={openAdd}><Plus className="h-4 w-4" />Add</Btn>
      </div>

      {addFor && (
        <AddPeopleSheet bookingId={bookingId} events={events} isMain={isMain} services={services} defaultEventId={addFor.eventId}
          showToast={showToast} onClose={() => setAddFor(null)} onSaved={load}
          onEventsChanged={(id) => { setPicked(id); load(); onEventsChanged?.(); }} />
      )}

      {!shown.some((ev) => byEvent.has(ev.id)) ? (
        <button onClick={openAdd}
          className="flex w-full flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-stone-300 p-5 text-center hover:bg-white">
          <Plus className="h-6 w-6 text-[#6b0f2b]" />
          <span className="text-sm font-semibold text-stone-800">{events.length ? "No one added for this event yet" : "Add an event and the people you made ready"}</span>
          <span className="text-xs text-stone-500">Write each name and tap the services they got</span>
        </button>
      ) : (
        shown.filter((ev) => byEvent.has(ev.id)).map((ev) => {
          const people = byEvent.get(ev.id)!;
          return (
            <div key={ev.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              {current === ALL && (
                <p className="truncate border-b border-stone-100 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-800">{ev.title} <span className="font-normal text-stone-500">· {people.size} {people.size === 1 ? "person" : "people"}</span></p>
              )}
              <ul className="divide-y divide-stone-100">
                {[...people.entries()].map(([name, recs]) => (
                  <li key={name} className="px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-[15px] font-semibold text-stone-900"><UserRound className="h-4 w-4 text-[#6b0f2b]" />{name}</p>
                    <ul className="mt-1.5 space-y-1.5">
                      {recs.map((rec) => (
                        <li key={rec.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className={`rounded-md px-1.5 py-0.5 ${rec.artistId === myArtistId ? "bg-[#6b0f2b]/5 text-[#6b0f2b]" : "bg-violet-50 text-violet-700"}`}>
                            {rec.artistId === myArtistId ? "You" : rec.artist.displayName}
                          </span>
                          <span className="font-medium text-stone-800">{rec.serviceName || <span className="text-stone-400">no service noted</span>}</span>
                          {!rec.amountHidden && rec.actualAmount > 0 && (
                            <span className="text-stone-500">{rec.quantity > 1 ? `${rec.quantity} × ` : ""}{fmtMoney(rec.actualAmount)}</span>
                          )}
                          {rec.approvalStatus !== "APPROVED" && <Badge status={rec.approvalStatus} />}
                          <span className="ml-auto flex items-center gap-1">
                            {isMain && rec.approvalStatus !== "APPROVED" && (
                              <button onClick={() => decide(rec, "APPROVE")} aria-label="Approve" className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-50 px-2.5 font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /><span className="hidden sm:inline">Approve</span></button>
                            )}
                            {isMain && rec.approvalStatus === "PENDING" && (
                              <button onClick={() => decide(rec, "REJECT")} aria-label="Reject" className="inline-flex min-h-9 items-center rounded-full bg-red-50 px-2.5 font-semibold text-red-600"><XCircle className="h-3.5 w-3.5" /></button>
                            )}
                            {canChange(rec) && (
                              <>
                                <button aria-label="Edit" onClick={() => { setEditing(rec); setEditForm({ participant: rec.participant ?? "", serviceName: rec.serviceName, quantity: rec.quantity, actualAmount: rec.actualAmount }); }}
                                  className="flex h-9 w-9 items-center justify-center rounded-full text-stone-400 hover:bg-stone-100"><Edit3 className="h-3.5 w-3.5" /></button>
                                <button aria-label="Remove" onClick={() => remove(rec)} className="flex h-9 w-9 items-center justify-center rounded-full text-red-400 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                              </>
                            )}
                          </span>
                          {editing?.id === rec.id && (
                            <div className="mt-1 grid basis-full grid-cols-2 gap-2 rounded-xl bg-stone-50 p-3 sm:grid-cols-5">
                              <Input className="col-span-2 sm:col-span-1" value={editForm.participant} onChange={(e) => setEditForm((p) => ({ ...p, participant: e.target.value }))} placeholder="Name" />
                              <Input className="col-span-2" value={editForm.serviceName} onChange={(e) => setEditForm((p) => ({ ...p, serviceName: e.target.value }))} placeholder="Service (optional)" />
                              <Input type="number" inputMode="numeric" min={1} aria-label="Quantity" value={String(editForm.quantity)} onChange={(e) => setEditForm((p) => ({ ...p, quantity: Number(e.target.value) }))} />
                              <Input type="number" inputMode="numeric" min={0} aria-label="Rate ₹" value={String(editForm.actualAmount)} onChange={(e) => setEditForm((p) => ({ ...p, actualAmount: Number(e.target.value) }))} />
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
            </div>
          );
        })
      )}
    </div>
  );
}
