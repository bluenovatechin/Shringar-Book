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
