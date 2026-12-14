"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/reportError";

/** Shown instead of a blank page when a screen crashes. The error is reported. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { reportClientError(error, "Screen crashed"); }, [error]);
  return (
    <div className="flex min-h-[70dvh] items-center justify-center px-6">
      <div className="max-w-sm space-y-3 text-center">
        <p className="text-lg font-bold text-stone-900">Something went wrong</p>
        <p className="text-sm text-stone-500">This screen had a problem. It has been reported automatically. Please try again.</p>
        <div className="flex justify-center gap-2">
          <button onClick={() => retry()} className="min-h-11 rounded-xl bg-[#6b0f2b] px-5 text-sm font-semibold text-white">Try again</button>
          <button onClick={() => location.reload()} className="min-h-11 rounded-xl border border-stone-200 bg-white px-5 text-sm font-semibold text-stone-700">Reload page</button>
        </div>
      </div>
    </div>
  );
}
