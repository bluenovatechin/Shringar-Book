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
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* not critical */ });
    }
  }, []);
  return null;
}
