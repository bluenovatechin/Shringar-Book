"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ClipboardList, Copy, Minus, Plus, Trash2, UserRound, X } from "lucide-react";
import { INDIAN_WEDDING_SERVICE_CATALOG } from "@/lib/serviceCatalog";
import { api, confirmDiscard, errMsg, fmtMoney, useDialogFocus, useUnsavedGuard, fieldCls, todayKey, Btn } from "../_lib/ui";
import type { ServiceItem } from "../_lib/ui";

/**
 * Full-screen form to record the people made ready at an event:
 * one card per person → name + the services they got (tap to pick),
 * each with quantity and rate. Saves everyone in one go.
 */

interface TeamEvent { id: string; title: string; eventDate: string }
interface PickedService { name: string; qty: number; rate: number }
interface PersonDraft { key: number; name: string; services: PickedService[]; showAll: boolean; custom: string }

const NEW_PREFIX = "new:";
const NEW_OTHER = "new-other";
const OTHER_SERVICE = "__other_service__";
const EVENT_NAMES = ["Haldi", "Mehndi", "Sangeet", "Wedding", "Reception", "Engagement / Roka", "Pre-wedding shoot", "Festival / Pooja"];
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
  showToast: (m: string) => void; onClose: () => void; onSaved: () => void; onEventsChanged?: (newEventId: string) => void;
}) {
  const mine = services.filter((s) => s.isActive);
  const mineNames = new Set(mine.map((s) => s.name));
  const [eventId, setEventId] = useState(
    defaultEventId && (events.some((e) => e.id === defaultEventId) || defaultEventId.startsWith(NEW_PREFIX) || defaultEventId === NEW_OTHER)
      ? defaultEventId
      : events[0]?.id ?? NEW_OTHER
  );
  const [otherName, setOtherName] = useState("");
  const [newDate, setNewDate] = useState(events[0]?.eventDate.slice(0, 10) ?? todayKey());
  const isNew = eventId === NEW_OTHER || eventId.startsWith(NEW_PREFIX);
  const [people, setPeople] = useState<PersonDraft[]>([newPerson()]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [saving, setSaving] = useState(false);
  const lastNameRef = useRef<HTMLInputElement | null>(null);

  const [saved, setSaved] = useState(false);
  const dirty = !saved && (people.some((p) => p.name.trim() || p.services.length > 0) || pasteText.trim().length > 0 || otherName.trim().length > 0);
  useUnsavedGuard(dirty);
  const requestClose = () => { if (confirmDiscard("Close without saving? The names you typed will be lost.")) onClose(); };
  const sheetRef = useRef<HTMLDivElement>(null);
  useDialogFocus(sheetRef, requestClose);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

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
      if (isNew) {
        const title = eventId === NEW_OTHER ? otherName.trim() : eventId.slice(NEW_PREFIX.length);
        if (title.length < 2 || !newDate) { showToast("Enter the event name and date"); return; }
        const ev = await api<{ events: { id: string }[] }>("/api/events", "POST", { bookingId, titlePrefix: title, dates: [newDate] });
        if (!ev.ok || !ev.data?.events?.[0]) { showToast(errMsg(ev, "Could not add event")); return; }
        target = ev.data.events[0].id;
        setEventId(target); // a retry after a failed save must not create the event twice
        onEventsChanged?.(target);
      }
      if (!target) { showToast("Choose an event"); return; }
      const rows = named.flatMap((p) => {
        const active = p.services.filter((s) => s.qty > 0);
        return active.length
          ? active.map((s) => ({ participant: p.name.trim(), serviceName: s.name, quantity: Math.round(s.qty), actualAmount: Math.max(0, Math.round(s.rate || 0)) }))
          : [{ participant: p.name.trim(), serviceName: "", quantity: 1, actualAmount: 0 }];
      });
      const r = await api("/api/service-records", "POST", { eventId: target, rows });
      if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
      showToast(`${named.length} ${named.length === 1 ? "person" : "people"} saved${isMain ? "" : " — the main artist will approve"}`);
      setSaved(true);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const modal = (
    <div className="fixed inset-0 z-[75] flex bg-black/40 md:items-center md:justify-center md:p-6" role="dialog" aria-modal="true" aria-label="Add people"
      onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div ref={sheetRef} tabIndex={-1} className="flex h-[100dvh] w-full flex-col bg-[#fdf8f3] outline-none md:h-[90vh] md:max-w-2xl md:overflow-hidden md:rounded-3xl md:shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-2 bg-[#6b0f2b] px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] text-white">
          <button onClick={requestClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold leading-tight">Add people</p>
            <p className="truncate text-xs text-amber-100/80">Who did you make ready, and with what?</p>
          </div>
          <button onClick={() => setPasteOpen((v) => !v)} className="flex min-h-10 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold hover:bg-white/20">
            <ClipboardList className="h-4 w-4" /><span className="hidden min-[380px]:inline">Paste list</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
          {/* Event — one dropdown: existing events, or start a new one */}
          <section className="rounded-2xl border border-stone-200 bg-white p-3 space-y-2">
            <label htmlFor="add-people-event" className="block text-xs font-semibold uppercase tracking-wide text-stone-500">Event</label>
            <div className="relative">
              <select id="add-people-event" value={eventId} onChange={(e) => setEventId(e.target.value)}
                className={`${fieldCls} appearance-none pr-10 font-semibold`}>
                {events.length > 0 && (
                  <optgroup label="This booking's events">
                    {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title} · {new Date(ev.eventDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}</option>)}
                  </optgroup>
                )}
                <optgroup label="Add a new event">
                  {EVENT_NAMES.map((n) => <option key={n} value={NEW_PREFIX + n}>+ {n}</option>)}
                  <option value={NEW_OTHER}>+ Other (type a name)</option>
                </optgroup>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            </div>
            {isNew && (
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                {eventId === NEW_OTHER && (
                  <input autoFocus aria-label="Event name" value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="Event name — e.g. Cocktail night" className={fieldCls} />
                )}
                <label className={`flex items-center gap-2 ${eventId === NEW_OTHER ? "" : "min-[400px]:col-span-2"}`}>
                  <span className="shrink-0 text-xs font-semibold text-stone-500">Date</span>
                  <input aria-label="Event date" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={fieldCls} />
                </label>
              </div>
            )}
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

                  {/* Services: one dropdown — pick to add, picked ones are listed below */}
                  <div className="space-y-2">
                    <div className="relative">
                      <select aria-label={`Add a service for person ${idx + 1}`} value=""
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === OTHER_SERVICE) update(p.key, (x) => ({ ...x, showAll: true }));
                          else if (v && !pickedNames.has(v)) toggleService(p.key, v);
                        }}
                        className={`${fieldCls} appearance-none pr-10 text-stone-600`}>
                        <option value="">{p.services.length ? "+ Add another service" : "+ Add a service (optional)"}</option>
                        {mine.length > 0 && (
                          <optgroup label="My services">
                            {mine.filter((s) => !pickedNames.has(s.name)).map((s) => <option key={s.id} value={s.name}>{s.name} · {fmtMoney(s.price)}</option>)}
                          </optgroup>
                        )}
                        {mine.length === 0 && INDIAN_WEDDING_SERVICE_CATALOG.map((c) => {
                          const items = c.items.filter((i) => !mineNames.has(i.name) && !pickedNames.has(i.name));
                          return items.length ? (
                            <optgroup key={c.category} label={c.category}>
                              {items.map((i) => <option key={i.name} value={i.name}>{i.name} · {fmtMoney(i.defaultPrice)}</option>)}
                            </optgroup>
                          ) : null;
                        })}
                        <option value={OTHER_SERVICE}>Other (type a name)…</option>
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    </div>
                    {p.showAll && (
                      <div className="flex gap-2">
                        <input autoFocus value={p.custom} onChange={(e) => update(p.key, (x) => ({ ...x, custom: e.target.value }))} placeholder="Service name…" aria-label="Other service" className={fieldCls} />
                        <Btn variant="ghost" onClick={() => { const n = p.custom.trim(); if (n && !pickedNames.has(n)) toggleService(p.key, n); update(p.key, (x) => ({ ...x, custom: "", showAll: false })); }}>Add</Btn>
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
                            <button aria-label="Less" onClick={() => update(p.key, (x) => ({ ...x, services: x.services.map((v) => (v.name === s.name ? { ...v, qty: Math.max(0, v.qty - 1) } : v)) }))} className="flex h-9 w-9 items-center justify-center text-stone-500"><Minus className="h-4 w-4" /></button>
                            <span className="w-6 text-center text-sm font-semibold tabular-nums">{s.qty}</span>
                            <button aria-label="More" onClick={() => update(p.key, (x) => ({ ...x, services: x.services.map((v) => (v.name === s.name ? { ...v, qty: v.qty + 1 } : v)) }))} className="flex h-9 w-9 items-center justify-center text-stone-500"><Plus className="h-4 w-4" /></button>
                          </div>
                          <label className="flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 transition focus-within:border-b-2 focus-within:border-b-[#6b0f2b]">
                            <span className="text-sm text-stone-400">₹</span>
                            <input type="number" inputMode="numeric" min={0} value={s.rate || ""} placeholder="0" aria-label={`Rate for ${s.name}`}
                              onChange={(e) => update(p.key, (x) => ({ ...x, services: x.services.map((v) => (v.name === s.name ? { ...v, rate: Number(e.target.value) } : v)) }))}
                              className="h-9 w-20 bg-transparent text-base outline-none! focus:outline-none! focus-visible:outline-none! sm:text-sm" />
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

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}
