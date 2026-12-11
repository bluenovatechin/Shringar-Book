"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Eye, EyeOff } from "lucide-react";
import { getOrCreateTabSlot, setSlotToken } from "@/lib/session";

export default function RegisterPage() {
  const router = useRouter();
  const [slot, setSlot] = useState<string | null>(null);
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

  useEffect(() => { setSlot(getOrCreateTabSlot()); }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, slot: slot ?? "default" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      if (slot && data.token) {
        setSlotToken(slot, data.token);
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-shringar-pattern px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-[#c8963e]/30 bg-white/80 backdrop-blur-md p-8 shadow-md">
        <Link href="/" className="flex items-center justify-center gap-2 text-xl font-bold text-[#6b0f2b]">
          <Sparkles className="h-5 w-5" />
          <span>Shringar Book</span>
        </Link>
        <h1 className="mt-6 text-center text-2xl font-bold text-stone-900">Create Artist Account</h1>
        <p className="mt-1 text-center text-sm text-stone-500">
          Free forever for independent makeup artists
        </p>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-stone-700">Full Name</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="Priya Sharma"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#6b0f2b]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">Unique Username</label>
            <input
              type="text"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
              placeholder="priyamakeup"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#6b0f2b]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-stone-700">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">Mobile</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#6b0f2b]"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              placeholder="Ahmedabad"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#6b0f2b]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700">Password</label>
            <div className="relative mt-1">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-[#6b0f2b]"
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
            className="w-full rounded-xl bg-[#6b0f2b] py-2.5 text-sm font-semibold text-white hover:bg-[#4a081c] disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Register Free"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-stone-600">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#6b0f2b] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
