/**
 * Per-tab session isolation.
 *
 * Problem: HttpOnly cookies are shared across every tab on the same origin.
 * When Tab 2 logs in, it overwrites the cookie and Tab 1 silently switches
 * to that account on the next request.
 *
 * Solution: Each browser tab is assigned a unique slot ID stored in
 * sessionStorage (which is isolated per tab, unlike localStorage).
 * On login, the JWT is stored in localStorage keyed by that slot ID.
 * Every API request sends the token as "Authorization: Bearer <token>"
 * instead of relying on the shared cookie.
 *
 * The cookie is still set by the server for backward-compat, but client-side
 * code always prefers the tab-local token when one exists.
 *
 * Flow:
 *   1. Tab opens /dashboard → getOrCreateTabSlot() returns e.g. "t_a3f9"
 *   2. Tab checks localStorage["bma_token_t_a3f9"] → empty on first load
 *   3. No token → redirects to /login
 *   4. Login stores token in localStorage["bma_token_t_a3f9"]
 *   5. All fetch calls include Authorization: Bearer <token>
 *   6. Second tab gets its own slot "t_b7c2" → independent session
 */

export const TOKEN_PREFIX = "bma_token_";
export const SLOT_SESSION_KEY = "bma_tab_slot";
export const SLOT_PARAM = "account"; // kept for URL-based override if needed

/** Generate a short random ID */
function randomId() {
  return "t_" + Math.random().toString(36).slice(2, 8);
}

/**
 * Returns this tab's slot ID, creating one if this tab doesn't have one yet.
 * Uses sessionStorage so each browser tab gets its own independent slot.
 */
export function getOrCreateTabSlot(): string {
  if (typeof window === "undefined") return "ssr";
  let slot = sessionStorage.getItem(SLOT_SESSION_KEY);
  if (!slot) {
    slot = randomId();
    sessionStorage.setItem(SLOT_SESSION_KEY, slot);
  }
  return slot;
}

/** Returns the localStorage key for a slot */
export function slotKey(slot: string) {
  return `${TOKEN_PREFIX}${slot}`;
}

/** Read token for this slot from localStorage */
export function getSlotToken(slot: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(slotKey(slot));
}

/** Store token for this slot */
export function setSlotToken(slot: string, token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(slotKey(slot), token);
}

/** Remove token for this slot (logout) */
export function clearSlotToken(slot: string) {
  if (typeof window === "undefined") return;
  localStorage.removeItem(slotKey(slot));
}

/** Build fetch options with Authorization header for a slot */
export function withSlotAuth(slot: string | null, options: RequestInit = {}): RequestInit {
  if (!slot || slot === "ssr") return options;
  const token = getSlotToken(slot);
  if (!token) return options;
  return {
    ...options,
    headers: { ...(options.headers ?? {}), Authorization: `Bearer ${token}` },
  };
}
