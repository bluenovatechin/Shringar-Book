/**
 * Send a browser error to the built-in error log (/api/errors).
 * At most 5 reports per page load, each distinct message once. Never throws.
 */
const sent = new Set<string>();
const MAX_PER_PAGE = 5;

export function reportClientError(error: unknown, where?: string) {
  try {
    if (typeof window === "undefined") return;
    const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : JSON.stringify(error));
    const message = (where ? `${where}: ` : "") + (e.message || "Unknown error");
    if (sent.has(message) || sent.size >= MAX_PER_PAGE) return;
    sent.add(message);
    const slot = sessionStorage.getItem("bma_tab_slot");
    let token: string | undefined;
    try { token = slot ? JSON.parse(localStorage.getItem(`bma_token_${slot}`) ?? "null")?.token : undefined; } catch { token = undefined; }
    void fetch("/api/errors", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ message: message.slice(0, 1000), stack: e.stack?.slice(0, 6000) ?? null, path: location.pathname }),
    }).catch(() => {});
  } catch {
    /* reporting must never break the page */
  }
}
