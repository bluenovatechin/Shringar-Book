/**
 * Multi-account session helper.
 *
 * Problem: HTTP-only cookies are shared across all tabs in one browser, so only
 * one account can be "logged in" at a time. Artists need to open multiple tabs
 * (e.g. main account + helper account) simultaneously to test or manage both.
 *
 * Solution: When a URL contains ?account=<slot> (slot = "a", "b", "c"…), the
 * dashboard reads an override token from localStorage["bma_token_<slot>"] and
 * sends it as the Authorization header instead of relying on the cookie.
 * The API routes check the Authorization header first, then fall back to the cookie.
 *
 * Usage:
 *   /dashboard               → uses the shared cookie (default, production use)
 *   /dashboard?account=a     → uses localStorage["bma_token_a"]
 *   /dashboard?account=b     → uses localStorage["bma_token_b"]
 *
 * Login page: when ?account=<slot> is in the URL, login stores the token in
 * localStorage["bma_token_<slot>"] instead of (or in addition to) setting the cookie.
 *
 * To open a second account: open a new tab, navigate to /login?account=b, log in.
 * Then navigate to /dashboard?account=b. The two tabs are now isolated.
 */

export const SLOT_PARAM = "account";
export const TOKEN_PREFIX = "bma_token_";

/** Returns the localStorage key for a given slot ("a", "b", …) */
export function slotKey(slot: string) {
  return `${TOKEN_PREFIX}${slot}`;
}

/** Reads the per-slot token from localStorage (browser only) */
export function getSlotToken(slot: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(slotKey(slot));
}

/** Stores a token for a slot */
export function setSlotToken(slot: string, token: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(slotKey(slot), token);
}

/** Removes a slot's token (logout for that slot) */
export function clearSlotToken(slot: string) {
  if (typeof window === "undefined") return;
  localStorage.removeItem(slotKey(slot));
}

/** Builds a fetch options object that includes the slot token as Authorization header */
export function slotFetchOptions(slot: string | null): RequestInit {
  if (!slot) return {};
  const token = getSlotToken(slot);
  if (!token) return {};
  return { headers: { Authorization: `Bearer ${token}` } };
}

/** Merges slot auth headers into an existing options object */
export function withSlotAuth(slot: string | null, options: RequestInit = {}): RequestInit {
  if (!slot) return options;
  const token = getSlotToken(slot);
  if (!token) return options;
  return {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
  };
}
