"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { setTabToken } from "@/lib/session";

/**
 * Landing page for a support view. The admin panel opens this in a new tab with
 * the read-only token in the URL hash (never sent to the server or kept in history),
 * stores it as this tab's login, and moves on to the artist's dashboard.
 */
export default function SupportViewLanding() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    window.history.replaceState(null, "", window.location.pathname);
    if (!token) {
      // Set from a timer callback, not synchronously in the effect body.
      const id = window.setTimeout(() => setError("This support link is missing its key. Open it again from the admin panel."), 0);
      return () => window.clearTimeout(id);
    }
    void setTabToken(token).then(() => router.replace("/dashboard"));
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-shringar-pattern px-4 text-sm text-stone-600">
      {error || "Opening support view…"}
    </div>
  );
}
