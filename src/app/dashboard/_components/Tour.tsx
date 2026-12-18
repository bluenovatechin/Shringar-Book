"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBackToClose } from "@/lib/backStack";

type Stop = { target: string; title: string; text: string };

/**
 * Every possible stop. Each one is shown only if its target is on screen, so phones
 * (bottom bar) and larger screens (side menu) each get the stops that fit them.
 */
const STOPS: Stop[] = [
  { target: "nav-home", title: "Home", text: "Today's work, new enquiries and money to collect, all in one place." },
  { target: "new-booking", title: "Add a booking", text: "Got a call or a WhatsApp? Add the client and their dates here." },
  { target: "share-link", title: "Your booking form link", text: "Send this link to a client. They fill in their dates, venue and services, and the booking comes to you." },
  { target: "nav-calendar", title: "Calendar", text: "See your bookings by day, and block days you're not free." },
  { target: "nav-clients", title: "Clients", text: "Everyone who booked you, with their events, the people you made ready, and their bill." },
  { target: "nav-services", title: "Services", text: "Your services and prices. Clients see them on your booking page." },
  { target: "nav-reports", title: "Reports", text: "Your profit, income, pending payments and expenses. Add an expense or record a payment from here." },
  { target: "nav-more", title: "Settings", text: "Your profile, services, helpers, payment details, login, subscription and help." },
];

const PAD = 6;
const GAP = 12;
const CARD_W = 300;

/** The visible element for a stop (the same name can exist in the side menu and the bottom bar). */
function findTarget(name: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

type Placement = { spot: DOMRect; card: React.CSSProperties };

function place(el: HTMLElement, cardH: number): Placement {
  const spot = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(CARD_W, vw - 24);
  // Tall, narrow targets on the left edge (the side menu): put the card beside them.
  if (spot.left < 120 && spot.right + GAP + w < vw && vw >= 768) {
    const top = Math.min(Math.max(12, spot.top + spot.height / 2 - cardH / 2), vh - cardH - 12);
    return { spot, card: { left: spot.right + PAD + GAP, top, width: w } };
  }
  const left = Math.min(Math.max(12, spot.left + spot.width / 2 - w / 2), vw - w - 12);
  const below = spot.bottom + PAD + GAP;
  const fitsBelow = below + cardH < vh - 12;
  const top = fitsBelow ? below : Math.max(12, spot.top - PAD - GAP - cardH);
  return { spot, card: { left, top, width: w } };
}

export default function Tour({ onDone }: { onDone: () => void }) {
  useBackToClose(true, onDone);
  const [stops] = useState(() => STOPS.filter((s) => findTarget(s.target)));
  const [i, setI] = useState(0);
  const [pos, setPos] = useState<Placement | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const stop = stops[i];

  const measure = useCallback(() => {
    const el = stop && findTarget(stop.target);
    if (!el) { setPos(null); return; }
    setPos(place(el, cardRef.current?.offsetHeight ?? 160));
  }, [stop]);

  // Bring the target into view, then measure.
  useLayoutEffect(() => {
    if (!stop) return;
    const el = findTarget(stop.target);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > window.innerHeight - 80) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [stop, measure]);

  useEffect(() => {
    const t = setTimeout(measure, 350); // after smooth scrolling settles
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [measure]);

  useEffect(() => { nextRef.current?.focus(); }, [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
      else if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, stops.length - 1));
      else if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onDone, stops.length]);

  // Nothing to point at (e.g. the layout changed): end quietly.
  useEffect(() => { if (stops.length === 0) onDone(); }, [stops.length, onDone]);
  if (!stop) return null;

  const last = i === stops.length - 1;
  return (
    <div className="fixed inset-0 z-[90]" role="presentation">
      {/* Blocks clicks on the page while the tour is open. */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      {pos && (
        <div aria-hidden className="pointer-events-none fixed rounded-2xl motion-safe:transition-all motion-safe:duration-300"
          style={{
            left: pos.spot.left - PAD, top: pos.spot.top - PAD, width: pos.spot.width + PAD * 2, height: pos.spot.height + PAD * 2,
            boxShadow: "0 0 0 9999px rgba(28, 10, 16, 0.62), 0 0 0 2px #c8963e",
          }} />
      )}
      <div ref={cardRef} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text"
        className="fixed rounded-2xl bg-white p-4 shadow-2xl motion-safe:transition-[top,left] motion-safe:duration-300"
        style={pos?.card ?? { left: 12, right: 12, bottom: 96 }}>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8a5f1c]">{i + 1} of {stops.length}</p>
        <p id="tour-title" className="mt-1 text-base font-bold text-stone-900">{stop.title}</p>
        <p id="tour-text" className="mt-1 text-sm text-stone-600">{stop.text}</p>
        <div className="mt-4 flex items-center gap-2">
          <button onClick={onDone} className="min-h-10 rounded-xl px-2 text-sm font-semibold text-stone-500 hover:text-stone-800">Skip tour</button>
          <span className="ml-auto" />
          {i > 0 && (
            <button onClick={() => setI(i - 1)} className="min-h-10 rounded-xl border border-stone-200 px-3 text-sm font-semibold text-stone-700 hover:bg-stone-50">Back</button>
          )}
          <button ref={nextRef} onClick={() => (last ? onDone() : setI(i + 1))}
            className="min-h-10 rounded-xl bg-[#6b0f2b] px-4 text-sm font-semibold text-white hover:bg-[#4a081c]">
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
