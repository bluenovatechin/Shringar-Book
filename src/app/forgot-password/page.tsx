"use client";

import { useState } from "react";
import Link from "next/link";
import AuthShell from "@/app/_components/AuthShell";
import { fieldCls, labelCls, ReqStar } from "@/app/dashboard/_lib/ui";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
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
        body: JSON.stringify({ identifier: identifier.trim() }),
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
    <AuthShell variant="recover">
      <div className="w-full rounded-2xl border border-[#c8963e]/30 bg-white p-5 shadow-md sm:p-8">
        <h1 className="text-center text-2xl font-bold text-stone-900">Forgot Password or Username</h1>
        <p className="mt-1 text-center text-sm text-stone-500">
          Enter your email, mobile number, or username. We&apos;ll send your username reminder and password reset link to your registered email.
        </p>

        {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}
        {message && (
          <div className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="f-recovery-id" className={labelCls}>Email, Mobile Number, or Username<ReqStar /></label>
            <input
              id="f-recovery-id"
              type="text"
              required
              autoCapitalize="none"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com, 9876543210, or @username"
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
    </AuthShell>
  );
}
