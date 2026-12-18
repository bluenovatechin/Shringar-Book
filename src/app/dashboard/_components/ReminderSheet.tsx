"use client";

import { useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { buildWhatsAppShareUrl, eventReminderMessage, paymentReminderMessage } from "@/lib/whatsapp";
import { paymentDetailLines, pickCurrentBill } from "@/lib/bill";
import { Btn, fieldCls, Modal, Segmented, todayKey, type BookingItem } from "../_lib/ui";

type Kind = "event" | "payment";

/**
 * Money still to collect, for the artist's own view (never sent to the client):
 * the bill total if there is a bill, else an older quote's total.
 */
export function bookingBalance(b: BookingItem) {
  const bill = pickCurrentBill(b.invoices);
  const paid = bill?.amountPaid ?? 0;
  const total = bill ? bill.grandTotal : b.quotations?.find((q) => q.status !== "REVISED")?.totalAmount ?? 0;
  return { total, paid, due: Math.max(0, total - paid) };
}

export interface PayTo { upiId?: string | null; bankDetails?: string | null }

function buildMessage(kind: Kind, b: BookingItem, artistName: string, payTo?: PayTo) {
  const { total, paid } = bookingBalance(b);
  if (kind === "payment") {
    return paymentReminderMessage({ clientName: b.clientName, artistName, total, paid, occasion: b.occasion, payTo: paymentDetailLines(payTo ?? {}) });
  }
  const today = todayKey();
  const upcoming = b.events.filter((e) => e.eventDate.slice(0, 10) >= today);
  return eventReminderMessage({
    clientName: b.clientName, artistName, city: b.city,
    events: (upcoming.length ? upcoming : b.events).map((e) => ({ title: e.title, eventDate: e.eventDate, venue: e.venue })),
  });
}

/**
 * Free reminders: no paid SMS/WhatsApp API. The artist edits the text if they want,
 * then copies it or opens WhatsApp with it filled in and presses send themselves.
 */
export default function ReminderSheet({ booking, artistName, payTo, initialKind, onClose, showToast }: {
  booking: BookingItem; artistName: string; payTo?: PayTo; initialKind?: Kind; onClose: () => void; showToast: (m: string) => void;
}) {
  const due = bookingBalance(booking).due;
  const [kind, setKind] = useState<Kind>(initialKind ?? "event");
  const [text, setText] = useState(() => buildMessage(initialKind ?? "event", booking, artistName, payTo));

  function switchKind(k: Kind) {
    setKind(k);
    setText(buildMessage(k, booking, artistName, payTo));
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
          <p className="pr-12 font-bold text-stone-900">Send a reminder</p>
          <p className="text-xs text-stone-500">To {booking.clientName} · {booking.clientPhone}. You can change the text before sending.</p>
        </div>
        {due > 0 && (
          <Segmented value={kind} onChange={switchKind}
            options={[{ key: "event", label: "Event reminder" }, { key: "payment", label: "Payment reminder" }]} />
        )}
        <textarea aria-label="Reminder text" value={text} onChange={(e) => setText(e.target.value)} rows={10}
          className={`${fieldCls} resize-y leading-relaxed`} />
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
