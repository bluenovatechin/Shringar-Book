"use client";

import { useEffect } from "react";
import { getTabSlot } from "@/lib/session";
import { startInstallCapture } from "@/lib/installPrompt";

// Start listening for the "can be installed" signal as soon as the app loads.
startInstallCapture();

/**
 * Registers this tab's login slot on every page, so a duplicated tab can
 * detect that the slot is already in use and move to its own slot.
 * Also captures the install-app signal early (see installPrompt.ts).
 */
export default function TabSlotInit() {
  useEffect(() => {
    void getTabSlot();
    // Offline support for the installed app. Only in production: in development
    // a service worker would serve stale code while you edit.
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* not critical */ });
      return;
    }
    // Development: a worker left over from a production run on this address would keep
    // serving old code (hydration mismatches, reload loops). Remove it and its caches,
    // then reload once so this page comes fresh from the dev server.
    void (async () => {
      const regs = await navigator.serviceWorker.getRegistrations();
      if (regs.length === 0) return;
      await Promise.all(regs.map((r) => r.unregister()));
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith("shringar-")).map((k) => caches.delete(k)));
      }
      // Only if a worker controlled this page; after the reload none does, so this runs once.
      if (navigator.serviceWorker.controller) window.location.reload();
    })().catch(() => { /* not critical */ });
  }, []);
  return null;
}
