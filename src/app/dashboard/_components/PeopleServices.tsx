"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Edit3, Plus, Trash2, UserRound, Users, XCircle } from "lucide-react";
import { INDIAN_WEDDING_SERVICE_CATALOG } from "@/lib/serviceCatalog";
import {
  api, errMsg, fmtDay, fmtMoney, fieldCls, todayKey, Badge, Btn, Input, Select,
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

const CUSTOM = "__custom__";
const NEW_EVENT = "__new_event__";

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
}

interface DraftService { serviceName: string; customName: string; quantity: number; rate: number }
const emptyService = (): DraftService => ({ serviceName: "", customName: "", quantity: 1, rate: 0 });

function priceFor(name: string, services: ServiceItem[]): number {
  const mine = services.find((s) => s.name === name);
  if (mine) return mine.price;
  for (const c of INDIAN_WEDDING_SERVICE_CATALOG) {
    const it = c.items.find((i) => i.name === name);
    if (it) return it.defaultPrice;
  }
  return 0;
}

function ServiceSelect({ value, onChange, services }: { value: string; onChange: (v: string) => void; services: ServiceItem[] }) {
  const mine = services.filter((s) => s.isActive);
  const mineNames = new Set(mine.map((s) => s.name));
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={fieldCls} aria-label="Service">
      <option value="">No service (just the name)</option>
      {mine.length > 0 && (
        <optgroup label="My services">
          {mine.map((s) => <option key={s.id} value={s.name}>{s.name} · {fmtMoney(s.price)}</option>)}
        </optgroup>
      )}
      {INDIAN_WEDDING_SERVICE_CATALOG.map((c) => (
        <optgroup key={c.category} label={c.category}>
          {c.items.filter((i) => !mineNames.has(i.name)).map((i) => <option key={i.name} value={i.name}>{i.name}</option>)}
        </optgroup>
      ))}
      <option value={CUSTOM}>Other (type it)…</option>
    </select>
  );
}

const parseNames = (text: string) =>
  [...new Set(text.split(/\n|,/).map((n) => n.trim()).filter(Boolean).map((n) => n.slice(0, 100)))];

