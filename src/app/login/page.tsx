"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Sparkles, Eye, EyeOff, Users } from "lucide-react";
import { setSlotToken, SLOT_PARAM } from "@/lib/session";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const slot = searchParams.get(SLOT_PARAM); // e.g. "a", "b", "c"

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, slot: slot ?? undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }

      // If a slot was requested, store the token in localStorage for tab isolation
      if (slot && data.token) {
        setSlotToken(slot, data.token);
        router.push(`/dashboard?${SLOT_PARAM}=${slot}`);
      } else {
        router.push("/dashboard");
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-shringar-pattern px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#c8963e]/30 bg-white/80 backdrop-blur-md p-8 shadow-md">
        <Link href="/" className="flex items-center justify-center gap-2 text-xl font-bold text-[#6b0f2b]">
          <Sparkles className="h-5 w-5" />
          <span>Shringar Book</span>
        </Link>

        <h1 className="mt-6 text-center text-2xl font-bold text-stone-900">Artist Login</h1>
        <p className="mt-1 text-center text-sm text-stone-500">
          Access your CRM, bookings, and calendar
        </p>

        {/* Multi-account slot indicator */}
        {slot && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-indigo-50 border border-indigo-100 px-4 py-2.5">
            <Users className="h-4 w-4 text-indigo-600 flex-shrink-0" />
            <div>
              <p className="text-xs font-semibold text-indigo-800">
                Tab Account Slot &ldquo;{slot.toUpperCase()}&rdquo;
              </p>
              <p className="text-xs text-indigo-500">
                This account will only be active in this browser tab.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-100 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700">Email or Mobile Number</label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or 9876543210"
              className="mt-1 w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#6b0f2b] focus:ring-2 focus:ring-[#6b0f2b]/10"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-stone-700">Password</label>
              <Link href="/forgot-password" className="text-xs font-medium text-[#6b0f2b] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative mt-1">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-[#6b0f2b] focus:ring-2 focus:ring-[#6b0f2b]/10"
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
            className="w-full rounded-xl bg-[#6b0f2b] py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c] disabled:opacity-50 transition"
          >
            {loading ? "Signing in..." : slot ? `Sign In as Tab ${slot.toUpperCase()}` : "Sign In"}
          </button>
        </form>

        {/* Multi-account helper */}
        {!slot && (
          <div className="mt-5 rounded-xl bg-stone-50 border border-stone-200 p-3">
            <p className="text-xs font-semibold text-stone-600 mb-1.5">Testing with multiple accounts?</p>
            <p className="text-xs text-stone-400 mb-2">
              Open a new tab and add <code className="rounded bg-stone-200 px-1 font-mono">?account=b</code> to test a second account without logging out.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["b", "c", "d"].map((s) => (
                <a
                  key={s}
                  href={`/login?account=${s}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-600 hover:border-[#c8963e]/50 hover:text-[#6b0f2b] transition"
                >
                  Open Tab {s.toUpperCase()}
                </a>
              ))}
            </div>
          </div>
        )}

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
