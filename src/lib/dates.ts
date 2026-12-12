import { z } from "zod";

/**
 * Event dates are calendar days, not moments in time. We store them as UTC
 * midnight and always compare/format them in UTC, so a date never shifts by a
 * day because of the server's or the browser's time zone.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-12" (or an ISO string starting with it) -> Date at 00:00 UTC. */
export function parseDateOnly(value: string): Date | null {
  const s = value.slice(0, 10);
  if (!DATE_ONLY.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export function addDaysUTC(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
}

/** Date -> "YYYY-MM-DD" in UTC. */
export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Start (inclusive) and end (exclusive) of a UTC day. */
export function dayRangeUTC(date: Date): { gte: Date; lt: Date } {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  return { gte: start, lt: addDaysUTC(start, 1) };
}

export const dateOnlySchema = z
  .string()
  .refine((v) => parseDateOnly(v) !== null, "Invalid date (use YYYY-MM-DD)");
