"use client";

import { useEffect, useRef, useState } from "react";
import { Ban, ChevronLeft, ChevronRight, ExternalLink, UsersRound } from "lucide-react";
import {
  api, errMsg, fmtDay, todayKey, useSingleFlight, Badge, Btn, Card, Input, Segmented,
  type AvailBlock, type CalEvent,
} from "../_lib/ui";

/**
 * Month view by calendar day. No times anywhere — a day can hold several
 * clients, and the artist decides how many to take.
 */
function chipColor(e: CalEvent) {
  if (e.role === "HELPER") return "bg-violet-200 text-violet-900";
  if (e.booking.status === "CONFIRMED" || e.booking.status === "COMPLETED") return "bg-emerald-200 text-emerald-900";
  return "bg-amber-100 text-amber-900";
}

export default function CalendarTab({
  calMonth, setCalMonth, calBlocks, calEvents, showToast, reload, openBooking, startOnToday = false,
}: {
  calMonth: Date; setCalMonth: (m: Date) => void; calBlocks: AvailBlock[]; calEvents: CalEvent[];
  showToast: (m: string) => void; reload: () => void; openBooking: (bookingId: string) => void;
  /** Opened from "Block date": today is picked and the day panel is shown. */
  startOnToday?: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(() => (startOnToday ? todayKey() : null));
  const panelRef = useRef<HTMLDivElement>(null);
  // On phones the day panel sits under the calendar: bring it into view.
  useEffect(() => {
    if (!startOnToday) return;
    const t = setTimeout(() => panelRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 150);
    return () => clearTimeout(t);
  }, [startOnToday]);
  const [view, setView] = useState<"month" | "agenda">("month");
  const [reason, setReason] = useState("");
  const { isBusy, runOnce } = useSingleFlight();

  const year = calMonth.getFullYear();
  const month = calMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = calMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const keyOf = (day: number) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const eventsOn = (key: string) => calEvents.filter((e) => e.eventDate.startsWith(key));
  const blocksOn = (key: string) => calBlocks.filter((b) => b.blockDate.startsWith(key));

  async function block(key: string) {
    await runOnce(`block:${key}`, async () => {
      const r = await api("/api/availability", "POST", { blockDate: key, reason: reason || null });
      if (!r.ok) { showToast(errMsg(r, "Could not block day")); return; }
      setReason("");
      showToast("Day marked unavailable");
      reload();
    });
  }
  async function unblock(id: string) {
    await runOnce(`unblock:${id}`, async () => {
      const r = await api("/api/availability", "DELETE", { blockId: id });
      if (!r.ok) { showToast(errMsg(r, "Could not unblock")); return; }
      reload();
    });
  }

  const selEvents = selected ? eventsOn(selected) : [];
  const selBlocks = selected ? blocksOn(selected) : [];
  const selClients = new Set(selEvents.map((e) => e.booking.id)).size;

  return (
    <div className="space-y-4">
      {/* Month switcher — full width on phones */}
      <div className="flex flex-wrap items-center gap-2">
        <button aria-label="Previous month" onClick={() => { setSelected(null); setCalMonth(new Date(year, month - 1, 1)); }} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white hover:bg-stone-50"><ChevronLeft className="h-5 w-5" /></button>
        <p className="min-w-0 flex-1 truncate text-center text-base font-bold text-stone-900 md:flex-none md:text-left md:text-lg">{monthName}</p>
        <button aria-label="Next month" onClick={() => { setSelected(null); setCalMonth(new Date(year, month + 1, 1)); }} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white hover:bg-stone-50"><ChevronRight className="h-5 w-5" /></button>
        <button onClick={() => { const n = new Date(); setSelected(todayStr); setCalMonth(new Date(n.getFullYear(), n.getMonth(), 1)); }}
          className="h-11 shrink-0 rounded-full border border-stone-200 bg-white px-4 text-sm font-semibold text-[#6b0f2b] hover:bg-stone-50 md:ml-auto">Today</button>
        <Segmented value={view} onChange={setView} options={[{ key: "month", label: "Month" }, { key: "agenda", label: "Agenda", count: calEvents.length }]} />
      </div>

      {view === "agenda" ? (
        <Card className="divide-y divide-stone-100 overflow-hidden">
          {calEvents.length === 0 ? (
            <p className="p-8 text-center text-sm text-stone-500">No events in {monthName}.</p>
          ) : (
            calEvents.map((e) => (
              <div key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-stone-900">{e.booking.clientName}</p>
                    {e.role === "HELPER" ? <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">Helping</span> : <Badge status={e.booking.status} />}
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">{fmtDay(e.eventDate)} · {e.title}{e.venue ? ` · ${e.venue}` : ""}</p>
                </div>
                {e.role === "MAIN" && (
                  <Btn size="sm" variant="ghost" onClick={() => openBooking(e.booking.id)}>Open</Btn>
                )}
              </div>
            ))
          )}
        </Card>
      ) : (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="p-2 sm:p-4">
          <div className="grid grid-cols-7 mb-1">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="text-center text-xs font-semibold text-stone-500 py-1.5">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
            {Array.from({ length: firstDay }).map((_, i) => <div key={`e-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const key = keyOf(day);
              const evs = eventsOn(key);
              const blocked = blocksOn(key).length > 0;
              const hasConfirmed = evs.some((e) => e.booking.status === "CONFIRMED" || e.booking.status === "COMPLETED");
              const clients = new Set(evs.map((e) => e.booking.id)).size;
              const isToday = key === todayStr;
              const isSel = key === selected;
              return (
                <button key={day} onClick={() => setSelected(isSel ? null : key)}
                  className={`min-h-[52px] sm:min-h-[76px] rounded-lg sm:rounded-xl border p-1 text-left text-xs transition ${isSel ? "ring-2 ring-[#6b0f2b]" : ""} ${blocked ? "border-red-200 bg-red-50" : hasConfirmed ? "border-emerald-200 bg-emerald-50" : isToday ? "border-[#6b0f2b] bg-[#6b0f2b]/5" : evs.length ? "border-emerald-100 bg-white" : "border-stone-100 bg-white/60 hover:border-stone-200"}`}>
                  <div className="flex items-center justify-between">
                    <span className={`font-bold ${isToday ? "text-[#6b0f2b]" : "text-stone-700"}`}>{day}</span>
                    {clients > 1 && <span className="rounded-full bg-[#6b0f2b] px-1 sm:px-1.5 text-[9px] sm:text-[10px] font-bold leading-4 text-white">{clients}</span>}
                    {blocked && <Ban className="h-3 w-3 text-red-600" />}
                  </div>
                  {/* phones: dots */}
                  <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                    {evs.slice(0, 4).map((e) => <span key={e.id} className={`h-1.5 w-1.5 rounded-full ${chipColor(e).split(" ")[0]}`} />)}
                  </div>
                  {/* larger screens: names */}
                  <div className="hidden sm:block">
                    {evs.slice(0, 2).map((e) => (
                      <div key={e.id} className={`mt-0.5 truncate rounded px-1 text-[10px] ${chipColor(e)}`}>{e.booking.clientName}</div>
                    ))}
                    {evs.length > 2 && <div className="mt-0.5 text-[10px] text-stone-500">+{evs.length - 2} more</div>}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Day panel */}
        <div ref={panelRef} className="h-fit scroll-mt-20">
        <Card className="p-4 h-fit">
          {!selected ? (
            <p className="text-sm text-stone-500">Tap a day to see who is booked and to mark it unavailable.</p>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="font-bold text-stone-900">{fmtDay(selected)}</p>
                <p className="text-xs text-stone-500">{selClients === 0 ? "Free day" : `${selClients} client${selClients > 1 ? "s" : ""} on this day`}</p>
              </div>
              {selEvents.map((e) => (
                <div key={e.id} className="rounded-xl border border-stone-200 bg-white p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-stone-900 truncate">{e.booking.clientName}</p>
                    {e.role === "HELPER" ? <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">Helping</span> : <Badge status={e.booking.status} />}
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">{e.title}{e.venue ? ` · ${e.venue}` : ""}</p>
                  {e.role === "HELPER" && <p className="text-xs text-stone-500">for {e.mainArtist.displayName}</p>}
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1 text-stone-500"><UsersRound className="h-3 w-3" />{e._count.serviceRecords} people/services</span>
                    {e.role === "MAIN" && (
                      <button onClick={() => openBooking(e.booking.id)} className="inline-flex items-center gap-1 font-semibold text-[#6b0f2b] hover:underline">Open<ExternalLink className="h-3 w-3" /></button>
                    )}
                  </div>
                </div>
              ))}
              {selBlocks.map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-xl bg-red-50 border border-red-100 px-3 py-2 text-xs text-red-700">
                  <span>Unavailable{b.reason ? ` · ${b.reason}` : ""}</span>
                  <button disabled={isBusy(`unblock:${b.id}`)} onClick={() => void unblock(b.id)} className="font-semibold hover:underline disabled:opacity-50">
                    {isBusy(`unblock:${b.id}`) ? "Unblocking…" : "Unblock"}
                  </button>
                </div>
              ))}
              {selBlocks.length === 0 && (
                <div className="space-y-2 pt-2 border-t border-stone-100">
                  <Input placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <Btn variant="ghost" className="w-full" disabled={isBusy(`block:${selected}`)} onClick={() => block(selected)}>
                    <Ban className="h-3.5 w-3.5" />{isBusy(`block:${selected}`) ? "Blocking…" : "Mark day unavailable"}
                  </Btn>
                  <p className="text-[11px] text-stone-500">Clients can&apos;t send enquiries for unavailable days.</p>
                </div>
              )}
            </div>
          )}
        </Card>
        </div>
      </div>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-stone-600 sm:flex sm:flex-wrap">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-200" />Confirmed</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-100 border border-amber-200" />Enquiry / not confirmed</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-violet-200" />Helping another artist</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-red-100 border border-red-200" />Unavailable</span>
        <span className="flex items-center gap-1.5"><span className="rounded-full bg-[#6b0f2b] px-1.5 text-[10px] font-bold text-white">2</span>Clients that day</span>
      </div>
    </div>
  );
}
