"use client";

import { useEffect, useState } from "react";
import { api, errMsg, Btn, Card, Switch, Textarea } from "../../dashboard/_lib/ui";
import type { AdminCtx } from "../_lib/admin";

interface Settings { signupsOpen: boolean; requireApproval: boolean; enquiriesPaused: boolean; announcement: string }

/** Site-wide switches. Each one saves at once and is written to the activity log. */
export default function SettingsTab({ ctx, onShowPending }: { ctx: AdminCtx; onShowPending: () => void }) {
  const { showToast, onDenied } = ctx;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pending, setPending] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let cancelled = false;
    void api<{ settings: Settings; pending: number }>("/api/admin/settings").then((r) => {
      if (cancelled) return;
      if (r.status === 401 || r.status === 403) { onDenied(r.status); return; }
      if (!r.ok || !r.data) { showToast(errMsg(r, "Could not load settings")); return; }
      setSettings(r.data.settings);
      setAnnouncement(r.data.settings.announcement);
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
    </div>
  );
}
