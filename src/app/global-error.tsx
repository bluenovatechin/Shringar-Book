"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/reportError";

/** Last-resort screen if the whole app fails to render. The error is reported. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { reportClientError(error, "App crashed"); }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui, sans-serif", background: "#fdf8f3", color: "#2a181d" }}>
        <div style={{ maxWidth: 340, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ margin: "0 0 20px", color: "#6b5b5f" }}>It has been reported automatically. Please try again.</p>
          <button onClick={() => retry()} style={{ minHeight: 48, padding: "0 24px", border: 0, borderRadius: 12, background: "#6b0f2b", color: "#fff", fontWeight: 600, fontSize: 16 }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
