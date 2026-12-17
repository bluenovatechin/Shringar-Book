"use client";

import { useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Eye, EyeOff } from "lucide-react";
import { setTabToken } from "@/lib/session";
import { fieldCls, labelCls } from "@/app/dashboard/_lib/ui";

function LoginForm() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    submittingRef.current = true;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        setError(data.error || "Login failed");
        return;
      }
      // Logs in THIS tab only. Other tabs keep their own accounts.
      await setTabToken(data.token);
      router.replace(data.user?.role === "ADMIN" && !data.user?.username ? "/admin" : "/dashboard");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-shringar-pattern px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#c8963e]/30 bg-white/90 p-5 shadow-md backdrop-blur-md sm:p-8">
        <Link href="/" className="flex items-center justify-center gap-2 text-xl font-bold text-[#6b0f2b]">
          <Sparkles className="h-5 w-5" />
          <span>Shringar Book</span>
        </Link>

        <h1 className="mt-6 text-center text-2xl font-bold text-stone-900">Artist Login</h1>
        <p className="mt-1 text-center text-sm text-stone-500">
          Access your CRM, bookings, and calendar
        </p>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="f-email-or-mobile-number" className={labelCls}>Email or Mobile Number</label>
            <input
              id="f-email-or-mobile-number"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or 9876543210"
              className={`mt-1.5 ${fieldCls}`}
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="f-password" className={labelCls}>Password</label>
              <Link href="/forgot-password" className="text-xs font-medium text-[#6b0f2b] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative mt-1.5">
              <input
              id="f-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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
            className="w-full min-h-12 rounded-xl bg-[#6b0f2b] py-2.5 text-base font-semibold text-white hover:bg-[#4a081c] disabled:opacity-50 transition"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-stone-600">
          New to Book My Artist?{" "}
          <Link href="/register" className="font-semibold text-[#6b0f2b] hover:underline">
            Create free account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-shringar-pattern">
        <Sparkles className="h-8 w-8 text-[#c8963e] animate-pulse" />
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}
