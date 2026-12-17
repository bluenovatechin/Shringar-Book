export function buildWhatsAppShareUrl(phone: string, message: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1); // 09876543210
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/* ── Free reminders: the artist copies the text or opens WhatsApp and sends it themselves ──
 * Client-facing text never states a due/balance amount: it shows the total and
 * what has been paid so far, and the rest is agreed by conversation. */

export interface ReminderEvent { title: string; eventDate: string; venue?: string | null }

function reminderDay(d: string): string {
  return new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
function payLines(payTo?: string[]): string[] {
  return payTo && payTo.length ? [``, `Payment details`, ...payTo] : [];
}

/** "Your event is coming up" message, listing the upcoming days. */
export function eventReminderMessage(input: {
  clientName: string; artistName: string; events: ReminderEvent[]; city?: string | null;
}): string {
  const events = [...input.events].sort((a, z) => a.eventDate.localeCompare(z.eventDate));
  const lines = [`Hello ${input.clientName},`, ``, `This is a friendly reminder about your upcoming booking with ${input.artistName}:`, ``];
  for (const e of events) {
    const place = e.venue || input.city;
    lines.push(`• ${reminderDay(e.eventDate)} — ${e.title}${place ? ` (${place})` : ""}`);
  }
  if (events.length === 0) lines.push(`• Date to be confirmed`);
  lines.push(``, `Please let us know if anything has changed.`, `Thank you!`, input.artistName);
  return lines.join("\n");
}

/** Polite payment reminder: total and paid so far, plus where to pay. */
export function paymentReminderMessage(input: {
  clientName: string; artistName: string; total: number; paid: number; occasion?: string | null; payTo?: string[];
}): string {
  return [
    `Hello ${input.clientName},`,
    ``,
    `A gentle reminder about the payment${input.occasion ? ` for ${input.occasion}` : ""}:`,
    ``,
    `Total: ${rupees(input.total)}`,
    ...(input.paid > 0 ? [`Paid so far: ${rupees(input.paid)}`] : []),
    ...payLines(input.payTo),
    ``,
    `Please share the payment at your convenience. Thank you!`,
    input.artistName,
  ].join("\n");
}
