"use client";

import { useRef, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { OCCASION_OPTIONS } from "@/lib/serviceCatalog";
import { fieldCls, labelCls, Select } from "../dashboard/_lib/ui";

/**
 * The booking enquiry form: contact & place, occasion & dates, events (name +
 * date), bride/sider counts, services and notes.
 *
 * One form for both sides, so they always match:
 * - the client fills it in from the artist's booking link (/book/[username]);
 * - the artist fills it in from "New booking" in the dashboard.
 * The caller decides where it is sent (`onSubmit`).
 */

export interface EnquiryData {
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  city: string;
  eventAddress: string;
  /** The occasion, with "Other" replaced by what was typed. */
  occasion: string;
  /** Dates picked under "Occasion dates", sorted. */
  occasionDates: string[];
  /** Events with a date, names filled in (falls back to the occasion). */
  events: { name: string; date: string }[];
  /** Readable summary of dates, events, people and services. */
  requirements: string;
  notes: string;
}

const dayLabel = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function Counter({ label, value, onChange, max }: { label: string; value: number; onChange: (v: number) => void; max: number }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-stone-300 px-3.5 py-2.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">{label}</span>
      <div className="flex items-center gap-1.5">
        <button type="button" aria-label={`Decrease ${label.toLowerCase()} count`} onClick={() => onChange(Math.max(0, value - 1))}
          className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-stone-700 shadow-xs hover:bg-stone-50">
          <Minus className="h-3 w-3" />
        </button>
        <span className="w-5 text-center text-sm font-bold text-stone-900">{value}</span>
        <button type="button" aria-label={`Increase ${label.toLowerCase()} count`} onClick={() => onChange(Math.min(max, value + 1))}
          className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-stone-700 shadow-xs hover:bg-stone-50">
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export default function BookingEnquiryForm({
  fixedClient,
  submitLabel,
  busyLabel = "Saving…",
  onSubmit,
  onDirtyChange,
  secondaryAction,
  className = "space-y-6 p-5 sm:p-8",
}: {
  /** Booking for an existing client: name and phone are not asked again. */
  fixedClient?: { name: string; phone: string };
  submitLabel: string;
  busyLabel?: string;
  /** Send the enquiry; return an error message to show, or null when done. */
  onSubmit: (data: EnquiryData) => Promise<string | null>;
  onDirtyChange?: (dirty: boolean) => void;
  /** e.g. a Cancel button, shown next to the submit button. */
  secondaryAction?: React.ReactNode;
  className?: string;
}) {
  const [form, setForm] = useState({ clientName: "", clientPhone: "", clientEmail: "", occasion: OCCASION_OPTIONS[0], city: "", eventAddress: "", notes: "" });
  const [customOccasion, setCustomOccasion] = useState("");
  const [occasionDates, setOccasionDates] = useState<string[]>([]);
  const [events, setEvents] = useState<{ name: string; date: string }[]>([{ name: "", date: "" }]);
  const [brideCount, setBrideCount] = useState(1);
  const [siderCount, setSiderCount] = useState(0);
  const [servicesText, setServicesText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);

  const touch = () => onDirtyChange?.(true);
  const setField = (k: keyof typeof form, v: string) => { setForm((p) => ({ ...p, [k]: v })); touch(); };
  const updateEvent = (idx: number, field: "name" | "date", value: string) => {
    setEvents((prev) => prev.map((ev, i) => (i === idx ? { ...ev, [field]: value } : ev)));
    touch();
  };

  function summary(): string {
    const lines: string[] = [];
    if (occasionDates.length > 0) lines.push(`Occasion Dates (${occasionDates.length}): ${occasionDates.join(", ")}`);
    lines.push(`Events (${events.length}):`);
    events.forEach((ev, i) => lines.push(`  ${i + 1}. ${ev.name.trim() || `Event ${i + 1}`} — ${ev.date}`));
    const people: string[] = [];
    if (brideCount > 0) people.push(`Bride: ${brideCount}`);
    if (siderCount > 0) people.push(`Sider: ${siderCount}`);
    lines.push(`People: ${people.join(", ")}`);
    if (servicesText.trim()) lines.push(`Services Requested: ${servicesText.trim()}`);
    return lines.join("\n");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    if (occasionDates.length === 0 && events.some((ev) => !ev.date)) { setError("Please select at least one occasion date."); return; }
    if (brideCount === 0 && siderCount === 0) { setError("Please select at least 1 Bride or Sider."); return; }
    submittingRef.current = true;
    setError("");
    setLoading(true);
    const occasion = form.occasion === "Other" ? customOccasion.trim() || "Other" : form.occasion;
    try {
      const err = await onSubmit({
        clientName: fixedClient?.name ?? form.clientName.trim(),
        clientPhone: fixedClient?.phone ?? form.clientPhone.replace(/[\s()-]/g, ""),
        clientEmail: fixedClient ? "" : form.clientEmail.trim(),
        city: form.city.trim(),
        eventAddress: form.eventAddress.trim(),
        occasion,
        occasionDates,
        events: events.filter((ev) => ev.date).map((ev) => ({ name: ev.name.trim() || occasion, date: ev.date })),
        requirements: summary(),
        notes: form.notes.trim(),
      });
      if (err) setError(err);
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  const inputClass = `mt-1.5 ${fieldCls}`;

  return (
    <form onSubmit={handleSubmit} className={className}>
      {error && <div role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</div>}

      {/* Contact & Location */}
      <div className="space-y-4">
        {fixedClient ? (
          <p className="rounded-lg bg-stone-50 px-3.5 py-2.5 text-sm text-stone-700">
            For <span className="font-semibold text-stone-900">{fixedClient.name}</span> · {fixedClient.phone}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="enq-name">Full Name *</label>
              <input id="enq-name" type="text" autoComplete="name" required placeholder="Your name" value={form.clientName}
                onChange={(e) => setField("clientName", e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelCls} htmlFor="enq-phone">Mobile *</label>
              <input id="enq-phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="9876543210" value={form.clientPhone}
                onChange={(e) => setField("clientPhone", e.target.value)} className={inputClass} />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="enq-city">City</label>
            <input id="enq-city" type="text" placeholder="e.g. Jaipur" value={form.city} onChange={(e) => setField("city", e.target.value)} className={inputClass} />
          </div>
          {!fixedClient && (
            <div>
              <label className={labelCls} htmlFor="enq-email">Email (Optional)</label>
              <input id="enq-email" type="email" placeholder="you@example.com" value={form.clientEmail} onChange={(e) => setField("clientEmail", e.target.value)} className={inputClass} />
            </div>
          )}
        </div>

        <div>
          <label className={labelCls} htmlFor="enq-venue">Venue / Address (Optional)</label>
          <input id="enq-venue" type="text" placeholder="Hotel, banquet hall, or home" value={form.eventAddress} onChange={(e) => setField("eventAddress", e.target.value)} className={inputClass} />
        </div>
      </div>

      {/* Occasion & Dates */}
      <div className="space-y-4 border-t border-stone-100 pt-5">
        <div>
          <Select label="Occasion *" value={form.occasion} onChange={(e) => setField("occasion", e.target.value)}>
            {OCCASION_OPTIONS.map((occ) => <option key={occ} value={occ}>{occ}</option>)}
          </Select>
          {form.occasion === "Other" && (
            <input type="text" required aria-label="Occasion name" placeholder="Enter occasion name (e.g. Baby Shower, Anniversary)" value={customOccasion}
              onChange={(e) => { setCustomOccasion(e.target.value); touch(); }} className={`${inputClass} mt-2.5`} />
          )}
        </div>

        <div>
          <label className={labelCls} htmlFor="enq-dates">
            Occasion dates <span className="font-normal normal-case text-stone-400">(one or more) *</span>
          </label>
          <input id="enq-dates" type="date" value=""
            onChange={(e) => {
              const d = e.target.value;
              if (!d) return;
              setOccasionDates((prev) => (prev.includes(d) ? prev : [...prev, d].sort()));
              touch();
            }}
            className={`${inputClass} sm:w-56`} />
          {occasionDates.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {occasionDates.map((d) => (
                <span key={d} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-800">
                  {dayLabel(d)}
                  <button type="button" aria-label={`Remove ${d}`} onClick={() => setOccasionDates((prev) => prev.filter((x) => x !== d))}
                    className="text-stone-400 hover:text-red-600">×</button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <p className={labelCls}>
            Events for this Occasion <span className="font-normal normal-case text-stone-400">(name &amp; date) *</span>
          </p>
          {events.map((ev, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <input type="text" required aria-label={`Event ${idx + 1} name`} placeholder={`Event ${idx + 1} (e.g. Haldi, Wedding)`} value={ev.name}
                onChange={(e) => updateEvent(idx, "name", e.target.value)} className={inputClass} />
              <input type="date" required aria-label={`Event ${idx + 1} date`} value={ev.date}
                onChange={(e) => updateEvent(idx, "date", e.target.value)} className={`${inputClass} sm:w-auto`} />
              {events.length > 1 && (
                <button type="button" aria-label={`Remove event ${idx + 1}`} onClick={() => setEvents((prev) => prev.filter((_, i) => i !== idx))}
                  className="flex h-9 w-full items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 sm:w-9">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setEvents((prev) => [...prev, { name: "", date: "" }])}
            className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#6b0f2b] hover:text-[#4a081c]">
            <Plus className="h-3.5 w-3.5" />Add another event
          </button>
        </div>
      </div>

      {/* Bride & Sider + Services */}
      <div className="space-y-4 border-t border-stone-100 pt-5">
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 min-[360px]:gap-4">
          <Counter label="Bride" value={brideCount} max={20} onChange={(v) => { setBrideCount(v); touch(); }} />
          <Counter label="Sider" value={siderCount} max={50} onChange={(v) => { setSiderCount(v); touch(); }} />
        </div>

        <div>
          <label className={labelCls} htmlFor="enq-services">Services Needed</label>
          <textarea id="enq-services" rows={3} value={servicesText} onChange={(e) => { setServicesText(e.target.value); touch(); }} className={inputClass}
            placeholder="Write whatever services you want (e.g. HD Bridal Makeup, Hair & Draping, 3 Sider Makeup...)" />
        </div>

        <div>
          <label className={labelCls} htmlFor="enq-notes">Notes (Optional)</label>
          <textarea id="enq-notes" rows={2} placeholder="Timing, look preference, or anything else..." value={form.notes}
            onChange={(e) => setField("notes", e.target.value)} className={inputClass} />
        </div>

        <div className={secondaryAction ? "grid grid-cols-1 gap-2 min-[400px]:grid-cols-2" : ""}>
          <button type="submit" disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#6b0f2b] to-[#4a081c] px-6 py-3 text-base font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-50 sm:text-sm">
            {loading ? busyLabel : submitLabel}
          </button>
          {secondaryAction}
        </div>
      </div>
    </form>
  );
}
