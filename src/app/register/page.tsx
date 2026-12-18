"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthShell from "@/app/_components/AuthShell";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, CheckCircle2, XCircle, Loader2, Check } from "lucide-react";
import { setTabToken } from "@/lib/session";
import { fieldCls, labelCls, ReqStar } from "@/app/dashboard/_lib/ui";
import { useUsernameCheck } from "@/app/dashboard/_lib/useUsernameCheck";
import Honeypot from "../_components/Honeypot";
import { HONEYPOT_FIELD, honeypotValue } from "@/lib/honeypot";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    phone: "",
    city: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const uname = useUsernameCheck("", "", { publicCheck: true, fullName: form.fullName });
  // The admin can close new sign-ups; say so before anyone fills in the form.
  const [signupsClosed, setSignupsClosed] = useState(false);
  useEffect(() => {
    fetch("/api/site").then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.signupsOpen === false) setSignupsClosed(true); }).catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const hp = honeypotValue(e.currentTarget as HTMLFormElement);
    setError("");
    if (uname.check.state === "checking") {
      setError("Still checking username availability. Please wait a second.");
      return;
    }
    if (uname.check.state !== "ok") {
      setError(uname.check.state === "bad" ? uname.check.reason : "Please choose an available username.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, username: uname.value, [HONEYPOT_FIELD]: hp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setError(data.error || "Registration failed");
        return;
      }
      await setTabToken(data.token);
      router.replace("/welcome");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell variant="register">
      <div className="w-full rounded-2xl border border-[#c8963e]/30 bg-white p-5 shadow-md sm:p-8">
        <h1 className="text-center text-2xl font-bold text-stone-900">Create Artist Account</h1>
        <p className="mt-1 text-center text-sm text-stone-500">
          Start with a 30-day free trial · All features included
        </p>

        {signupsClosed && (
          <div role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            New sign-ups are closed right now. Please try again later. Already have an account? <Link href="/login" className="font-semibold underline">Log in</Link>
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Honeypot />
          <div>
            <label htmlFor="f-full-name" className={labelCls}>Full Name<ReqStar /></label>
            <input
              id="f-full-name"
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="Priya Sharma"
              className={`mt-1.5 ${fieldCls}`}
            />
          </div>
          <div>
            <label htmlFor="f-unique-username" className={labelCls}>Unique Username<ReqStar /></label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500">@</span>
              <input
                id="f-unique-username"
                type="text"
                required
                maxLength={24}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
                value={uname.value}
                onChange={(e) => {
                  uname.setValue(e.target.value);
                  setForm((f) => ({ ...f, username: e.target.value }));
                }}
                placeholder="nilam_beauty"
                aria-invalid={uname.check.state === "bad"}
                aria-describedby="reg-username-status"
                className={`${fieldCls} pl-8 pr-9`}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                {uname.check.state === "checking" && <Loader2 className="h-4 w-4 animate-spin text-stone-500" />}
                {uname.check.state === "ok" && <CheckCircle2 className="h-4 w-4 text-emerald-700" />}
                {uname.check.state === "bad" && <XCircle className="h-4 w-4 text-red-600" />}
              </span>
            </div>
            <p id="reg-username-status" aria-live="polite" className="mt-1 min-h-4 text-xs">
              {uname.check.state === "checking" && <span className="text-stone-500">Checking availability…</span>}
              {uname.check.state === "ok" && <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><Check className="h-3.5 w-3.5" aria-hidden />@{uname.value} is available</span>}
              {uname.check.state === "bad" && <span className="font-medium text-red-600">{uname.check.reason}</span>}
              {uname.check.state === "idle" && (
                <span className="text-stone-500">
                  {uname.hadInvalidChars
                    ? "Only lowercase letters, numbers, - and _ are allowed (no @ or spaces)."
                    : "Lowercase letters, numbers, - and _ only. Used for your booking link."}
                </span>
              )}
            </p>
            {uname.suggestions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-stone-500">Available suggestions:</span>
                {uname.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      uname.setValue(s);
                      setForm((f) => ({ ...f, username: s }));
                    }}
                    className="rounded-full border border-[#c8963e]/40 bg-[#fdf8f3] px-2.5 py-1 text-xs font-semibold text-[#6b0f2b] transition hover:border-[#6b0f2b] hover:bg-[#6b0f2b]/10"
                  >
                    @{s}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 min-[400px]:gap-3">
            <div>
              <label htmlFor="f-email" className={labelCls}>Email<ReqStar /></label>
              <input
              id="f-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={`mt-1.5 ${fieldCls}`}
              />
            </div>
            <div>
              <label htmlFor="f-mobile" className={labelCls}>Mobile<ReqStar /></label>
              <input
              id="f-mobile"
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className={`mt-1.5 ${fieldCls}`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="f-city" className={labelCls}>City</label>
            <input
              id="f-city"
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="Ahmedabad"
              className={`mt-1.5 ${fieldCls}`}
            />
          </div>
          <div>
            <label htmlFor="f-password" className={labelCls}>Password<ReqStar /></label>
            <div className="relative mt-1.5">
              <input
              id="f-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={`${fieldCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-700"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12 rounded-xl bg-[#6b0f2b] py-2.5 text-base font-semibold text-white transition hover:bg-[#4a081c] disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create account"}
          </button>
          <p className="text-center text-xs text-stone-500">
            By creating an account you agree to the <Link href="/terms" className="underline underline-offset-2">terms of use</Link> and <Link href="/privacy" className="underline underline-offset-2">privacy policy</Link>.
          </p>
        </form>

        <p className="mt-6 text-center text-sm text-stone-600">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#6b0f2b] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
