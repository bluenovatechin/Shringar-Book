"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ClipboardList, Copy, Minus, Plus, Trash2, UserRound, X } from "lucide-react";
import { INDIAN_WEDDING_SERVICE_CATALOG } from "@/lib/serviceCatalog";
import { api, errMsg, fmtDay, fmtMoney, fieldCls, todayKey, Btn } from "../_lib/ui";
import type { ServiceItem } from "../_lib/ui";

/**
 * Full-screen form to record the people made ready at an event:
 * one card per person → name + the services they got (tap to pick),
 * each with quantity and rate. Saves everyone in one go.
 */

interface TeamEvent { id: string; title: string; eventDate: string }
interface PickedService { name: string; qty: number; rate: number }
interface PersonDraft { key: number; name: string; services: PickedService[]; showAll: boolean; custom: string }

const NEW_EVENT = "__new__";
let keySeq = 1;
const newPerson = (services: PickedService[] = []): PersonDraft => ({ key: keySeq++, name: "", services, showAll: false, custom: "" });

function catalogPrice(name: string, mine: ServiceItem[]) {
  return mine.find((s) => s.name === name)?.price
    ?? INDIAN_WEDDING_SERVICE_CATALOG.flatMap((c) => c.items).find((i) => i.name === name)?.defaultPrice
    ?? 0;
}

