export interface WhatsAppBillInput {
  clientName: string;
  clientPhone: string;
  eventDate: string;
  eventLocation: string;
  artistName: string;
  items: { serviceName: string; artistName: string; totalPrice: number }[];
  grandTotal: number;
  amountPaid: number;
}

export function formatWhatsAppBillMessage(data: WhatsAppBillInput): string {
  const lines = [
    `Hello ${data.clientName},`,
    ``,
    `Thank you for choosing us for your event!`,
    `Here is your service summary:`,
    ``,
    `Event Date: ${data.eventDate}`,
    `Event Location: ${data.eventLocation}`,
    ``,
    `SERVICE DETAILS`,
    ...data.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.serviceName} - ₹${item.totalPrice.toLocaleString("en-IN")}\n   By: ${item.artistName}`
    ),
    ``,
    `----------------------------`,
    `Total Amount: ₹${data.grandTotal.toLocaleString("en-IN")}`,
    `Amount Paid: ₹${data.amountPaid.toLocaleString("en-IN")}`,
    `Remaining Balance: ₹${Math.max(0, data.grandTotal - data.amountPaid).toLocaleString("en-IN")}`,
    ``,
    `Thank you for your trust!`,
    data.artistName,
  ];
  return lines.join("\n");
}

export function buildWhatsAppShareUrl(phone: string, message: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1); // 09876543210
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/* ── Free reminders: the artist copies the text or opens WhatsApp and sends it themselves ── */

export interface ReminderEvent { title: string; eventDate: string; venue?: string | null }

function reminderDay(d: string): string {
  return new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function rupees(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/** "Your event is coming up" message, listing the upcoming days. */
export function eventReminderMessage(input: {
  clientName: string; artistName: string; events: ReminderEvent[]; city?: string | null; balance?: number;
}): string {
  const events = [...input.events].sort((a, z) => a.eventDate.localeCompare(z.eventDate));
  const lines = [`Hello ${input.clientName},`, ``, `This is a friendly reminder about your upcoming booking with ${input.artistName}:`, ``];
  for (const e of events) {
    const place = e.venue || input.city;
    lines.push(`• ${reminderDay(e.eventDate)} — ${e.title}${place ? ` (${place})` : ""}`);
  }
  if (events.length === 0) lines.push(`• Date to be confirmed`);
  if (input.balance && input.balance > 0) lines.push(``, `Balance to be paid: ${rupees(input.balance)}`);
  lines.push(``, `Please let us know if anything has changed.`, `Thank you!`, input.artistName);
  return lines.join("\n");
}

/** Polite "payment due" message with the amounts. */
export function paymentReminderMessage(input: {
  clientName: string; artistName: string; total: number; paid: number; occasion?: string | null;
}): string {
  const balance = Math.max(0, input.total - input.paid);
  return [
    `Hello ${input.clientName},`,
    ``,
    `A gentle reminder about the payment${input.occasion ? ` for ${input.occasion}` : ""}:`,
    ``,
    `Total: ${rupees(input.total)}`,
    `Paid: ${rupees(input.paid)}`,
    `Balance due: ${rupees(balance)}`,
    ``,
    `Please share the payment at your convenience. Thank you!`,
    input.artistName,
  ].join("\n");
}
