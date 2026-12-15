"use client";

import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useState } from "react";
import { authFetch } from "@/lib/session";
import { fmt, Btn } from "../../dashboard/_lib/ui";

export interface Paging { page: number; pageSize: number; total: number }

/** What every admin tab gets from the panel. */
export interface AdminCtx {
  showToast: (msg: string) => void;
  /** Call on a 401/403 so the panel shows the sign-in screen. */
  onDenied: (status: number) => void;
}

export function ago(iso: string | null): string {
  if (!iso) return "never";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? "" : "s"} ago`;
  return fmt(iso);
}

/** Short device name from a browser's user-agent text. */
export function deviceName(ua: string | null): string {
  if (!ua) return "Unknown device";
  if (ua.startsWith("Support view")) return "Admin support view";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return os ? `${browser} on ${os}` : browser;
}

/** Previous / next controls with "41–90 of 312". */
export function Pager({ paging, onPage }: { paging: Paging | null; onPage: (p: number) => void }) {
  if (!paging || paging.total <= paging.pageSize) return null;
  const from = (paging.page - 1) * paging.pageSize + 1;
  const to = Math.min(paging.total, paging.page * paging.pageSize);
  const last = Math.ceil(paging.total / paging.pageSize);
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t border-stone-100 pt-3 text-xs text-stone-500">
      <span>{from}–{to} of {paging.total}</span>
      <span className="flex gap-2">
        <Btn size="sm" variant="ghost" disabled={paging.page <= 1} onClick={() => onPage(paging.page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-3.5 w-3.5" /> Previous
        </Btn>
        <Btn size="sm" variant="ghost" disabled={paging.page >= last} onClick={() => onPage(paging.page + 1)} aria-label="Next page">
          Next <ChevronRight className="h-3.5 w-3.5" />
        </Btn>
      </span>
    </nav>
  );
}

/** Downloads a CSV from an admin endpoint (sent with this tab's login, so a plain link won't do). */
export function CsvButton({ url, ctx }: { url: string; ctx: AdminCtx }) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const res = await authFetch(url);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) ctx.onDenied(res.status);
        else ctx.showToast("Could not export. Please try again.");
        return;
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "export.csv";
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = href;
      a.download = name;
      a.click();
      URL.revokeObjectURL(href);
    } catch {
      ctx.showToast("Could not export. Check your connection.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Btn size="sm" variant="ghost" onClick={download} disabled={busy}>
      <Download className="h-3.5 w-3.5" /> {busy ? "Exporting…" : "Export CSV"}
    </Btn>
  );
}
