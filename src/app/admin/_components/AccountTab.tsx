"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, LogOut, Plus } from "lucide-react";
import { api, errMsg, fmt, Btn, Card, Input, Modal } from "../../dashboard/_lib/ui";
import { deviceName, type AdminCtx } from "../_lib/admin";

interface Me { id: string; fullName: string; email: string; phone: string }
interface MySession { id: string; userAgent: string | null; createdAt: string }
interface AdminRow {
  id: string; fullName: string; email: string; phone: string; status: "ACTIVE" | "SUSPENDED"; createdAt: string;
  isOwner: boolean; _count: { sessions: number };
}

/** My admin profile and password, and (for the owner) the admin team. */
export default function AccountTab({ ctx, onLogout }: { ctx: AdminCtx; onLogout: () => void }) {
  const { showToast, onDenied } = ctx;
  const [me, setMe] = useState<Me | null>(null);
  const [mySessions, setMySessions] = useState<{ list: MySession[]; current: string }>({ list: [], current: "" });
  const [myForm, setMyForm] = useState({ fullName: "", email: "", phone: "" });
  const [pwd, setPwd] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [newAdmin, setNewAdmin] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [resetFor, setResetFor] = useState<AdminRow | null>(null);
  const [resetPwd, setResetPwd] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const [m, a] = await Promise.all([
      api<{ admin: Me; sessions: MySession[]; currentSessionId: string }>("/api/admin/me"),
      api<{ admins: AdminRow[]; canManage: boolean }>("/api/admin/admins"),
    ]);
    if (m.status === 401 || m.status === 403) { onDenied(m.status); return; }
    if (m.ok && m.data) {
      setMe(m.data.admin);
      setMyForm({ fullName: m.data.admin.fullName, email: m.data.admin.email, phone: m.data.admin.phone });
      setMySessions({ list: m.data.sessions, current: m.data.currentSessionId });
    }
    if (a.ok && a.data) { setAdmins(a.data.admins); setCanManage(a.data.canManage); }
  }, [onDenied]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function run(key: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    try { await fn(); } finally { setBusy(""); }
  }

  const saveMe = (e: React.FormEvent) => { e.preventDefault(); void run("me", async () => {
    const r = await api("/api/admin/me", "PATCH", { fullName: myForm.fullName.trim(), email: myForm.email.trim(), phone: myForm.phone.trim() });
    if (!r.ok) { showToast(errMsg(r, "Could not save")); return; }
    showToast("Your details are saved");
    await load();
  }); };

  const changePassword = (e: React.FormEvent) => { e.preventDefault(); void run("pwd", async () => {
    if (pwd.newPassword !== pwd.confirm) { showToast("The two new passwords don't match"); return; }
    const r = await api("/api/auth/change-password", "POST", { currentPassword: pwd.currentPassword, newPassword: pwd.newPassword });
    if (!r.ok) { showToast(errMsg(r, "Could not change the password")); return; }
    setPwd({ currentPassword: "", newPassword: "", confirm: "" });
    showToast("Password changed");
  }); };

  const addAdmin = (e: React.FormEvent) => { e.preventDefault(); void run("add", async () => {
    const r = await api("/api/admin/admins", "POST", { ...newAdmin, fullName: newAdmin.fullName.trim(), email: newAdmin.email.trim(), phone: newAdmin.phone.trim() });
    if (!r.ok) { showToast(errMsg(r, "Could not add the admin")); return; }
    setNewAdmin({ fullName: "", email: "", phone: "", password: "" });
    showToast("Admin added. Share the login details with them privately.");
    await load();
  }); };

  const manage = (a: AdminRow, body: Record<string, unknown>, done: string, ask?: string) => {
    if (ask && !confirm(ask)) return;
    void run(`adm:${a.id}`, async () => {
      const r = await api("/api/admin/admins", "PATCH", { userId: a.id, ...body });
      if (!r.ok) { showToast(errMsg(r, "Could not update")); return; }
      showToast(done);
      await load();
    });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="space-y-5 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-bold text-stone-900">My account</h2>
          <Btn size="sm" variant="ghost" onClick={onLogout}><LogOut className="h-3.5 w-3.5" /> Log out</Btn>
        </div>
        {me && (
          <form onSubmit={saveMe} className="space-y-3.5">
            <Input label="Full name" required minLength={2} value={myForm.fullName} onChange={(e) => setMyForm((p) => ({ ...p, fullName: e.target.value }))} />
            <Input label="Email (used to log in)" type="email" required value={myForm.email} onChange={(e) => setMyForm((p) => ({ ...p, email: e.target.value }))} />
            <Input label="Phone" type="tel" required minLength={6} value={myForm.phone} onChange={(e) => setMyForm((p) => ({ ...p, phone: e.target.value }))} />
            <Btn type="submit" disabled={busy === "me"}>{busy === "me" ? "Saving…" : "Save my details"}</Btn>
          </form>
        )}

        <form onSubmit={changePassword} className="space-y-3.5 border-t border-stone-100 pt-4">
          <p className="flex items-center gap-1.5 text-sm font-bold text-stone-900"><KeyRound className="h-4 w-4 text-[#6b0f2b]" /> Change my password</p>
          <Input label="Current password" type="password" autoComplete="current-password" required value={pwd.currentPassword} onChange={(e) => setPwd((p) => ({ ...p, currentPassword: e.target.value }))} />
          <Input label="New password (at least 8 characters)" type="password" autoComplete="new-password" required minLength={8} value={pwd.newPassword} onChange={(e) => setPwd((p) => ({ ...p, newPassword: e.target.value }))} />
          <Input label="New password again" type="password" autoComplete="new-password" required minLength={8} value={pwd.confirm} onChange={(e) => setPwd((p) => ({ ...p, confirm: e.target.value }))} />
          <Btn type="submit" disabled={busy === "pwd"}>{busy === "pwd" ? "Changing…" : "Change password"}</Btn>
        </form>

        {mySessions.list.length > 0 && (
          <div className="space-y-1.5 border-t border-stone-100 pt-4">
            <p className="text-sm font-bold text-stone-900">Where I&apos;m signed in</p>
            <ul className="text-xs text-stone-600">
              {mySessions.list.map((s) => (
                <li key={s.id} className="flex justify-between gap-3 py-1">
                  <span>{deviceName(s.userAgent)}{s.id === mySessions.current ? " (this tab)" : ""}</span>
                  <span className="text-stone-500">since {fmt(s.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="text-base font-bold text-stone-900">Admin team ({admins.length})</h2>
          <p className="mt-0.5 text-xs text-stone-500">
            {canManage
              ? "You are the owner: you can add admins, suspend them, reset their passwords and sign them out."
              : "Only the owner can add or change admin accounts."}
          </p>
        </div>
        <ul className="divide-y divide-stone-100">
          {admins.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-stone-900">
                  {a.fullName}
                  {a.id === me?.id && <span className="ml-1.5 rounded bg-[#6b0f2b]/10 px-1.5 py-0.5 text-[10px] text-[#6b0f2b]">You</span>}
                  {a.isOwner && <span className="ml-1.5 rounded bg-[#c8963e]/15 px-1.5 py-0.5 text-[10px] text-[#8a6420]">Owner</span>}
                  {a.status === "SUSPENDED" && <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] text-red-700">Suspended</span>}
                </p>
                <p className="text-xs text-stone-500">{a.email} · {a.phone} · {a._count.sessions} device{a._count.sessions === 1 ? "" : "s"} signed in</p>
              </div>
              {canManage && a.id !== me?.id && (
                <div className="flex flex-wrap gap-1.5">
                  {!a.isOwner && (
                    <Btn size="sm" variant="ghost" disabled={busy === `adm:${a.id}`}
                      onClick={() => a.status === "ACTIVE"
                        ? manage(a, { status: "SUSPENDED" }, "Admin suspended", `Suspend ${a.fullName}? They are signed out at once and can't log in.`)
                        : manage(a, { status: "ACTIVE" }, "Admin reactivated")}>
                      {a.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                    </Btn>
                  )}
                  <Btn size="sm" variant="ghost" onClick={() => { setResetFor(a); setResetPwd(""); }}>Reset password</Btn>
                  <Btn size="sm" variant="ghost" disabled={busy === `adm:${a.id}`} onClick={() => manage(a, { forceLogout: true }, "Signed out everywhere", `Sign ${a.fullName} out on every device?`)}>Sign out</Btn>
                </div>
              )}
            </li>
          ))}
        </ul>

        {canManage && (
          <form onSubmit={addAdmin} className="space-y-3 border-t border-stone-100 pt-4">
            <p className="flex items-center gap-1.5 text-sm font-bold text-stone-900"><Plus className="h-4 w-4 text-[#6b0f2b]" /> Add an admin</p>
            <p className="text-xs text-stone-500">Use a separate email from any artist account. Admins can see and change every artist&apos;s account.</p>
            <Input label="Full name" required minLength={2} value={newAdmin.fullName} onChange={(e) => setNewAdmin((p) => ({ ...p, fullName: e.target.value }))} />
            <Input label="Email" type="email" required value={newAdmin.email} onChange={(e) => setNewAdmin((p) => ({ ...p, email: e.target.value }))} />
            <Input label="Phone" type="tel" required minLength={6} value={newAdmin.phone} onChange={(e) => setNewAdmin((p) => ({ ...p, phone: e.target.value }))} />
            <Input label="Password (at least 8 characters)" type="text" autoComplete="off" required minLength={8} value={newAdmin.password} onChange={(e) => setNewAdmin((p) => ({ ...p, password: e.target.value }))} />
            <Btn type="submit" disabled={busy === "add"}>{busy === "add" ? "Adding…" : "Add admin"}</Btn>
          </form>
        )}
      </Card>

      {resetFor && (
        <Modal onClose={() => setResetFor(null)} label={`Reset password of ${resetFor.fullName}`}>
          <form
            className="space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              const a = resetFor;
              setResetFor(null);
              manage(a, { newPassword: resetPwd }, "Password reset. They are signed out everywhere.");
            }}
          >
            <p className="text-base font-bold text-stone-900">New password for {resetFor.fullName}</p>
            <Input label="New password (at least 8 characters)" type="text" autoComplete="off" required minLength={8} value={resetPwd} onChange={(e) => setResetPwd(e.target.value)} />
            <p className="text-xs text-stone-500">Share it with them privately. They are signed out on every device.</p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setResetFor(null)}>Cancel</Btn>
              <Btn type="submit">Reset password</Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
