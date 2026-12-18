"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Sparkles, CheckCircle2 } from "lucide-react";
import BookingEnquiryForm, { type EnquiryData } from "../../_components/BookingEnquiryForm";
import { HONEYPOT_FIELD } from "@/lib/honeypot";

function BookingFormContent() {
  const params = useParams<{ username: string }>();
  const username = params.username;
  const router = useRouter();
  // Set when the artist isn't taking bookings (suspended, turned off by admin, paused site-wide).
  const [closedReason, setClosedReason] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/artists/${username}/services`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        // An old username: move to the artist's current link, keeping any ?t= link token.
        if (data?.username && data.username !== decodeURIComponent(username).toLowerCase()) {
          router.replace(`/book/${data.username}${window.location.search}`);
        }
        if (data?.closedReason) setClosedReason(data.closedReason);
      })
      .catch(() => {});
  }, [username, router]);

  const [submittedId, setSubmittedId] = useState<string | null>(null);

  async function send(d: EnquiryData): Promise<string | null> {
    const primaryDates = d.events.map((ev) => ev.date).sort();
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          clientName: d.clientName,
          clientPhone: d.clientPhone,
          clientEmail: d.clientEmail,
          city: d.city,
          eventAddress: d.eventAddress,
          notes: d.notes,
          occasion: d.occasion,
          eventDate: primaryDates[0],
          days: primaryDates.length,
          events: d.events.length > 0 ? d.events : undefined,
          requirements: d.requirements,
          [HONEYPOT_FIELD]: d.hp ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || "Could not submit enquiry";
      setSubmittedId(data.bookingId);
      return null;
    } catch {
      return "Network error. Please try again.";
    }
  }

  if (submittedId) {
    return (
      <main id="content" className="flex min-h-[100dvh] items-center justify-center bg-[#1c0c12] px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-[#c8963e]/30 bg-white p-7 sm:p-9 text-center shadow-2xl">
          <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-700" />
          <h1 className="mt-3 font-serif text-2xl font-semibold text-stone-900">Enquiry Received</h1>
          <p className="mt-2 text-sm text-stone-600">
            Sent to <span className="font-semibold text-[#6b0f2b]">@{username}</span> · Ref{" "}
            <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">{submittedId}</code>
          </p>
          <p className="mt-2 text-xs text-stone-500">
            The artist will review your dates and get back to you shortly.
          </p>
          <Link
            href="/artists"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#6b0f2b] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#4a081c]"
          >
            See other artists
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main id="content" className="min-h-[100dvh] bg-shringar-pattern px-3 py-4 sm:px-6 sm:py-10 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-[#c8963e]/30 bg-white shadow-2xl">
        {/* Header */}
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
            Share your event dates and what you need. It takes under a minute.
          </p>
        </div>

        {closedReason ? (
          <div role="status" className="px-5 py-8 text-center sm:px-7">
            <p className="text-base font-semibold text-stone-900">{closedReason}</p>
            <Link href="/artists" className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-stone-300 px-5 text-sm font-medium text-stone-700 hover:bg-stone-50">
              See other artists
            </Link>
          </div>
        ) : (
          <>
            <BookingEnquiryForm submitLabel="Send Booking Enquiry" busyLabel="Submitting..." onSubmit={send} />
            <p className="px-5 pb-6 text-center text-xs text-stone-500 sm:px-7">
              Your details go only to this artist. See our <Link href="/privacy" className="underline underline-offset-2">privacy policy</Link> and <Link href="/terms" className="underline underline-offset-2">terms</Link>.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

export default function BookEnquiryPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#1c0c12] text-sm text-stone-300">Loading...</div>}>
      <BookingFormContent />
    </Suspense>
  );
}
