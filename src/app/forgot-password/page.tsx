"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { fieldCls, labelCls } from "@/app/dashboard/_lib/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send reset link");
        return;
      }
      setMessage(data.message);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-shringar-pattern px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#c8963e]/30 bg-white/90 p-5 shadow-md backdrop-blur-md sm:p-8">
        <Link href="/" className="flex items-center justify-center gap-2 text-xl font-bold text-[#6b0f2b]">
          <Sparkles className="h-5 w-5 text-[#c8963e]" />
          <span>Shringar Book</span>
        </Link>
        <h1 className="mt-6 text-center text-2xl font-bold text-stone-900">Forgot Password</h1>
        <p className="mt-1 text-center text-sm text-stone-500">
          Enter your registered email to receive a password reset link.
        </p>

        {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {message && (
          <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="f-email-address" className={labelCls}>Email Address</label>
            <input
              id="f-email-address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={`mt-1.5 ${fieldCls}`}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12 rounded-xl bg-[#6b0f2b] py-2.5 text-base font-semibold text-white transition hover:bg-[#4a081c] disabled:opacity-50"
          >
            {loading ? "Sending..." : "Send Reset Link"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-stone-600">
          Remembered your password?{" "}
          <Link href="/login" className="font-semibold text-[#6b0f2b] hover:underline">
            Back to Login
          </Link>
        </p>
      </div>
    </div>
  );
}
