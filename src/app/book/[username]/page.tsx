"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Sparkles, CheckCircle2, Plus, Minus } from "lucide-react";
import { OCCASION_OPTIONS, INDIAN_WEDDING_SERVICE_CATALOG } from "@/lib/serviceCatalog";

interface ArtistServiceOption {
  id: string;
  name: string;
  price: number;
  pricingUnit: string;
}

interface SiderEntry {
  name: string;
  services: string[];
  otherText: string;
}

function BookingFormContent() {
  const params = useParams<{ username: string }>();
  const username = params.username;

  const [artistServices, setArtistServices] = useState<ArtistServiceOption[]>([]);
  const [form, setForm] = useState({
    clientName: "",
    clientPhone: "",
    clientEmail: "",
    occasion: OCCASION_OPTIONS[0],
    eventDate: "",
    endDate: "",
    days: 1,
    city: "",
    eventAddress: "",
    notes: "",
  });

  // Structured Bride & Sider state
  const [includeBride, setIncludeBride] = useState(true);
  const [brideCount, setBrideCount] = useState(1);
  const [brideName, setBrideName] = useState("");
  const [brideServices, setBrideServices] = useState<string[]>(["HD Bridal Makeup"]);
  const [brideOther, setBrideOther] = useState("");

  const [includeSider, setIncludeSider] = useState(false);
  const [siders, setSiders] = useState<SiderEntry[]>([
    { name: "Sider 1", services: ["Sider HD Makeup"], otherText: "" },
  ]);

  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`/api/artists/${username}/services`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.services?.length) {
          setArtistServices(data.services);
        }
      })
      .catch(() => { });
  }, [username]);

  const allCatalogNames = INDIAN_WEDDING_SERVICE_CATALOG.flatMap((c) =>
    c.items.map((i) => i.name)
  );
  const artistOnlyNames = Array.from(new Set(artistServices.map((s) => s.name)));
  const mergedChoices = artistOnlyNames.length > 0 ? artistOnlyNames : allCatalogNames;

  const brideChoices = mergedChoices;
  const siderChoices = mergedChoices;

  function toggleBrideService(svc: string) {
    setBrideServices((prev) =>
      prev.includes(svc) ? prev.filter((s) => s !== svc) : [...prev, svc]
    );
  }

  function updateSiderCount(nextCount: number) {
    const count = Math.max(1, Math.min(20, nextCount));
    setSiders((prev) => {
      if (count > prev.length) {
        const added = Array.from({ length: count - prev.length }, (_, i) => ({
          name: `Sider ${prev.length + i + 1}`,
          services: [siderChoices[0]],
          otherText: "",
        }));
        return [...prev, ...added];
      }
      return prev.slice(0, count);
    });
  }

  function toggleSiderService(idx: number, svc: string) {
    setSiders((prev) =>
      prev.map((sider, i) => {
        if (i !== idx) return sider;
        const exists = sider.services.includes(svc);
        return {
          ...sider,
          services: exists ? sider.services.filter((s) => s !== svc) : [...sider.services, svc],
        };
      })
    );
  }

  function buildRequirementsSummary(): string {
    const parts: string[] = [];
    if (includeBride) {
      const list = [...brideServices];
      if (brideOther.trim()) list.push(`Other: ${brideOther.trim()}`);
      parts.push(
        `Bride (${brideCount}${brideName ? ` - ${brideName}` : ""}): ${list.length > 0 ? list.join(", ") : "Standard Bridal"
        }`
      );
    }
    if (includeSider && siders.length > 0) {
      parts.push(`Siders (${siders.length}):`);
      siders.forEach((s, i) => {
        const list = [...s.services];
        if (s.otherText.trim()) list.push(`Other: ${s.otherText.trim()}`);
        parts.push(
          `  - ${s.name || `Sider ${i + 1}`}: ${list.length > 0 ? list.join(", ") : "Standard Sider"
          }`
        );
      });
    }
    return parts.join("\n");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!includeBride && !includeSider) {
      setError("Please select at least Bride or Sider for your booking.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          username,
          requirements: `${buildRequirementsSummary()}\nDuration: ${form.days} day(s)${
            form.endDate ? ` (${form.eventDate} to ${form.endDate})` : ""
          }`,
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

  if (submittedId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <div className="w-full max-w-md rounded-xl border border-stone-200 bg-white/80 backdrop-blur-md p-8 text-center shadow-sm">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="mt-3 text-xl sm:text-2xl font-bold text-stone-900 break-words">Enquiry Submitted!</h1>
          <p className="mt-2 text-sm text-stone-600">
            Your enquiry has been sent to <strong>@{username}</strong>. Reference ID:{" "}
            <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">{submittedId}</code>
          </p>
          <p className="mt-2 text-xs text-stone-500">
            Note: This is an enquiry, not a confirmed booking yet. The artist will review availability
            and share a quotation with you.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-[#6b0f2b] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c]"
          >
            Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-shringar-pattern px-3 py-4 sm:px-4 sm:py-10 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#c8963e]/35 bg-white/90 backdrop-blur-md p-4 shadow-md sm:p-8">
        <Link href="/" className="flex items-center gap-2 text-sm font-bold text-[#6b0f2b]">
          <Sparkles className="h-4 w-4" />
          <span>Shringar Book</span>
        </Link>
        <h1 className="mt-3 text-xl sm:text-2xl font-bold text-stone-900 break-words">
          Book Enquiry for @{username}
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          No account required. Select your event details and services below.
        </p>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-stone-700">Your Full Name *</label>
              <input
                type="text"
                autoComplete="name"
                required
                value={form.clientName}
                onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Mobile Number *</label>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={form.clientPhone}
                onChange={(e) => setForm({ ...form, clientPhone: e.target.value })}
                placeholder="9876543210"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-stone-700">Email (Optional)</label>
              <input
                type="email"
                value={form.clientEmail}
                onChange={(e) => setForm({ ...form, clientEmail: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Occasion *</label>
              <select
                value={form.occasion}
                onChange={(e) => setForm({ ...form, occasion: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              >
                {OCCASION_OPTIONS.map((occ) => (
                  <option key={occ} value={occ}>
                    {occ}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-stone-700">Event Start Date *</label>
              <input
                type="date"
                required
                value={form.eventDate}
                onChange={(e) => {
                  const start = e.target.value;
                  let days = form.days;
                  if (start && form.endDate && form.endDate >= start) {
                    days = Math.max(
                      1,
                      Math.round(
                        (new Date(form.endDate).getTime() - new Date(start).getTime()) / 86400000
                      ) + 1
                    );
                  }
                  setForm({ ...form, eventDate: start, days });
                }}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Event End Date</label>
              <input
                type="date"
                min={form.eventDate || undefined}
                value={form.endDate ?? ""}
                onChange={(e) => {
                  const end = e.target.value;
                  let days = form.days;
                  if (form.eventDate && end && end >= form.eventDate) {
                    days = Math.max(
                      1,
                      Math.round(
                        (new Date(end).getTime() - new Date(form.eventDate).getTime()) / 86400000
                      ) + 1
                    );
                  }
                  setForm({ ...form, endDate: end, days });
                }}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Number of Days</label>
              <input
                type="number"
                min={1}
                max={15}
                value={form.days ?? 1}
                onChange={(e) => setForm({ ...form, days: Math.max(1, Number(e.target.value)) })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-stone-700">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Event Venue / Address</label>
              <input
                type="text"
                value={form.eventAddress}
                onChange={(e) => setForm({ ...form, eventAddress: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
          </div>

          {/* Structured Bride & Sider Selection */}
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-4">
            <div>
              <label className="block text-sm font-bold text-stone-800">
                Who is this booking for? *
              </label>
              <p className="text-xs text-stone-500">
                Select Bride, Sider (family/guests), or both, and pick their services.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={includeBride}
                    onChange={(e) => setIncludeBride(e.target.checked)}
                    className="accent-[#6b0f2b]"
                  />
                  <span>Bride</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={includeSider}
                    onChange={(e) => setIncludeSider(e.target.checked)}
                    className="accent-[#6b0f2b]"
                  />
                  <span>Sider (Side Persons / Guests)</span>
                </label>
              </div>
            </div>

            {/* Bride Section */}
            {includeBride && (
              <div className="rounded-xl border border-[#c8963e]/40 bg-white/80 backdrop-blur-md p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#6b0f2b]">Bride Details</span>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-stone-600">How many Brides?</span>
                    <button
                      type="button"
                      onClick={() => setBrideCount(Math.max(1, brideCount - 1))}
                      className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center font-bold">{brideCount}</span>
                    <button
                      type="button"
                      onClick={() => setBrideCount(Math.min(5, brideCount + 1))}
                      className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Bride Name (Optional)"
                  value={brideName}
                  onChange={(e) => setBrideName(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
                />
                <div className="flex flex-wrap gap-2">
                  {brideServices.map((svc) => (
                    <span
                      key={svc}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#6b0f2b] px-3 py-1 text-xs font-medium text-white"
                    >
                      {svc}
                      <button
                        type="button"
                        onClick={() => toggleBrideService(svc)}
                        className="ml-0.5 rounded-full px-1 hover:bg-[#4a081c]"
                        aria-label={`Remove ${svc}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) toggleBrideService(e.target.value);
                  }}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-base sm:text-sm text-stone-700 outline-none focus:border-[#6b0f2b]"
                >
                  <option value="">+ Select a service for Bride...</option>
                  {brideChoices
                    .filter((svc) => !brideServices.includes(svc))
                    .map((svc) => (
                      <option key={svc} value={svc}>
                        {svc}
                      </option>
                    ))}
                </select>
                <input
                  type="text"
                  placeholder="Anything else for the bride? (optional)"
                  value={brideOther}
                  onChange={(e) => setBrideOther(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
                />
              </div>
            )}

            {/* Sider Section */}
            {includeSider && (
              <div className="rounded-xl border border-stone-200 bg-white/80 backdrop-blur-md p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-stone-800">Sider Details</span>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-stone-600">How many Siders?</span>
                    <button
                      type="button"
                      onClick={() => updateSiderCount(siders.length - 1)}
                      className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center font-bold">{siders.length}</span>
                    <button
                      type="button"
                      onClick={() => updateSiderCount(siders.length + 1)}
                      className="rounded-lg border border-stone-200 p-1 hover:bg-stone-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {siders.map((sider, idx) => (
                    <div key={idx} className="rounded-xl border border-stone-100 bg-stone-50 p-3 space-y-2">
                      <input
                        type="text"
                        value={sider.name}
                        onChange={(e) =>
                          setSiders((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, name: e.target.value } : s))
                          )
                        }
                        placeholder={`Sider ${idx + 1} Name (e.g. Sister / Mother)`}
                        className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {sider.services.map((svc) => (
                          <span
                            key={svc}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6b0f2b] px-2.5 py-1 text-xs font-medium text-white"
                          >
                            {svc}
                            <button
                              type="button"
                              onClick={() => toggleSiderService(idx, svc)}
                              className="ml-0.5 rounded-full px-1 hover:bg-[#4a081c]"
                              aria-label={`Remove ${svc}`}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) toggleSiderService(idx, e.target.value);
                        }}
                        className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-base sm:text-sm text-stone-700 outline-none focus:border-[#6b0f2b]"
                      >
                        <option value="">+ Select a service for {sider.name || `Sider ${idx + 1}`}...</option>
                        {siderChoices
                          .filter((svc) => !sider.services.includes(svc))
                          .map((svc) => (
                            <option key={svc} value={svc}>
                              {svc}
                            </option>
                          ))}
                      </select>
                      <input
                        type="text"
                        value={sider.otherText}
                        onChange={(e) =>
                          setSiders((prev) =>
                            prev.map((x, k) => (k === idx ? { ...x, otherText: e.target.value } : x))
                          )
                        }
                        placeholder="Anything else? (optional)"
                        className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-base sm:text-sm outline-none focus:border-[#6b0f2b]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12 rounded-xl bg-[#6b0f2b] py-3 text-base font-semibold text-white hover:bg-[#4a081c] active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? "Submitting Enquiry..." : "Submit Booking Enquiry"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function PublicBookingFormPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-sm text-stone-500">Loading booking form...</div>}
    >
      <BookingFormContent />
    </Suspense>
  );
}
