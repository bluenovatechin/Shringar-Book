/**
 * Booking workflow. Shared by the API (enforcement) and the dashboard (which
 * buttons to show). Kept free of server imports so client code can use it.
 */

export const BOOKING_STATUSES = [
  "NEW_ENQUIRY",
  "UNDER_REVIEW",
  "AVAILABILITY_APPROVED",
  "QUOTATION_DRAFT",
  "QUOTATION_SENT",
  "NEGOTIATION",
  "AWAITING_CONFIRMATION",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Statuses before the artist has committed to the booking. */
export const OPEN_STATUSES: BookingStatus[] = [
  "NEW_ENQUIRY",
  "UNDER_REVIEW",
  "AVAILABILITY_APPROVED",
  "QUOTATION_DRAFT",
  "QUOTATION_SENT",
  "NEGOTIATION",
  "AWAITING_CONFIRMATION",
];

export function isOpenStatus(s: string): boolean {
  return (OPEN_STATUSES as string[]).includes(s);
}

const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  NEW_ENQUIRY: [...OPEN_STATUSES, "CONFIRMED", "REJECTED", "CANCELLED"],
  UNDER_REVIEW: [...OPEN_STATUSES, "CONFIRMED", "REJECTED", "CANCELLED"],
  AVAILABILITY_APPROVED: [...OPEN_STATUSES, "CONFIRMED", "REJECTED", "CANCELLED"],
  QUOTATION_DRAFT: [...OPEN_STATUSES, "CONFIRMED", "REJECTED", "CANCELLED"],
  QUOTATION_SENT: [...OPEN_STATUSES, "CONFIRMED", "REJECTED", "CANCELLED"],
  NEGOTIATION: [...OPEN_STATUSES, "CONFIRMED", "REJECTED", "CANCELLED"],
  AWAITING_CONFIRMATION: [...OPEN_STATUSES, "CONFIRMED", "REJECTED", "CANCELLED"],
  // Once confirmed the booking can only finish or be cancelled.
  CONFIRMED: ["COMPLETED", "CANCELLED"],
  // Allow undoing an accidental "completed".
  COMPLETED: ["CONFIRMED"],
  // Closed bookings can be reopened as a fresh enquiry.
  CANCELLED: ["NEW_ENQUIRY"],
  REJECTED: ["NEW_ENQUIRY"],
};

export function canTransition(from: string, to: string): boolean {
  if (from === to) return false;
  const allowed = TRANSITIONS[from as BookingStatus];
  return !!allowed && (allowed as string[]).includes(to);
}
