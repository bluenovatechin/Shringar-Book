"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Eye, EyeOff } from "lucide-react";
import { setTabToken } from "@/lib/session";
import { fieldCls, labelCls } from "@/app/dashboard/_lib/ui";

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
  // The admin can close new sign-ups; say so before anyone fills in the form.
  const [signupsClosed, setSignupsClosed] = useState(false);
  useEffect(() => {
    fetch("/api/site").then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.signupsOpen === false) setSignupsClosed(true); }).catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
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
    <div className="flex min-h-screen items-center justify-center bg-shringar-pattern px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#c8963e]/30 bg-white/90 p-5 shadow-md backdrop-blur-md sm:p-8">
        <Link href="/" className="flex items-center justify-center gap-2 text-xl font-bold text-[#6b0f2b]">
          <Sparkles className="h-5 w-5" />
          <span>Shringar Book</span>
        </Link>
        <h1 className="mt-6 text-center text-2xl font-bold text-stone-900">Create Artist Account</h1>
        <p className="mt-1 text-center text-sm text-stone-500">
          Free forever for independent makeup artists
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
          <div>
            <label htmlFor="f-full-name" className={labelCls}>Full Name</label>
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
            <label htmlFor="f-unique-username" className={labelCls}>Unique Username</label>
            <input
              id="f-unique-username"
              type="text"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
              placeholder="priyamakeup"
              className={`mt-1.5 ${fieldCls}`}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 min-[400px]:gap-3">
            <div>
              <label htmlFor="f-email" className={labelCls}>Email</label>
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
              <label htmlFor="f-mobile" className={labelCls}>Mobile</label>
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
            <label htmlFor="f-password" className={labelCls}>Password</label>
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
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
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
            {loading ? "Creating account..." : "Create free account"}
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
    </div>
  );
}
