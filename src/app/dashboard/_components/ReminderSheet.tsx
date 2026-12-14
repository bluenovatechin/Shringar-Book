"use client";

import { useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { buildWhatsAppShareUrl, eventReminderMessage, paymentReminderMessage } from "@/lib/whatsapp";
import { Btn, Modal, Segmented, todayKey, type BookingItem } from "../_lib/ui";

type Kind = "event" | "payment";

/** Money still to collect — same rule as the Payments tab: latest quote total, else invoiced. */
export function bookingBalance(b: BookingItem) {
  const live = b.invoices.filter((i) => i.status !== "CANCELLED");
  const invoiced = live.reduce((s, i) => s + i.grandTotal, 0);
  const paid = live.reduce((s, i) => s + i.amountPaid, 0);
  const total = b.quotations?.find((q) => q.status !== "REVISED")?.totalAmount ?? invoiced;
  return { total, paid, due: Math.max(0, total - paid) };
}

function buildMessage(kind: Kind, b: BookingItem, artistName: string) {
  const { total, paid, due } = bookingBalance(b);
  if (kind === "payment") return paymentReminderMessage({ clientName: b.clientName, artistName, total, paid, occasion: b.occasion });
  const today = todayKey();
  const upcoming = b.events.filter((e) => e.eventDate.slice(0, 10) >= today);
  return eventReminderMessage({
    clientName: b.clientName, artistName, city: b.city, balance: due,
    events: (upcoming.length ? upcoming : b.events).map((e) => ({ title: e.title, eventDate: e.eventDate, venue: e.venue })),
  });
}

/**
 * Free reminders: no paid SMS/WhatsApp API. The artist edits the text if they want,
 * then copies it or opens WhatsApp with it filled in and presses send themselves.
 */
export default function ReminderSheet({ booking, artistName, initialKind, onClose, showToast }: {
  booking: BookingItem; artistName: string; initialKind?: Kind; onClose: () => void; showToast: (m: string) => void;
}) {
  const due = bookingBalance(booking).due;
  const [kind, setKind] = useState<Kind>(initialKind ?? "event");
  const [text, setText] = useState(() => buildMessage(initialKind ?? "event", booking, artistName));

  function switchKind(k: Kind) {
    setKind(k);
    setText(buildMessage(k, booking, artistName));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied — paste it in WhatsApp");
    } catch {
      showToast("Could not copy. Press and hold the text to copy it.");
    }
  }

  return (
    <Modal onClose={onClose} label="Send reminder">
      <div className="space-y-4">
        <div>
          <p className="font-bold text-stone-900">Send a reminder</p>
          <p className="text-xs text-stone-500">To {booking.clientName} · {booking.clientPhone}. You can change the text before sending.</p>
        </div>
        {due > 0 && (
          <Segmented value={kind} onChange={switchKind}
            options={[{ key: "event", label: "Event reminder" }, { key: "payment", label: "Payment due" }]} />
        )}
        <textarea aria-label="Reminder text" value={text} onChange={(e) => setText(e.target.value)} rows={10}
          className="w-full rounded-xl border border-stone-200 bg-stone-50 p-3 text-base sm:text-sm text-stone-800 focus:border-[#6b0f2b] focus:outline-none" />
        <div className="grid grid-cols-2 gap-2">
          <a href={buildWhatsAppShareUrl(booking.clientPhone, text)} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
            <MessageCircle className="h-4 w-4" />Open WhatsApp
          </a>
          <Btn variant="ghost" onClick={copy}><Copy className="h-4 w-4" />Copy text</Btn>
        </div>
      </div>
    </Modal>
  );
}