export default function PeopleServices({ bookingId, services, myArtistId, showToast, onRecords, onEventsChanged }: Props) {
  const [records, setRecords] = useState<Rec[]>([]);
  const [events, setEvents] = useState<TeamEvent[]>([]);
  const [isMain, setIsMain] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((v) => v + 1), []);
  const onRecordsRef = useRef(onRecords);
  useEffect(() => { onRecordsRef.current = onRecords; });

  // add form
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [eventId, setEventId] = useState("");
  const [newEvent, setNewEvent] = useState({ title: "", date: "" });
  const [namesText, setNamesText] = useState("");
  const [withService, setWithService] = useState(false);
  const [draftServices, setDraftServices] = useState<DraftService[]>([emptyService()]);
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

  const activeEventId = eventId === NEW_EVENT ? NEW_EVENT : events.some((e) => e.id === eventId) ? eventId : events[0]?.id ?? (isMain ? NEW_EVENT : "");
  const names = parseNames(namesText);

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
  function openForm() {
    setAdding(true);
    if (!events.length && isMain) setEventId(NEW_EVENT);
    setNewEvent((p) => ({ ...p, date: p.date || events[0]?.eventDate.slice(0, 10) || todayKey() }));
  }

  async function save() {
    if (names.length === 0) { showToast("Write at least one name"); return; }
    let targetEvent = activeEventId;
    setSaving(true);
    try {
      if (targetEvent === NEW_EVENT) {
        if (!newEvent.title.trim() || !newEvent.date) { showToast("Enter the event name and date"); return; }
        const ev = await api<{ events: { id: string }[] }>("/api/events", "POST", { bookingId, titlePrefix: newEvent.title.trim(), dates: [newEvent.date] });
        if (!ev.ok || !ev.data?.events?.[0]) { showToast(errMsg(ev, "Could not add event")); return; }
        targetEvent = ev.data.events[0].id;
        setEventId(targetEvent);
        setNewEvent({ title: "", date: newEvent.date });
        onEventsChanged?.();
      }
      if (!targetEvent) { showToast("Choose an event"); return; }

      const svc = withService
        ? draftServices
            .map((s) => ({ serviceName: (s.serviceName === CUSTOM ? s.customName : s.serviceName).trim(), quantity: Math.max(1, Math.round(s.quantity || 1)), actualAmount: Math.max(0, Math.round(s.rate || 0)) }))
            .filter((s) => s.serviceName || s.actualAmount > 0)
        : [];
      const rows = names.flatMap((participant) =>
        svc.length ? svc.map((s) => ({ participant, ...s })) : [{ participant, serviceName: "", quantity: 1, actualAmount: 0 }]
      );
      const r = await api("/api/service-records", "POST", { eventId: targetEvent, rows });
      if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
      showToast(`${names.length} ${names.length === 1 ? "person" : "people"} added${isMain ? "" : " — the main artist will approve"}`);
      setNamesText("");
      load();
    } finally {
      setSaving(false);
    }
  }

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

  const canChange = (rec: Rec) => isMain || (rec.artistId === myArtistId && rec.approvalStatus !== "APPROVED");

  if (loading) return <p className="text-sm text-stone-400">Loading people…</p>;
  if (loadError) return <p className="text-sm text-red-600">{loadError}</p>;

  return (
    <div className="space-y-3">
      {/* Summary: total + who made how many ready */}
      <div className="rounded-2xl border border-stone-200 bg-white p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#6b0f2b]/10 text-[#6b0f2b]"><Users className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold leading-tight text-stone-900">{summary.people} {summary.people === 1 ? "person" : "people"} made ready</p>
            <p className="text-xs text-stone-500">{isMain ? "Approved total" : "Your total"} {fmtMoney(summary.total)}</p>
          </div>
          <Btn size="sm" onClick={() => (adding ? setAdding(false) : openForm())}><Plus className="h-3.5 w-3.5" />Add people</Btn>
        </div>
        {summary.perArtist.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {summary.perArtist.map((a) => (
              <span key={a.id} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${a.id === myArtistId ? "bg-[#6b0f2b]/10 text-[#6b0f2b]" : "bg-violet-50 text-violet-700"}`}>
                {a.name}: {a.count}
              </span>
            ))}
            {summary.pending > 0 && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">{summary.pending} waiting approval</span>}
            {isMain && summary.pending > 0 && <button onClick={approveAllPending} className="min-h-7 px-1 text-xs font-semibold text-emerald-700">Approve all</button>}
          </div>
        )}
      </div>

      {/* Add form */}
      {adding && (
        <div className="rounded-2xl border border-[#c8963e]/30 bg-amber-50/40 p-3 space-y-3">
          <Select label="Event" value={activeEventId} onChange={(e) => setEventId(e.target.value)}>
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title} · {fmtDay(ev.eventDate)}</option>)}
            {isMain && <option value={NEW_EVENT}>＋ New event…</option>}
          </Select>
          {activeEventId === NEW_EVENT && (
            <div className="grid grid-cols-2 gap-2">
              <Input label="Event name" value={newEvent.title} onChange={(e) => setNewEvent((p) => ({ ...p, title: e.target.value }))} placeholder="Haldi, Sangeet…" />
              <Input label="Date" type="date" value={newEvent.date} onChange={(e) => setNewEvent((p) => ({ ...p, date: e.target.value }))} />
            </div>
          )}
          {!isMain && events.length === 0 && <p className="text-xs text-amber-700">The main artist has not added events yet.</p>}

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor={`names-${bookingId}`} className="text-xs font-semibold text-stone-600">Names — one per line</label>
              {names.length > 0 && <span className="text-xs font-semibold text-[#6b0f2b]">{names.length} {names.length === 1 ? "person" : "people"}</span>}
            </div>
            <textarea id={`names-${bookingId}`} rows={4} value={namesText} onChange={(e) => setNamesText(e.target.value)}
              placeholder={"Bride\nRiya (sister)\nMother\nAunty Meena"}
              className={`${fieldCls} resize-y`} />
          </div>

          {withService ? (
            <div className="space-y-2 rounded-xl bg-white p-2.5">
              <p className="text-xs font-semibold text-stone-600">Service for {names.length > 1 ? "each of these people" : "this person"}</p>
              {draftServices.map((s, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <div className="col-span-12 sm:col-span-6 space-y-1">
                    <ServiceSelect value={s.serviceName} services={services}
                      onChange={(v) => setDraftServices((p) => p.map((x, i) => (i === idx ? { ...x, serviceName: v, rate: v === CUSTOM ? x.rate : priceFor(v, services) } : x)))} />
                    {s.serviceName === CUSTOM && (
                      <input value={s.customName} placeholder="Service name" className={fieldCls}
                        onChange={(e) => setDraftServices((p) => p.map((x, i) => (i === idx ? { ...x, customName: e.target.value } : x)))} />
                    )}
                  </div>
                  <Input className="col-span-4 sm:col-span-2" type="number" inputMode="numeric" min={1} aria-label="Quantity" value={String(s.quantity)}
                    onChange={(e) => setDraftServices((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))} />
                  <Input className="col-span-6 sm:col-span-3" type="number" inputMode="numeric" min={0} aria-label="Rate ₹" placeholder="Rate ₹" value={s.rate ? String(s.rate) : ""}
                    onChange={(e) => setDraftServices((p) => p.map((x, i) => (i === idx ? { ...x, rate: Number(e.target.value) } : x)))} />
                  <button aria-label="Remove service" onClick={() => (draftServices.length > 1 ? setDraftServices((p) => p.filter((_, i) => i !== idx)) : setWithService(false))}
                    className="col-span-2 sm:col-span-1 flex h-11 items-center justify-center rounded-lg text-red-400 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
              <button onClick={() => setDraftServices((p) => [...p, emptyService()])} className="text-xs font-semibold text-[#6b0f2b]">+ Another service</button>
            </div>
          ) : (
            <button onClick={() => { setWithService(true); setDraftServices([emptyService()]); }} className="text-sm font-semibold text-[#6b0f2b]">+ Add service & rate (optional)</button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <Btn onClick={save} disabled={saving || names.length === 0}>{saving ? "Saving…" : names.length > 1 ? `Save ${names.length} people` : "Save"}</Btn>
            <Btn variant="ghost" onClick={() => setAdding(false)}>Close</Btn>
          </div>
        </div>
      )}

      {/* The team's list, by event */}
      {records.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 p-5 text-center text-sm text-stone-500">No one added yet. Tap “Add people”.</p>
      ) : (
        events.filter((ev) => byEvent.has(ev.id)).map((ev) => {
          const people = byEvent.get(ev.id)!;
          return (
            <div key={ev.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 bg-stone-50 px-3 py-2">
                <p className="min-w-0 truncate text-sm font-semibold text-stone-800">{ev.title} <span className="font-normal text-stone-500">· {fmtDay(ev.eventDate)}</span></p>
                <span className="shrink-0 text-xs font-semibold text-stone-500">{people.size} {people.size === 1 ? "person" : "people"}</span>
              </div>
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
                              <button onClick={() => decide(rec, "APPROVE")} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-emerald-50 px-3 font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Approve</button>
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
