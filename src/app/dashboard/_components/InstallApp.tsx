"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { clearInstallPrompt, getInstallPrompt, onInstallChange, startInstallCapture } from "@/lib/installPrompt";
import { useBackToClose } from "@/lib/backStack";

/**
 * "Install app" — Android/Chrome/Edge get the real install prompt; iPhone/iPad
 * (where Apple allows no prompt) get the two-step Share → Add to Home Screen
 * hint. Hidden when already running as an installed app.
 */

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIOS() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function useInstallState() {
  const [state, setState] = useState<{ canPrompt: boolean; ios: boolean; installed: boolean }>({ canPrompt: false, ios: false, installed: true });
  useEffect(() => {
    startInstallCapture();
    const update = () => setState({ canPrompt: !!getInstallPrompt(), ios: isIOS(), installed: isStandalone() });
    const id = window.setTimeout(update, 0);
    const off = onInstallChange(update);
    return () => { window.clearTimeout(id); off(); };
  }, []);
  return state;
}

export default function InstallApp({ variant = "row" }: { variant?: "row" | "sidebar" }) {
  const { canPrompt, ios, installed } = useInstallState();
  const [showIosHelp, setShowIosHelp] = useState(false);
  useBackToClose(showIosHelp, () => setShowIosHelp(false));

  if (installed || (!canPrompt && !ios)) return null;

  async function install() {
    const prompt = getInstallPrompt();
    if (prompt) {
      await prompt.prompt();
      await prompt.userChoice.catch(() => null);
      clearInstallPrompt();
    } else if (ios) {
      setShowIosHelp(true);
    }
  }

  return (
    <>
      {variant === "sidebar" ? (
        <button onClick={install} title="Install Shringar as an app"
          className="flex w-full flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold text-[#e7c486] hover:bg-white/10 lg:flex-row lg:gap-3 lg:px-3 lg:text-sm">
          <Download className="h-5 w-5" /><span>Install app</span>
        </button>
      ) : (
        <button onClick={install} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-stone-50">
          <Download className="h-5 w-5 text-[#6b0f2b]" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-stone-900">Install app on this phone</span>
            <span className="block text-xs text-stone-500">Opens full-screen from your home screen</span>
          </span>
        </button>
      )}

      {showIosHelp && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setShowIosHelp(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:max-w-sm sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <p className="text-base font-bold text-stone-900">Install on iPhone / iPad</p>
              <button aria-label="Close" onClick={() => setShowIosHelp(false)} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-stone-100"><X className="h-5 w-5 text-stone-400" /></button>
            </div>
            <ol className="mt-3 space-y-3 text-sm text-stone-700">
              <li className="flex items-center gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#6b0f2b] text-xs font-bold text-white">1</span>
                <span>In Safari, tap <Share className="inline h-4 w-4 align-text-bottom text-sky-600" /> <strong>Share</strong> at the bottom.</span></li>
              <li className="flex items-center gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#6b0f2b] text-xs font-bold text-white">2</span>
                <span>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</span></li>
            </ol>
            <p className="mt-3 text-xs text-stone-500">Use Safari for this — other iPhone browsers may not show the option.</p>
          </div>
        </div>
      )}
    </>
  );
}