export default function AddPeopleSheet({
  bookingId, events, isMain, services, defaultEventId, showToast, onClose, onSaved, onEventsChanged,
}: {
  bookingId: string; events: TeamEvent[]; isMain: boolean; services: ServiceItem[]; defaultEventId?: string;
  showToast: (m: string) => void; onClose: () => void; onSaved: () => void; onEventsChanged?: () => void;
}) {
  const mine = services.filter((s) => s.isActive);
  const [eventId, setEventId] = useState(defaultEventId && events.some((e) => e.id === defaultEventId) ? defaultEventId : events[0]?.id ?? (isMain ? NEW_EVENT : ""));
  const [newEvent, setNewEvent] = useState({ title: "", date: events[0]?.eventDate.slice(0, 10) ?? todayKey() });
  const [people, setPeople] = useState<PersonDraft[]>([newPerson()]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [saving, setSaving] = useState(false);
  const lastNameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  // Focus the newest person's name field.
  useEffect(() => { lastNameRef.current?.focus(); }, [people.length]);

  const update = (key: number, fn: (p: PersonDraft) => PersonDraft) => setPeople((ps) => ps.map((p) => (p.key === key ? fn(p) : p)));
  const toggleService = (key: number, name: string) =>
    update(key, (p) => p.services.some((s) => s.name === name)
      ? { ...p, services: p.services.filter((s) => s.name !== name) }
      : { ...p, services: [...p.services, { name, qty: 1, rate: catalogPrice(name, mine) }] });

  const named = people.filter((p) => p.name.trim());
  const serviceCount = named.reduce((s, p) => s + p.services.length, 0);
  const total = named.reduce((s, p) => s + p.services.reduce((x, v) => x + v.qty * v.rate, 0), 0);

  function addFromPaste() {
    const names = [...new Set(pasteText.split(/\n|,/).map((n) => n.trim()).filter(Boolean))];
    if (!names.length) { setPasteOpen(false); return; }
    setPeople((ps) => [...ps.filter((p) => p.name.trim() || p.services.length), ...names.map((name) => ({ ...newPerson(), name }))]);
    setPasteText("");
    setPasteOpen(false);
  }

  async function save() {
    if (named.length === 0) { showToast("Write at least one name"); return; }
    setSaving(true);
    try {
      let target = eventId;
      if (target === NEW_EVENT) {
        if (!newEvent.title.trim() || !newEvent.date) { showToast("Enter the event name and date"); return; }
        const ev = await api<{ events: { id: string }[] }>("/api/events", "POST", { bookingId, titlePrefix: newEvent.title.trim(), dates: [newEvent.date] });
        if (!ev.ok || !ev.data?.events?.[0]) { showToast(errMsg(ev, "Could not add event")); return; }
        target = ev.data.events[0].id;
        onEventsChanged?.();
      }
      if (!target) { showToast("Choose an event"); return; }
      const rows = named.flatMap((p) =>
        p.services.length
          ? p.services.map((s) => ({ participant: p.name.trim(), serviceName: s.name, quantity: Math.max(1, Math.round(s.qty)), actualAmount: Math.max(0, Math.round(s.rate || 0)) }))
          : [{ participant: p.name.trim(), serviceName: "", quantity: 1, actualAmount: 0 }]
      );
      const r = await api("/api/service-records", "POST", { eventId: target, rows });
      if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
      showToast(`${named.length} ${named.length === 1 ? "person" : "people"} saved${isMain ? "" : " — the main artist will approve"}`);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[75] flex bg-black/40 md:items-center md:justify-center md:p-6" role="dialog" aria-modal="true" aria-label="Add people"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex h-[100dvh] w-full flex-col bg-[#fdf8f3] md:h-[90vh] md:max-w-2xl md:overflow-hidden md:rounded-3xl md:shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-2 bg-[#6b0f2b] px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-white">
          <button onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold leading-tight">Add people</p>
            <p className="truncate text-xs text-amber-100/80">Who did you make ready, and with what?</p>
          </div>
          <button onClick={() => setPasteOpen((v) => !v)} className="flex min-h-10 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold hover:bg-white/20">
            <ClipboardList className="h-4 w-4" /><span className="hidden min-[380px]:inline">Paste list</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
          {/* Event */}
          <section>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Event</p>
            <div className="-mx-4 overflow-x-auto px-4 no-scrollbar">
              <div className="flex gap-2">
                {events.map((ev) => {
                  const on = eventId === ev.id;
                  return (
                    <button key={ev.id} onClick={() => setEventId(ev.id)} aria-pressed={on}
                      className={`flex shrink-0 flex-col items-start rounded-2xl border px-3.5 py-2 text-left transition ${on ? "border-[#6b0f2b] bg-[#6b0f2b] text-white shadow-sm" : "border-stone-200 bg-white text-stone-700 hover:border-stone-300"}`}>
                      <span className="max-w-[12rem] truncate text-sm font-semibold">{ev.title}</span>
                      <span className={`text-[11px] ${on ? "text-amber-100/90" : "text-stone-500"}`}>{fmtDay(ev.eventDate)}</span>
                    </button>
                  );
                })}
                {isMain && (
                  <button onClick={() => setEventId(NEW_EVENT)} aria-pressed={eventId === NEW_EVENT}
                    className={`flex shrink-0 items-center gap-1.5 rounded-2xl border border-dashed px-3.5 py-2 text-sm font-semibold transition ${eventId === NEW_EVENT ? "border-[#6b0f2b] bg-[#6b0f2b]/5 text-[#6b0f2b]" : "border-stone-300 text-stone-600"}`}>
                    <Plus className="h-4 w-4" />New event
                  </button>
                )}
              </div>
            </div>
            {eventId === NEW_EVENT && (
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-2xl border border-stone-200 bg-white p-3 min-[400px]:grid-cols-2">
                <input aria-label="Event name" value={newEvent.title} onChange={(e) => setNewEvent((p) => ({ ...p, title: e.target.value }))} placeholder="Event name — Haldi, Sangeet…" className={fieldCls} />
                <input aria-label="Event date" type="date" value={newEvent.date} onChange={(e) => setNewEvent((p) => ({ ...p, date: e.target.value }))} className={fieldCls} />
              </div>
            )}
            {!isMain && events.length === 0 && <p className="mt-2 text-sm text-amber-700">The main artist hasn&apos;t added events yet.</p>}
          </section>

          {/* Paste many names */}
          {pasteOpen && (
            <section className="rounded-2xl border border-stone-200 bg-white p-3 space-y-2">
              <p className="text-sm font-semibold text-stone-800">Paste names — one per line</p>
              <textarea autoFocus rows={5} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={"Bride\nRiya (sister)\nMother\nAunty Meena"} className={`${fieldCls} resize-y`} />
              <div className="grid grid-cols-2 gap-2">
                <Btn onClick={addFromPaste}>Add these people</Btn>
                <Btn variant="ghost" onClick={() => setPasteOpen(false)}>Cancel</Btn>
              </div>
            </section>
          )}

          {/* People */}
          {people.map((p, idx) => {
            const pickedNames = new Set(p.services.map((s) => s.name));
            const quick = mine.length ? mine.map((s) => ({ name: s.name, price: s.price })) : INDIAN_WEDDING_SERVICE_CATALOG.slice(0, 2).flatMap((c) => c.items.slice(0, 3)).map((i) => ({ name: i.name, price: i.defaultPrice }));
            const quickNames = new Set(quick.map((q) => q.name));
            const personTotal = p.services.reduce((s, v) => s + v.qty * v.rate, 0);
            return (
              <section key={p.key} className="rounded-2xl border border-stone-200 bg-white shadow-sm">
                <div className="flex items-center gap-2 border-b border-stone-100 px-3 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#6b0f2b]/10 text-xs font-bold text-[#6b0f2b]">{idx + 1}</span>
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-700">{p.name.trim() || "New person"}</p>
                  {personTotal > 0 && <span className="text-xs font-semibold text-stone-500">{fmtMoney(personTotal)}</span>}
                  {people.length > 1 && (
                    <button aria-label={`Remove person ${idx + 1}`} onClick={() => setPeople((ps) => ps.filter((x) => x.key !== p.key))} className="flex h-9 w-9 items-center justify-center rounded-full text-stone-400 hover:bg-red-50 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
                <div className="space-y-3 p-3">
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input ref={idx === people.length - 1 ? lastNameRef : undefined} value={p.name} aria-label={`Name of person ${idx + 1}`}
                      onChange={(e) => update(p.key, (x) => ({ ...x, name: e.target.value }))}
                      placeholder="Name — Bride, Riya (sister), Mother…" className={`${fieldCls} pl-9`} />
                  </div>

                  {/* Service chips */}
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-stone-500">Services <span className="font-normal text-stone-400">(optional — tap to add)</span></p>
                    <div className="flex flex-wrap gap-1.5">
                      {quick.map((q) => {
                        const on = pickedNames.has(q.name);
                        return (
                          <button key={q.name} onClick={() => toggleService(p.key, q.name)} aria-pressed={on}
                            className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition ${on ? "border-[#6b0f2b] bg-[#6b0f2b] text-white" : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300"}`}>
                            {on && <Check className="h-3.5 w-3.5" />}{q.name}<span className={on ? "text-white/70" : "text-stone-400"}>· {fmtMoney(q.price)}</span>
                          </button>
                        );
                      })}
                      <button onClick={() => update(p.key, (x) => ({ ...x, showAll: !x.showAll }))}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed border-stone-300 px-3 text-xs font-semibold text-stone-600">
                        More<ChevronDown className={`h-3.5 w-3.5 transition ${p.showAll ? "rotate-180" : ""}`} />
                      </button>
                    </div>
                    {p.showAll && (
                      <div className="mt-2 max-h-64 space-y-2 overflow-y-auto rounded-xl bg-stone-50 p-2">
                        {INDIAN_WEDDING_SERVICE_CATALOG.map((c) => {
                          const items = c.items.filter((i) => !quickNames.has(i.name));
                          if (!items.length) return null;
                          return (
                            <div key={c.category}>
                              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">{c.category}</p>
                              <div className="flex flex-wrap gap-1.5">
                                {items.map((i) => {
                                  const on = pickedNames.has(i.name);
                                  return (
                                    <button key={i.name} onClick={() => toggleService(p.key, i.name)} aria-pressed={on}
                                      className={`min-h-8 rounded-full border px-2.5 text-xs font-medium transition ${on ? "border-[#6b0f2b] bg-[#6b0f2b] text-white" : "border-stone-200 bg-white text-stone-700"}`}>
                                      {i.name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                        <div className="flex gap-2 pt-1">
                          <input value={p.custom} onChange={(e) => update(p.key, (x) => ({ ...x, custom: e.target.value }))} placeholder="Other service…" aria-label="Other service" className={fieldCls} />
                          <Btn variant="ghost" onClick={() => { const n = p.custom.trim(); if (!n) return; if (!pickedNames.has(n)) toggleService(p.key, n); update(p.key, (x) => ({ ...x, custom: "" })); }}>Add</Btn>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Picked services: qty + rate */}
                  {p.services.length > 0 && (
                    <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                      {p.services.map((s) => (
                        <li key={s.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                          <p className="min-w-0 flex-1 basis-40 text-sm font-medium text-stone-800">{s.name}</p>
                          <div className="flex items-center rounded-full border border-stone-200" aria-label={`Quantity for ${s.name}`}>
                            <button aria-label="Less" onClick={() => update(p.key, (x) => ({ ...x, services: x.services.map((v) => (v.name === s.name ? { ...v, qty: Math.max(1, v.qty - 1) } : v)) }))} className="flex h-9 w-9 items-center justify-center text-stone-500"><Minus className="h-4 w-4" /></button>
                            <span className="w-6 text-center text-sm font-semibold tabular-nums">{s.qty}</span>
                            <button aria-label="More" onClick={() => update(p.key, (x) => ({ ...x, services: x.services.map((v) => (v.name === s.name ? { ...v, qty: v.qty + 1 } : v)) }))} className="flex h-9 w-9 items-center justify-center text-stone-500"><Plus className="h-4 w-4" /></button>
                          </div>
                          <label className="flex items-center gap-1 rounded-xl border border-stone-200 px-2">
                            <span className="text-sm text-stone-400">₹</span>
                            <input type="number" inputMode="numeric" min={0} value={s.rate || ""} placeholder="0" aria-label={`Rate for ${s.name}`}
                              onChange={(e) => update(p.key, (x) => ({ ...x, services: x.services.map((v) => (v.name === s.name ? { ...v, rate: Number(e.target.value) } : v)) }))}
                              className="h-9 w-20 bg-transparent text-base outline-none sm:text-sm" />
                          </label>
                          <button aria-label={`Remove ${s.name}`} onClick={() => toggleService(p.key, s.name)} className="flex h-9 w-9 items-center justify-center rounded-full text-stone-400 hover:bg-red-50 hover:text-red-500"><X className="h-4 w-4" /></button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            );
          })}

          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
            <button onClick={() => setPeople((ps) => [...ps, newPerson()])}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#6b0f2b]/30 text-sm font-semibold text-[#6b0f2b] hover:bg-[#6b0f2b]/5">
              <Plus className="h-4 w-4" />Add another person
            </button>
            {people.length > 0 && people[people.length - 1].services.length > 0 && (
              <button onClick={() => setPeople((ps) => [...ps, newPerson(ps[ps.length - 1].services.map((s) => ({ ...s })))])}
                className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 text-sm font-semibold text-stone-600 hover:bg-stone-50">
                <Copy className="h-4 w-4" />Next person, same services
              </button>
            )}
          </div>
        </div>

        {/* Sticky footer */}
        <div className="border-t border-stone-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-stone-900">{named.length} {named.length === 1 ? "person" : "people"}{serviceCount ? ` · ${serviceCount} service${serviceCount === 1 ? "" : "s"}` : ""}</p>
              <p className="text-xs text-stone-500">{total ? `Total ${fmtMoney(total)}` : "Services are optional"}</p>
            </div>
            <Btn className="min-w-32" disabled={saving || named.length === 0} onClick={save}>{saving ? "Saving…" : "Save"}</Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
