"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { authFetch } from "@/lib/session";
import { api, errMsg, Btn, Card, Input, Switch, Textarea } from "../../dashboard/_lib/ui";
import type { AdminCtx } from "../_lib/admin";

interface Settings {
  signupsOpen: boolean;
  requireApproval: boolean;
  enquiriesPaused: boolean;
  announcement: string;
  monthlyPrice: number;
  quarterlyPrice: number;
  yearlyPrice: number;
  subscriptionUpiId: string;
  subscriptionPayNote: string;
}

/** Site-wide switches. Each one saves at once and is written to the activity log. */
export default function SettingsTab({ ctx, onShowPending }: { ctx: AdminCtx; onShowPending: () => void }) {
  const { showToast, onDenied } = ctx;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pending, setPending] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [subForm, setSubForm] = useState({ monthlyPrice: "299", quarterlyPrice: "799", yearlyPrice: "2999", subscriptionUpiId: "", subscriptionPayNote: "" });
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let cancelled = false;
    void api<{ settings: Settings; pending: number }>("/api/admin/settings").then((r) => {
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load settings")); return; }
      setSettings(r.data.settings);
      setAnnouncement(r.data.settings.announcement);
      setSubForm({
        monthlyPrice: String(r.data.settings.monthlyPrice ?? 299),
        quarterlyPrice: String(r.data.settings.quarterlyPrice ?? 799),
        yearlyPrice: String(r.data.settings.yearlyPrice ?? 2999),
        subscriptionUpiId: r.data.settings.subscriptionUpiId ?? "",
        subscriptionPayNote: r.data.settings.subscriptionPayNote ?? "",
      });
      setPending(r.data.pending);
    });
    return () => { cancelled = true; };
  }, [onDenied, showToast]);

  async function save(patch: Partial<Settings>, done: string, key: string) {
    if (!settings) return;
    const prev = settings;
    setSettings({ ...settings, ...patch }); // show it at once
    setBusy(key);
    const r = await api<{ settings: Settings }>("/api/admin/settings", "PATCH", patch);
    setBusy("");
    if (!r.ok || !r.data) { setSettings(prev); showToast(errMsg(r, "Could not save")); return; }
    setSettings(r.data.settings);
    setAnnouncement(r.data.settings.announcement);
    showToast(done);
  }

  if (!settings) {
    return <div className="space-y-3" aria-busy="true">{[0, 1].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-stone-200/70" />)}</div>;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="divide-y divide-stone-100 p-4 sm:p-5">
        <h2 className="pb-2 text-base font-bold text-stone-900">New artists</h2>
        <div className="py-2">
          <Switch label="Allow new sign-ups" description="Off: the sign-up page says sign-ups are closed. Existing artists can still log in."
            checked={settings.signupsOpen} disabled={busy === "signupsOpen"}
            onChange={(v) => void save({ signupsOpen: v }, v ? "Sign-ups are open" : "Sign-ups are closed", "signupsOpen")} />
        </div>
        <div className="py-2">
          <Switch label="New artists need approval" description="On: new artists can set up their account, but clients can't see or book them until you approve them. Artists who already exist are not affected."
            checked={settings.requireApproval} disabled={busy === "requireApproval"}
            onChange={(v) => void save({ requireApproval: v }, v ? "New artists will need approval" : "New artists go live without approval", "requireApproval")} />
          {pending > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span className="flex-1">{pending} artist{pending === 1 ? " is" : "s are"} waiting for approval{settings.requireApproval ? "" : " (turning this off doesn't approve them)"}.</span>
              <Btn size="sm" onClick={onShowPending}>Review</Btn>
            </div>
          )}
        </div>
      </Card>

      <Card className="divide-y divide-stone-100 p-4 sm:p-5">
        <h2 className="pb-2 text-base font-bold text-stone-900">Bookings</h2>
        <div className="py-2">
          <Switch label="Pause all new enquiries" description="For maintenance or emergencies. Every booking form shows “paused, try again later”. Artists see a notice. Existing bookings are not affected."
            checked={settings.enquiriesPaused} disabled={busy === "enquiriesPaused"}
            onChange={(v) => {
              if (v && !confirm("Pause new enquiries for every artist? Clients won't be able to send bookings until you turn this off.")) return;
              void save({ enquiriesPaused: v }, v ? "New enquiries paused" : "New enquiries open again", "enquiriesPaused");
            }} />
        </div>
      </Card>

      <Card className="space-y-3 p-4 sm:p-5 lg:col-span-2">
        <div>
          <h2 className="text-base font-bold text-stone-900">Message to all artists</h2>
          <p className="mt-0.5 text-xs text-stone-500">Shown at the top of every artist&apos;s dashboard until you clear it. For example: &ldquo;The app will be down for 10 minutes tonight at 11 pm.&rdquo;</p>
        </div>
        <Textarea aria-label="Message to all artists" rows={3} maxLength={500} value={announcement} onChange={(e) => setAnnouncement(e.target.value)} placeholder="No message" />
        <div className="flex flex-wrap gap-2">
          <Btn disabled={busy === "announcement" || announcement.trim() === settings.announcement}
            onClick={() => void save({ announcement: announcement.trim() }, announcement.trim() ? "Message is showing to all artists" : "Message removed", "announcement")}>
            {settings.announcement ? "Update message" : "Show message"}
          </Btn>
          {settings.announcement && (
            <Btn variant="ghost" disabled={busy === "announcement"} onClick={() => void save({ announcement: "" }, "Message removed", "announcement")}>Remove message</Btn>
          )}
        </div>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5 lg:col-span-2">
        <div>
          <h2 className="text-base font-bold text-stone-900">Subscription Plan Pricing &amp; Payment Info</h2>
          <p className="mt-0.5 text-xs text-stone-500">Shown to all artists on their Subscription screen. Free trial is 30 days by default.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Monthly Price (₹)" type="number" min={0} value={subForm.monthlyPrice} onChange={(e) => setSubForm((p) => ({ ...p, monthlyPrice: e.target.value }))} />
          <Input label="3 Months Price (₹)" type="number" min={0} value={subForm.quarterlyPrice} onChange={(e) => setSubForm((p) => ({ ...p, quarterlyPrice: e.target.value }))} />
          <Input label="Yearly Price (₹)" type="number" min={0} value={subForm.yearlyPrice} onChange={(e) => setSubForm((p) => ({ ...p, yearlyPrice: e.target.value }))} />
        </div>
        <Input label="Platform UPI ID (for receiving artist subscriptions)" placeholder="e.g. shringarbook@okicici" value={subForm.subscriptionUpiId} onChange={(e) => setSubForm((p) => ({ ...p, subscriptionUpiId: e.target.value }))} />
        <Textarea label="Payment instructions for artists" rows={2} value={subForm.subscriptionPayNote} onChange={(e) => setSubForm((p) => ({ ...p, subscriptionPayNote: e.target.value }))} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Btn
            disabled={busy === "sub"}
            onClick={() => void save({
              monthlyPrice: Math.max(0, Math.round(Number(subForm.monthlyPrice) || 0)),
              quarterlyPrice: Math.max(0, Math.round(Number(subForm.quarterlyPrice) || 0)),
              yearlyPrice: Math.max(0, Math.round(Number(subForm.yearlyPrice) || 0)),
              subscriptionUpiId: subForm.subscriptionUpiId.trim(),
              subscriptionPayNote: subForm.subscriptionPayNote.trim(),
            }, "Subscription settings saved", "sub")}
          >
            Save subscription settings
          </Btn>
          <Btn
            variant="ghost"
            onClick={async () => {
              const res = await authFetch("/api/admin/backup");
              if (!res.ok) {
                const err = (await res.json().catch(() => null)) as { error?: string } | null;
                showToast(err?.error || "Could not download backup");
                return;
              }
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `shringarbook-platform-backup-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
              showToast("Platform backup downloaded");
            }}
          >
            <Download className="h-4 w-4" />Download Full DB Backup (JSON)
          </Btn>
        </div>
      </Card>
    </div>
  );
}
