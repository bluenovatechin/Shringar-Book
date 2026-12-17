"use client";

import { useState } from "react";
import BookingEnquiryForm, { type EnquiryData } from "../../_components/BookingEnquiryForm";
import { api, confirmDiscard, errMsg, useUnsavedGuard } from "../_lib/ui";

/**
 * New booking, filled in by the artist. It is the same form clients fill in
 * from the booking link, so every booking carries the same details.
 * With `client` given, the booking is attached to that existing client.
 */
export default function NewBookingForm({
  client,
  title,
  onDone,
  onCancel,
  showToast,
}: {
  client?: { id: string; name: string; phone: string };
  /** Heading override, e.g. "New client". */
  title?: string;
  onDone: (created: { bookingId: string; clientId: string | null }) => void;
  onCancel: () => void;
  showToast: (m: string) => void;
}) {
  const [dirty, setDirty] = useState(false);
  useUnsavedGuard(dirty);

  async function save(d: EnquiryData): Promise<string | null> {
    const b = await api<{ booking: { id: string; clientId: string | null } }>("/api/bookings", "POST", {
      clientId: client?.id ?? null,
      clientName: d.clientName,
      clientPhone: d.clientPhone,
      clientEmail: d.clientEmail || undefined,
      occasion: d.occasion,
      city: d.city || null,
      eventAddress: d.eventAddress || null,
      requirements: d.requirements || null,
      notes: d.notes || null,
    });
    if (!b.ok || !b.data?.booking) return errMsg(b, "Could not create booking");
    const bookingId = b.data.booking.id;

    // Same rule as the client's enquiry: the named events, else the occasion dates.
    const venue = d.eventAddress || d.city || null;
    const groups = d.events.length
      ? d.events.map((ev) => ({ titlePrefix: ev.name, dates: [ev.date] }))
      : [{ titlePrefix: d.occasion, dates: d.occasionDates }];
    let failed = false;
    for (const g of groups) {
      const ev = await api("/api/events", "POST", { bookingId, ...g, venue });
      if (!ev.ok) failed = true;
    }
    if (failed) showToast("Booking saved, but some dates could not be added. Add them from the booking.");

    setDirty(false);
    showToast(client ? "Booking added" : "Client and booking added");
    onDone({ bookingId, clientId: b.data.booking.clientId ?? null });
    return null;
  }

  return (
    <div className="-mx-5 -mt-2 sm:-mt-5">
      {/* Same header as the client's booking form */}
      <div className="border-b-2 border-[#c8963e] bg-[#4a081c] px-5 py-4 sm:rounded-t-2xl">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-white sm:text-2xl">
          {title ?? (client ? `New occasion for ${client.name}` : "New booking")}
        </h2>
        <p className="mt-0.5 text-xs text-stone-200/80">The same details your clients fill in from your booking link.</p>
      </div>
      <BookingEnquiryForm
        fixedClient={client ? { name: client.name, phone: client.phone } : undefined}
        submitLabel="Save booking"
        onSubmit={save}
        onDirtyChange={setDirty}
        className="space-y-6 px-5 pt-5"
        secondaryAction={
          <button type="button" onClick={() => { if (!dirty || confirmDiscard()) onCancel(); }}
            className="w-full min-h-[48px] rounded-xl border border-stone-300 bg-white px-6 text-base font-semibold text-stone-700 hover:bg-stone-50 sm:text-sm">
            Cancel
          </button>
        }
      />
    </div>
  );
}
