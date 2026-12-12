"use client";

import { useState } from "react";
import { OCCASION_OPTIONS } from "@/lib/serviceCatalog";
import { api, errMsg, Btn, DatesPicker, Input, Select, Textarea } from "../_lib/ui";

/**
 * Create a booking (an occasion for a client) with its event dates and budget.
 * With `client` given, the booking is attached to that existing client.
 */
export default function NewBookingForm({
  client,
  onDone,
  onCancel,
  showToast,
}: {
  client?: { id: string; name: string; phone: string };
  onDone: () => void;
  onCancel: () => void;
  showToast: (m: string) => void;
}) {
  const [form, setForm] = useState({
    clientName: "",
    clientPhone: "",
    occasion: OCCASION_OPTIONS[0] ?? "Wedding",
    eventTitle: "",
    venue: "",
    city: "",
    budget: "",
    requirements: "",
  });
  const [dates, setDates] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const b = await api<{ booking: { id: string } }>("/api/bookings", "POST", {
        clientId: client?.id ?? null,
        clientName: client?.name ?? form.clientName,
        clientPhone: client?.phone ?? form.clientPhone,
        occasion: form.occasion,
        city: form.city || null,
        eventAddress: form.venue || null,
        requirements: form.requirements || null,
        budget: form.budget ? Math.max(0, Math.round(Number(form.budget))) : null,
      });
      if (!b.ok || !b.data?.booking) { showToast(errMsg(b, "Could not create booking")); return; }

      if (dates.length > 0) {
        const ev = await api("/api/events", "POST", {
          bookingId: b.data.booking.id,
          titlePrefix: form.eventTitle.trim() || form.occasion,
          dates,
          venue: form.venue || null,
        });
        if (!ev.ok) showToast(errMsg(ev, "Booking saved, but the dates could not be added"));
      }
      showToast("Booking added");
      onDone();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-[#c8963e]/30 bg-amber-50/30 p-4 space-y-4">
      <p className="text-sm font-bold text-stone-900">{client ? `New event for ${client.name}` : "New booking"}</p>
      {!client && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Client name *" required value={form.clientName} onChange={(e) => setForm((p) => ({ ...p, clientName: e.target.value }))} placeholder="e.g. Priya Shah" />
          <Input label="Client phone *" required type="tel" value={form.clientPhone} onChange={(e) => setForm((p) => ({ ...p, clientPhone: e.target.value }))} placeholder="9876543210" />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="Occasion" value={form.occasion} onChange={(e) => setForm((p) => ({ ...p, occasion: e.target.value }))}>
          {OCCASION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
        </Select>
        <Input label="Event name (optional)" value={form.eventTitle} onChange={(e) => setForm((p) => ({ ...p, eventTitle: e.target.value }))} placeholder="e.g. Haldi, Wedding, Reception" />
        <Input label="Venue" value={form.venue} onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))} placeholder="Party plot / hall" />
        <Input label="City" value={form.city} onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))} />
        <Input label="Client's budget (₹)" type="number" min={0} value={form.budget} onChange={(e) => setForm((p) => ({ ...p, budget: e.target.value }))} placeholder="e.g. 50000" />
      </div>
      <div className="space-y-1">
        <p className="text-xs font-semibold text-stone-600">Event dates <span className="font-normal text-stone-400">(one or more)</span></p>
        <DatesPicker dates={dates} onChange={setDates} />
      </div>
      <Textarea label="Notes / requirements" rows={2} value={form.requirements} onChange={(e) => setForm((p) => ({ ...p, requirements: e.target.value }))} placeholder="Who needs to be made ready, special requests…" />
      <div className="flex gap-2">
        <Btn type="submit" disabled={saving}>{saving ? "Saving…" : "Save booking"}</Btn>
        <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
      </div>
    </form>
  );
}
