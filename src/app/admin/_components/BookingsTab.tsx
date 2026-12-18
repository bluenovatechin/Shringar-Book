"use client";

import { useEffect, useState } from "react";
import { Search, Trash2 } from "lucide-react";
import { api, errMsg, fmt, fmtDay, Card, Input, Select } from "../../dashboard/_lib/ui";
import { Pager, type AdminCtx, type Paging } from "../_lib/admin";

interface AdminBooking {
  id: string;
  clientName: string;
  clientPhone: string;
  occasion: string;
  status: string;
  createdAt: string;
  events: { eventDate: string }[];
  _count: { invoices: number };
  artist: { displayName: string; username: string };
}

/** The many internal booking statuses collapse to the three an admin can set. */
const simpleStatus = (s: string) =>
  s === "CONFIRMED" || s === "COMPLETED" ? "CONFIRMED" : s === "CANCELLED" || s === "REJECTED" ? "CANCELLED" : "NEW_ENQUIRY";

export default function BookingsTab({ ctx }: { ctx: AdminCtx }) {
  const { showToast, onDenied } = ctx;
  const [rows, setRows] = useState<AdminBooking[] | null>(null);
  const [paging, setPaging] = useState<Paging | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (status) params.set("status", status);
  const filterKey = params.toString();

  useEffect(() => {
    let cancelled = false;
    const id = window.setTimeout(async () => {
      const p = new URLSearchParams(filterKey);
      p.set("page", String(page));
      const r = await api<{ bookings: AdminBooking[]; paging: Paging }>(`/api/admin/bookings?${p}`);
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load bookings")); setRows((x) => x ?? []); return; }
      setRows(r.data.bookings);
      setPaging(r.data.paging);
    }, 250);
    return () => { cancelled = true; window.clearTimeout(id); };
  }, [filterKey, page, version, onDenied, showToast]);

  async function changeStatus(b: AdminBooking, next: string) {
    const label = next === "CONFIRMED" ? "confirm" : next === "CANCELLED" ? "cancel" : "move back to enquiry";
    if (!confirm(`Do you want to ${label} ${b.clientName}'s booking for @${b.artist.username}? The artist gets a notification.`)) return;
    const r = await api("/api/admin/bookings", "PATCH", { bookingId: b.id, status: next });
    if (!r.ok) { showToast(errMsg(r, "Could not change the booking")); return; }
    showToast("Booking updated");
    setVersion((v) => v + 1);
  }

  async function remove(b: AdminBooking) {
    if (!confirm(`Delete the enquiry from ${b.clientName}? Use this only for spam or test enquiries. This can't be undone.`)) return;
    const r = await api("/api/admin/bookings", "DELETE", { bookingId: b.id });
    if (!r.ok) { showToast(errMsg(r, "Could not delete")); return; }
    showToast("Enquiry deleted");
    setVersion((v) => v + 1);
  }

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_13rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
          <Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Client, phone, occasion or artist" aria-label="Search bookings" className="pl-9" />
        </div>
        <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All bookings</option>
          <option value="OPEN">Enquiries</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CANCELLED">Cancelled</option>
        </Select>
      </div>
      <p className="text-xs text-stone-500">Changing a status here works like the artist doing it: confirming makes the bill, cancelling releases helpers. Only enquiries without a bill can be deleted.</p>

      {rows === null ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-stone-200/70" />)}</div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-stone-500">{query || status ? "No bookings match this search." : "No bookings yet."}</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {rows.map((b) => {
            const st = simpleStatus(b.status);
            const canDelete = b._count.invoices === 0 && st !== "CONFIRMED";
            return (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-stone-900">{b.clientName} · <span className="text-[#6b0f2b]">{b.occasion}</span></p>
                  <p className="text-xs text-stone-500">
                    {b.artist.displayName} (@{b.artist.username}) · {b.clientPhone}
                    {b.events[0] ? ` · ${fmtDay(b.events[0].eventDate)}` : ""} · received {fmt(b.createdAt)}
                  </p>
                </div>
                <Select aria-label={`Status of ${b.clientName}`} value={st} className="w-36" onChange={(e) => void changeStatus(b, e.target.value)}>
                  <option value="NEW_ENQUIRY">Enquiry</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="CANCELLED">Cancelled</option>
                </Select>
                {canDelete && (
                  <button type="button" aria-label={`Delete enquiry from ${b.clientName}`} onClick={() => void remove(b)} className="flex h-9 w-9 items-center justify-center rounded-full text-red-600 hover:bg-red-50">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pager paging={paging} onPage={setPage} />
    </Card>
  );
}
