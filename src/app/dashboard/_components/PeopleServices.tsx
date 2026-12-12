"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Edit3, Plus, Trash2, UserRound, XCircle } from "lucide-react";
import { INDIAN_WEDDING_SERVICE_CATALOG } from "@/lib/serviceCatalog";
import {
  api, errMsg, fmtDay, fmtMoney, Badge, Btn, Input, Select,
  type BookingEvent, type RecordItem, type ServiceItem,
} from "../_lib/ui";

/**
 * People & services for one booking (main artist) or for the events a helper
 * accepted (helper). Each row = one person + one service at one event.
 *
 * Main artist: sees everyone's rows (own + helpers), approves helper rows.
 * Helper: sees and manages only their own rows; new rows wait for approval.
 */

const CUSTOM = "__custom__";

interface Props {
  mode: "main" | "helper";
  /** Main mode: load all rows of this booking. */
  bookingId?: string;
  events: Pick<BookingEvent, "id" | "title" | "eventDate">[];
  services: ServiceItem[];
  myArtistId: string;
  showToast: (m: string) => void;
  onRecords?: (records: RecordItem[]) => void;
}

interface DraftRow { serviceName: string; customName: string; quantity: number; rate: number }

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
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 focus:border-[#6b0f2b] focus:outline-none"
    >
      <option value="">Choose service…</option>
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

export default function PeopleServices({ mode, bookingId, events, services, myArtistId, showToast, onRecords }: Props) {
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [person, setPerson] = useState("");
  const [rows, setRows] = useState<DraftRow[]>([{ serviceName: "", customName: "", quantity: 1, rate: 0 }]);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [editForm, setEditForm] = useState({ participant: "", serviceName: "", quantity: 1, actualAmount: 0 });

  const eventIds = events.map((e) => e.id).join(",");

  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((v) => v + 1), []);
  const onRecordsRef = useRef(onRecords);
  useEffect(() => { onRecordsRef.current = onRecords; });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let list: RecordItem[] = [];
      if (mode === "main" && bookingId) {
        const r = await api<{ records: RecordItem[] }>(`/api/service-records?bookingId=${encodeURIComponent(bookingId)}`);
        if (r.ok) list = r.data?.records ?? [];
      } else {
        const results = await Promise.all(
          eventIds.split(",").filter(Boolean).map((id) => api<{ records: RecordItem[] }>(`/api/service-records?eventId=${encodeURIComponent(id)}`))
        );
        list = results.flatMap((r) => (r.ok ? r.data?.records ?? [] : []));
      }
      if (cancelled) return;
      setRecords(list);
      onRecordsRef.current?.(list);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [mode, bookingId, eventIds, version]);

  // If the chosen event was removed, fall back to the first one.
  const activeEventId = events.some((e) => e.id === eventId) ? eventId : events[0]?.id ?? "";

  const byEvent = useMemo(() => {
    const map = new Map<string, Map<string, RecordItem[]>>();
    for (const r of records) {
      const people = map.get(r.eventId) ?? new Map<string, RecordItem[]>();
      const name = r.participant?.trim() || "Unnamed";
      people.set(name, [...(people.get(name) ?? []), r]);
      map.set(r.eventId, people);
    }
    return map;
  }, [records]);

  const summary = useMemo(() => {
    const people = new Set(records.map((r) => `${r.eventId}::${(r.participant ?? "").trim().toLowerCase()}`)).size;
    const approved = records.filter((r) => r.approvalStatus === "APPROVED");
    return {
      people,
      services: records.length,
      total: approved.reduce((s, r) => s + r.quantity * r.actualAmount, 0),
      pending: records.filter((r) => r.approvalStatus === "PENDING").length,
      helpers: new Set(records.filter((r) => r.artistId !== myArtistId).map((r) => r.artist.displayName)).size,
    };
  }, [records, myArtistId]);

  function resetForm(keepEvent = true) {
    setPerson("");
    setRows([{ serviceName: "", customName: "", quantity: 1, rate: 0 }]);
    if (!keepEvent) setEventId(events[0]?.id ?? "");
  }

  async function save() {
    if (!activeEventId) { showToast("Add an event date first"); return; }
    if (!person.trim()) { showToast("Enter the person's name"); return; }
    const payload = rows
      .map((r) => ({
        participant: person.trim(),
        serviceName: (r.serviceName === CUSTOM ? r.customName : r.serviceName).trim(),
        quantity: Math.max(1, Math.round(r.quantity || 1)),
        actualAmount: Math.max(0, Math.round(r.rate || 0)),
      }))
      .filter((r) => r.serviceName);
    if (payload.length === 0) { showToast("Choose at least one service"); return; }
    setSaving(true);
    const r = await api("/api/service-records", "POST", { eventId: activeEventId, rows: payload });
    setSaving(false);
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
    showToast(mode === "helper" ? `${person.trim()} added — waiting for main artist approval` : `${person.trim()} added`);
    resetForm();
    void load();
  }

  async function decide(rec: RecordItem, action: "APPROVE" | "REJECT") {
    const r = await api("/api/service-records", "PATCH", { recordId: rec.id, action });
    if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
    void load();
  }

  async function approveAllPending() {
    const pending = records.filter((r) => r.approvalStatus === "PENDING");
    for (const rec of pending) await api("/api/service-records", "PATCH", { recordId: rec.id, action: "APPROVE" });
    showToast(`Approved ${pending.length} entr${pending.length === 1 ? "y" : "ies"}`);
    void load();
  }

  async function remove(rec: RecordItem) {
    if (!confirm(`Remove ${rec.serviceName} for ${rec.participant ?? "this person"}?`)) return;
    const r = await api("/api/service-records", "DELETE", { recordId: rec.id });
    if (!r.ok) { showToast(errMsg(r, "Could not remove")); return; }
    void load();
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
    void load();
  }

  const canChange = (rec: RecordItem) =>
    mode === "main" || (rec.artistId === myArtistId && rec.approvalStatus !== "APPROVED");

  if (events.length === 0) {
    return <p className="text-xs text-amber-700 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">Add an event date first, then you can add the people made ready.</p>;
  }

  return (
    <div className="space-y-3">
      {/* Summary */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-lg bg-white border border-stone-200 px-2.5 py-1"><strong>{summary.people}</strong> people</span>
        <span className="rounded-lg bg-white border border-stone-200 px-2.5 py-1"><strong>{summary.services}</strong> services</span>
        <span className="rounded-lg bg-white border border-stone-200 px-2.5 py-1">Approved total <strong>{fmtMoney(summary.total)}</strong></span>
        {mode === "main" && summary.helpers > 0 && (
          <span className="rounded-lg bg-violet-50 border border-violet-100 text-violet-700 px-2.5 py-1">{summary.helpers} helper{summary.helpers > 1 ? "s" : ""} added people</span>
        )}
        {summary.pending > 0 && (
          <span className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-1">{summary.pending} waiting approval</span>
        )}
        {mode === "main" && summary.pending > 0 && (
          <button onClick={approveAllPending} className="font-semibold text-emerald-700 hover:underline">Approve all</button>
        )}
        <span className="ml-auto">
          <Btn variant="ghost" className="!px-3 !py-1.5 !text-xs" onClick={() => setAdding((v) => !v)}><Plus className="h-3.5 w-3.5" />Add person</Btn>
        </span>
      </div>

      {/* Add form */}
      {adding && (
        <div className="rounded-xl border border-[#c8963e]/30 bg-amber-50/40 p-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            {events.length > 1 ? (
              <Select label="Event" value={activeEventId} onChange={(e) => setEventId(e.target.value)}>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title} · {fmtDay(ev.eventDate)}</option>)}
              </Select>
            ) : (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-stone-600">Event</p>
                <p className="text-sm text-stone-800 py-2">{events[0].title} · {fmtDay(events[0].eventDate)}</p>
              </div>
            )}
            <Input label="Person's name *" value={person} onChange={(e) => setPerson(e.target.value)} placeholder="e.g. Bride, Riya (sister), Mother" />
          </div>
          <div className="space-y-2">
            {rows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-12 sm:col-span-6 space-y-1">
                  {idx === 0 && <p className="text-xs font-semibold text-stone-600">Service</p>}
                  <ServiceSelect
                    value={row.serviceName}
                    services={services}
                    onChange={(v) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, serviceName: v, rate: v === CUSTOM ? x.rate : priceFor(v, services) } : x)))}
                  />
                  {row.serviceName === CUSTOM && (
                    <input value={row.customName} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, customName: e.target.value } : x)))}
                      placeholder="Service name" className="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm" />
                  )}
                </div>
                <Input className="col-span-4 sm:col-span-2" label={idx === 0 ? "Qty" : undefined} type="number" min={1} value={String(row.quantity)}
                  onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))} />
                <Input className="col-span-6 sm:col-span-3" label={idx === 0 ? "Rate (₹)" : undefined} type="number" min={0} value={String(row.rate)}
                  onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? { ...x, rate: Number(e.target.value) } : x)))} />
                <div className="col-span-2 sm:col-span-1 flex justify-end pb-1">
                  {rows.length > 1 && (
                    <button aria-label="Remove service" onClick={() => setRows((p) => p.filter((_, i) => i !== idx))} className="rounded-lg p-2 text-red-400 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </div>
              </div>
            ))}
            <button onClick={() => setRows((p) => [...p, { serviceName: "", customName: "", quantity: 1, rate: 0 }])} className="text-xs font-semibold text-[#6b0f2b] hover:underline">+ Another service for this person</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={save} disabled={saving}>{saving ? "Saving…" : "Save person"}</Btn>
            <Btn variant="ghost" onClick={() => { resetForm(false); setAdding(false); }}>Close</Btn>
            {mode === "helper" && <p className="text-xs text-stone-500 self-center">The main artist will see and approve these.</p>}
          </div>
        </div>
      )}

      {/* List */}
      {loading ? (
        <p className="text-xs text-stone-400">Loading people…</p>
      ) : records.length === 0 ? (
        <p className="text-xs text-stone-400">No people added yet.</p>
      ) : (
        events.filter((ev) => byEvent.has(ev.id)).map((ev) => (
          <div key={ev.id} className="rounded-xl border border-stone-200 bg-white overflow-hidden">
            <div className="px-3 py-2 bg-stone-50 border-b border-stone-100 text-xs font-semibold text-stone-700">
              {ev.title} · {fmtDay(ev.eventDate)}
            </div>
            <div className="divide-y divide-stone-100">
              {[...(byEvent.get(ev.id) ?? new Map()).entries()].map(([name, recs]) => (
                <div key={name} className="px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-stone-900"><UserRound className="h-3.5 w-3.5 text-[#6b0f2b]" />{name}</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {(recs as RecordItem[]).map((rec) => (
                      <li key={rec.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="text-stone-800 font-medium">{rec.serviceName}</span>
                        <span className="text-stone-500">{rec.quantity} × {fmtMoney(rec.actualAmount)} = <strong className="text-stone-800">{fmtMoney(rec.quantity * rec.actualAmount)}</strong></span>
                        {mode === "main" && (
                          <span className={`rounded-md px-1.5 py-0.5 ${rec.artistId === myArtistId ? "bg-stone-100 text-stone-500" : "bg-violet-50 text-violet-700"}`}>
                            by {rec.artistId === myArtistId ? "you" : `${rec.artist.displayName} (@${rec.artist.username})`}
                          </span>
                        )}
                        {rec.approvalStatus !== "APPROVED" && <Badge status={rec.approvalStatus} />}
                        <span className="ml-auto flex items-center gap-1">
                          {mode === "main" && rec.approvalStatus !== "APPROVED" && (
                            <button onClick={() => decide(rec, "APPROVE")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-50"><CheckCircle2 className="h-3.5 w-3.5" />Approve</button>
                          )}
                          {mode === "main" && rec.approvalStatus === "PENDING" && (
                            <button onClick={() => decide(rec, "REJECT")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-red-600 hover:bg-red-50"><XCircle className="h-3.5 w-3.5" />Reject</button>
                          )}
                          {canChange(rec) && (
                            <>
                              <button aria-label="Edit" onClick={() => { setEditing(rec); setEditForm({ participant: rec.participant ?? "", serviceName: rec.serviceName, quantity: rec.quantity, actualAmount: rec.actualAmount }); }} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"><Edit3 className="h-3.5 w-3.5" /></button>
                              <button aria-label="Remove" onClick={() => remove(rec)} className="rounded-lg p-1.5 text-red-400 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                            </>
                          )}
                        </span>
                        {editing?.id === rec.id && (
                          <div className="basis-full grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-lg bg-stone-50 p-2 mt-1">
                            <Input value={editForm.participant} onChange={(e) => setEditForm((p) => ({ ...p, participant: e.target.value }))} placeholder="Person" />
                            <Input value={editForm.serviceName} onChange={(e) => setEditForm((p) => ({ ...p, serviceName: e.target.value }))} placeholder="Service" className="sm:col-span-2" />
                            <Input type="number" min={1} value={String(editForm.quantity)} onChange={(e) => setEditForm((p) => ({ ...p, quantity: Number(e.target.value) }))} />
                            <Input type="number" min={0} value={String(editForm.actualAmount)} onChange={(e) => setEditForm((p) => ({ ...p, actualAmount: Number(e.target.value) }))} />
                            <div className="col-span-2 sm:col-span-5 flex gap-2">
                              <Btn className="!py-1.5 !text-xs" onClick={saveEdit}>Save</Btn>
                              <Btn variant="ghost" className="!py-1.5 !text-xs" onClick={() => setEditing(null)}>Cancel</Btn>
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
