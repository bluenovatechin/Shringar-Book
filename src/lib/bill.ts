/**
 * The client's bill: one place for its maths, grouping and wording, used by the
 * invoices API, the Bill tab, the printed bill and the WhatsApp text.
 *
 * Rules:
 * - The client only ever sees the main artist's name. Who did each person
 *   (main artist or a helper) is kept on the item for the artist's own view.
 * - Items are grouped by event date, then event title.
 * - Client-facing text shows "Paid so far" and never a due/balance figure;
 *   anything left is agreed by conversation (see `adjustment`).
 * All amounts are whole rupees.
 */

export interface BillLine {
  serviceName: string;
  participant?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  eventTitle?: string | null;
  eventDate?: string | Date | null;
  /** Internal only: who made this person ready. */
  artistName?: string | null;
}

export interface BillAmounts {
  subtotal: number;
  travelFee: number;
  discount: number;
  /** Settled by conversation: negative reduces the bill, positive adds to it. */
  adjustment: number;
  grandTotal: number;
}

export interface BillGroup {
  key: string;
  title: string;
  date: string | null;
  lines: BillLine[];
  total: number;
}

const dayKey = (d: string | Date | null | undefined) =>
  d ? (typeof d === "string" ? d : d.toISOString()).slice(0, 10) : null;

/** subtotal − discount + travel + adjustment. */
export function billGrandTotal(subtotal: number, discount = 0, travelFee = 0, adjustment = 0) {
  return subtotal - discount + travelFee + adjustment;
}

/** Invoice status from money, optional due date, and the "final bill" lock. */
export function invoiceStatus(grandTotal: number, paid: number, finalized: boolean, dueDate?: Date | string | null, now = new Date()) {
  if (grandTotal > 0 && paid >= grandTotal) return "PAID";
  if (dueDate) {
    const due = typeof dueDate === "string" ? new Date(dueDate) : dueDate;
    const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    if (due.getTime() < todayUTC && paid < grandTotal) return "OVERDUE";
  }
  if (paid > 0) return "PARTIALLY_PAID";
  return finalized ? "FINALIZED" : "DRAFT";
}

/** Lines grouped by event date then title, in date order (undated last). */
export function groupBillLines(lines: BillLine[]): BillGroup[] {
  const groups = new Map<string, BillGroup>();
  for (const l of lines) {
    const date = dayKey(l.eventDate);
    const title = l.eventTitle?.trim() || "Services";
    const key = `${date ?? "~"}|${title.toLowerCase()}`;
    const g = groups.get(key) ?? { key, title, date, lines: [], total: 0 };
    g.lines.push(l);
    g.total += l.totalPrice;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => (a.date ?? "~").localeCompare(b.date ?? "~") || a.title.localeCompare(b.title));
}

export function rupees(n: number): string {
  const sign = n < 0 ? "−" : "";
  return `${sign}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
}

export function billDay(d: string): string {
  return new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** "Pay by UPI: x" / bank lines, for the bill and messages. Empty when not set. */
export function paymentDetailLines(pay: { upiId?: string | null; bankDetails?: string | null }): string[] {
  const out: string[] = [];
  if (pay.upiId?.trim()) out.push(`UPI: ${pay.upiId.trim()}`);
  if (pay.bankDetails?.trim()) out.push(...pay.bankDetails.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  return out;
}

/** One line of the client's bill: "Riya (sister) – Bridal makeup × 2  ₹10,000". */
export function lineLabel(l: BillLine): string {
  const who = l.participant?.trim();
  const what = l.serviceName?.trim() || "Make-ready";
  return `${who ? `${who} – ` : ""}${what}${l.quantity > 1 ? ` × ${l.quantity}` : ""}`;
}

/** The bill as a WhatsApp text, from the main artist. No due amount. */
export function billMessage(input: {
  clientName: string;
  artistName: string;
  invoiceNumber: string;
  occasion?: string | null;
  lines: BillLine[];
  amounts: BillAmounts;
  paid: number;
  final: boolean;
  pay: { upiId?: string | null; bankDetails?: string | null };
}): string {
  const a = input.amounts;
  const out = [
    `Hello ${input.clientName},`,
    ``,
    `Thank you for choosing ${input.artistName}. Here is your ${input.final ? "bill" : "bill so far"}${input.occasion ? ` for ${input.occasion}` : ""}:`,
    `Bill no. ${input.invoiceNumber}`,
  ];
  for (const g of groupBillLines(input.lines)) {
    out.push(``, `*${g.date ? `${billDay(g.date)} · ` : ""}${g.title}*`);
    for (const l of g.lines) out.push(`• ${lineLabel(l)} – ${rupees(l.totalPrice)}`);
  }
  out.push(``, `Services: ${rupees(a.subtotal)}`);
  if (a.travelFee) out.push(`Travel: ${rupees(a.travelFee)}`);
  if (a.discount) out.push(`Discount: ${rupees(-a.discount)}`);
  if (a.adjustment) out.push(`Adjustment: ${rupees(a.adjustment)}`);
  out.push(`*Total: ${rupees(a.grandTotal)}*`);
  if (input.paid > 0) out.push(`Paid so far: ${rupees(input.paid)}`);
  const pay = paymentDetailLines(input.pay);
  if (pay.length) out.push(``, `Payment details`, ...pay);
  out.push(``, `Thank you!`, input.artistName);
  return out.join("\n");
}

/**
 * The booking's one current bill. Older bookings can have more than one from the
 * old Billing screen: use the one holding payments (most paid), then the newest,
 * so money already received is never hidden. Cancelled bills never count.
 */
export function pickCurrentBill<T extends { status: string; amountPaid: number; createdAt?: string | Date }>(bills: T[]): T | null {
  const live = bills.filter((b) => b.status !== "CANCELLED");
  if (live.length === 0) return null;
  const time = (b: T) => (b.createdAt ? new Date(b.createdAt).getTime() : 0);
  return [...live].sort((a, b) => b.amountPaid - a.amountPaid || time(b) - time(a))[0];
}
