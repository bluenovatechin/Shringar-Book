"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GA_ID, OPEN_CONSENT_EVENT, isPrivatePath, readConsent, saveConsent, type ConsentChoice } from "@/lib/consent";

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window { dataLayer?: unknown[]; gtag?: Gtag }
}

/** Loads GA4 once, after consent. No inline script: the CSP only allows our own and Google's. */
function startAnalytics() {
  if (!GA_ID || window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  const gtag: Gtag = function () {
    // gtag expects the arguments object itself.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag = gtag;
  gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  gtag("js", new Date());
  gtag("config", GA_ID, { anonymize_ip: true });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
}

/** Stops analytics for the rest of this visit and removes the cookies it set. */
function stopAnalytics() {
  if (!GA_ID) return;
  (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = true;
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0].trim();
    if (name === "_ga" || name.startsWith("_ga_")) {
      const host = location.hostname.replace(/^www\./, "");
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${host}`;
      document.cookie = `${name}=; Max-Age=0; path=/`;
    }
  }
}

/**
 * The cookie banner. Shown only when GA4 is set up (NEXT_PUBLIC_GA_ID) and the visitor
 * hasn't chosen yet, and only on public pages. "Accept" and "Reject" are equally easy.
 */
export default function ConsentManager() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isPrivate = isPrivatePath(pathname || "/");

  useEffect(() => {
    if (!GA_ID || isPrivate) return;
    const choice = readConsent();
    if (choice === "granted") startAnalytics();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the saved choice once on the client
    else if (choice === null) setOpen(true);
  }, [isPrivate]);

  // Page views on client-side navigation (the first one is sent by "config").
  useEffect(() => {
    if (window.gtag && GA_ID && !isPrivate) window.gtag("event", "page_view", { page_path: pathname });
  }, [pathname, isPrivate]);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT_EVENT, show);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, show);
  }, []);

  function choose(choice: ConsentChoice) {
    saveConsent(choice);
    setOpen(false);
    if (choice === "granted") startAnalytics();
    else stopAnalytics();
  }

  if (!GA_ID || isPrivate || !open) return null;
  return (
    <section role="region" aria-label="Cookie choice"
      className="fixed inset-x-3 bottom-3 z-[95] mx-auto max-w-2xl rounded-xl border border-stone-200 bg-white p-4 text-stone-800 shadow-xl sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <h2 className="text-base font-bold text-stone-900">Can we count visits?</h2>
      <p className="mt-1 text-sm leading-relaxed text-stone-700">
        We&apos;d like to use Google Analytics cookies to see which pages help artists and clients. Nothing is
        set unless you accept, and you can change your mind any time from Cookie settings at the bottom of the page.{" "}
        <Link href="/privacy#cookies" className="font-semibold text-[#6b0f2b] underline underline-offset-2">How we use cookies</Link>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <button type="button" onClick={() => choose("denied")}
          className="min-h-11 rounded-lg border border-stone-300 bg-white px-5 text-sm font-semibold text-stone-800 hover:bg-stone-50 active:bg-stone-100">
          Reject
        </button>
        <button type="button" onClick={() => choose("granted")}
          className="min-h-11 rounded-lg bg-[#6b0f2b] px-5 text-sm font-semibold text-white hover:bg-[#4a081c] active:bg-[#3a0616]">
          Accept
        </button>
      </div>
    </section>
  );
}

/** Footer link that shows the choice again. Hidden when analytics isn't set up. */
export function CookieSettingsLink({ className = "" }: { className?: string }) {
  if (!GA_ID) return null;
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))} className={className}>
      Cookie settings
    </button>
  );
}
