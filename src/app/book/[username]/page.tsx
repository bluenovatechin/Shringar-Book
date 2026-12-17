"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Sparkles, CheckCircle2, Plus, Minus, Trash2 } from "lucide-react";
import { OCCASION_OPTIONS } from "@/lib/serviceCatalog";
import { fieldCls, labelCls, Select } from "../../dashboard/_lib/ui";

interface ArtistServiceOption {
  id: string;
  name: string;
  price: number;
  pricingUnit: string;
}

interface EventItem {
  name: string;
  date: string;
}

function BookingFormContent() {
  const params = useParams<{ username: string }>();
  const username = params.username;
  const router = useRouter();

  const [form, setForm] = useState({
    clientName: "",
    clientPhone: "",
    clientEmail: "",
    occasion: OCCASION_OPTIONS[0],
    city: "",
    eventAddress: "",
    notes: "",
  });

  const [customOccasion, setCustomOccasion] = useState("");
  const [occasionDates, setOccasionDates] = useState<string[]>([]);
  const [events, setEvents] = useState<{ name: string; date: string }[]>([{ name: "", date: "" }]);

  const [brideCount, setBrideCount] = useState(1);
  const [siderCount, setSiderCount] = useState(0);
  const [servicesText, setServicesText] = useState("");
  const [artistServices, setArtistServices] = useState<ArtistServiceOption[]>([]);

  useEffect(() => {
    fetch(`/api/artists/${username}/services`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        // An old username: move to the artist's current link, keeping any ?t= link token.
        if (data?.username && data.username !== decodeURIComponent(username).toLowerCase()) {
          router.replace(`/book/${data.username}${window.location.search}`);
          return;
        }
        if (data?.services?.length) {
          setArtistServices(data.services);
        }
      })
      .catch(() => {});
  }, [username, router]);

  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function addEvent() {
    setEvents((prev) => [...prev, { name: "", date: "" }]);
  }

  function updateEvent(idx: number, field: "name" | "date", value: string) {
    setEvents((prev) => prev.map((ev, i) => (i === idx ? { ...ev, [field]: value } : ev)));
  }

  function removeEvent(idx: number) {
    if (events.length <= 1) return;
    setEvents((prev) => prev.filter((_, i) => i !== idx));
  }

  function buildRequirementsSummary(): string {
    const lines: string[] = [];
    if (occasionDates.length > 0) {
      lines.push(`Occasion Dates (${occasionDates.length}): ${occasionDates.join(", ")}`);
    }
    lines.push(`Events (${events.length}):`);
    events.forEach((ev, i) => {
      lines.push(`  ${i + 1}. ${ev.name.trim() || `Event ${i + 1}`} — ${ev.date}`);
    });
    const people: string[] = [];
    if (brideCount > 0) people.push(`Bride: ${brideCount}`);
    if (siderCount > 0) people.push(`Sider: ${siderCount}`);
    lines.push(`People: ${people.join(", ")}`);
    if (servicesText.trim()) {
      lines.push(`Services Requested: ${servicesText.trim()}`);
    }
    return lines.join("\n");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (occasionDates.length === 0 && events.some((ev) => !ev.date)) {
      setError("Please select at least one occasion date.");
      return;
    }
    if (brideCount === 0 && siderCount === 0) {
      setError("Please select at least 1 Bride or Sider.");
      return;
    }
    setError("");
    setLoading(true);

    const primaryDates = occasionDates.length > 0 ? occasionDates : [...events].map((ev) => ev.date).sort();
    const validEvents = events.filter((ev) => ev.date);

    const finalOccasion = form.occasion === "Other" ? (customOccasion.trim() || "Other") : form.occasion;

    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          occasion: finalOccasion,
          username,
          eventDate: primaryDates[0],
          days: primaryDates.length,
          events: validEvents.length > 0
            ? validEvents.map((ev) => ({
                name: ev.name.trim() || finalOccasion,
                date: ev.date,
              }))
            : undefined,
          requirements: buildRequirementsSummary(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit enquiry");
        return;
      }
      setSubmittedId(data.bookingId);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // Shared field styles: this form is the reference look for every field in the app.
  const inputClass = `mt-1.5 ${fieldCls}`;
  const labelClass = labelCls;

  if (submittedId) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#1c0c12] px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-[#c8963e]/30 bg-white p-7 sm:p-9 text-center shadow-2xl">
          <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-600" />
          <h1 className="mt-3 font-serif text-2xl font-semibold text-stone-900">Enquiry Received</h1>
          <p className="mt-2 text-sm text-stone-600">
            Sent to <span className="font-semibold text-[#6b0f2b]">@{username}</span> · Ref{" "}
            <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">{submittedId}</code>
          </p>
          <p className="mt-2 text-xs text-stone-500">
            The artist will review your dates and share a tailored quotation shortly.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#6b0f2b] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#4a081c]"
          >
            Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-shringar-pattern px-3 py-4 sm:px-6 sm:py-10 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-[#c8963e]/30 bg-white shadow-2xl">
        {/* Luxury Editorial Header */}
        <div
          style={{ backgroundColor: "#4a081c", color: "#ffffff", borderBottom: "2px solid #c8963e" }}
          className="px-5 py-5 sm:px-7 sm:py-6"
        >
          <Link href="/" className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[#e5c17b]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Shringar Book</span>
          </Link>
          <h1 className="mt-2 font-serif text-2xl sm:text-[26px] font-semibold tracking-tight text-white break-words">
            Enquiry for @{username}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-stone-200/80">
            Share your event dates &amp; requirements — takes under a minute.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-5 sm:p-8">
          {error && (
            <div className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Contact & Location */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Full Name *</label>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Your name"
                  value={form.clientName}
                  onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Mobile *</label>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  placeholder="9876543210"
                  value={form.clientPhone}
                  onChange={(e) => setForm({ ...form, clientPhone: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelClass}>City</label>
                <input
                  type="text"
                  placeholder="e.g. Jaipur"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Email (Optional)</label>
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={form.clientEmail}
                  onChange={(e) => setForm({ ...form, clientEmail: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Venue / Address (Optional)</label>
              <input
                type="text"
                placeholder="Hotel, banquet hall, or home"
                value={form.eventAddress}
                onChange={(e) => setForm({ ...form, eventAddress: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {/* Occasion & Dates */}
          <div className="space-y-4 border-t border-stone-100 pt-5">
            <div>
              <Select label="Occasion *" value={form.occasion} onChange={(e) => setForm({ ...form, occasion: e.target.value })}>
                {OCCASION_OPTIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </Select>
              {form.occasion === "Other" && (
                <input
                  type="text"
                  required
                  placeholder="Enter occasion name (e.g. Baby Shower, Anniversary)"
                  value={customOccasion}
                  onChange={(e) => setCustomOccasion(e.target.value)}
                  className={`${inputClass} mt-2.5`}
                />
              )}
            </div>

            <div>
              <label className={labelClass}>
                Occasion dates <span className="font-normal normal-case text-stone-400">(one or more) *</span>
              </label>
              <input
                type="date"
                value=""
                onChange={(e) => {
                  const d = e.target.value;
                  if (!d) return;
                  setOccasionDates((prev) => (prev.includes(d) ? prev : [...prev, d].sort()));
                }}
                className={`${inputClass} sm:w-56`}
              />
              {occasionDates.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {occasionDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-stone-800"
                    >
                      {new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "UTC",
                      })}
                      <button
                        type="button"
                        aria-label={`Remove ${d}`}
                        onClick={() => setOccasionDates((prev) => prev.filter((x) => x !== d))}
                        className="text-stone-400 hover:text-red-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <label className={labelClass}>
                Events for this Occasion <span className="font-normal normal-case text-stone-400">(name &amp; date) *</span>
              </label>
              {events.map((ev, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-center">
                  <input
                    type="text"
                    required
                    placeholder={`Event ${idx + 1} (e.g. Haldi, Wedding)`}
                    value={ev.name}
                    onChange={(e) => updateEvent(idx, "name", e.target.value)}
                    className={inputClass}
                  />
                  <input
                    type="date"
                    required
                    value={ev.date}
                    onChange={(e) => updateEvent(idx, "date", e.target.value)}
                    className={`${inputClass} sm:w-auto`}
                  />
                  {events.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove event ${idx + 1}`}
                      onClick={() => removeEvent(idx)}
                      className="flex h-9 w-full sm:w-9 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addEvent}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6b0f2b] hover:text-[#4a081c]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add another event
              </button>
            </div>
          </div>

          {/* Bride & Sider + Services */}
          <div className="space-y-4 border-t border-stone-100 pt-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between rounded-md border border-stone-300 px-3.5 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">Bride</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease bride count"
                    onClick={() => setBrideCount((c) => Math.max(0, c - 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-stone-700 shadow-xs hover:bg-stone-50"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold text-stone-900">{brideCount}</span>
                  <button
                    type="button"
                    aria-label="Increase bride count"
                    onClick={() => setBrideCount((c) => Math.min(20, c + 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-stone-700 shadow-xs hover:bg-stone-50"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-stone-300 px-3.5 py-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">Sider</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease sider count"
                    onClick={() => setSiderCount((c) => Math.max(0, c - 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-stone-700 shadow-xs hover:bg-stone-50"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold text-stone-900">{siderCount}</span>
                  <button
                    type="button"
                    aria-label="Increase sider count"
                    onClick={() => setSiderCount((c) => Math.min(50, c + 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-white text-stone-700 shadow-xs hover:bg-stone-50"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className={labelClass}>Services Needed</label>
              <textarea
                rows={3}
                placeholder="Write whatever services you want (e.g. HD Bridal Makeup, Hair & Draping, 3 Sider Makeup...)"
                value={servicesText}
                onChange={(e) => setServicesText(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Notes (Optional)</label>
              <textarea
                rows={2}
                placeholder="Timing, look preference, or anything else..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#6b0f2b] to-[#4a081c] px-6 py-3 text-base sm:text-sm font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
            >
              {loading ? "Submitting..." : "Send Booking Enquiry"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function BookEnquiryPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#1c0c12] text-sm text-stone-300">Loading...</div>}>
      <BookingFormContent />
    </Suspense>
  );
}
