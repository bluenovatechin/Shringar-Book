/**
 * Per-tab login (several accounts on one phone / one browser).
 *
 * - Every browser tab gets its own "slot" id, kept in sessionStorage (which
 *   is private to a tab).
 * - The login token for that tab is stored in localStorage under that slot,
 *   and sent as `Authorization: Bearer <token>` by `authFetch`.
 * - The server never falls back to a shared cookie, so logging in on Tab 2
 *   can never change who is logged in on Tab 1.
 *
 * Duplicated tabs: browsers copy sessionStorage when a tab is duplicated, so
 * the copy would share the slot (and later overwrite the original's login).
 * On startup we ask the other open tabs over a BroadcastChannel whether
 * someone already owns our slot. If yes, this tab moves to a fresh slot —
 * it stays logged in as the same person, but is independent from then on.
 */

const TOKEN_PREFIX = "bma_token_";
const SLOT_KEY = "bma_tab_slot";
const APP_SLOT_KEY = "bma_installed_app_slot";
const CHANNEL_NAME = "bma_tab_slots";
const STALE_AFTER_MS = 8 * 24 * 60 * 60 * 1000; // a bit longer than the 7-day session
export const UNAUTHORIZED_EVENT = "bma:unauthorized";
/** Fired when the server answers 402: the artist's plan ended or was closed. */
export const PLAN_BLOCKED_EVENT = "bma:plan-blocked";

interface StoredToken {
  token: string;
  usedAt: number;
}

let slotPromise: Promise<string> | null = null;
let currentSlot: string | null = null;
let channel: BroadcastChannel | null = null;

function isBrowser() {
  return typeof window !== "undefined";
}

function newSlotId(): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  return "t_" + rand.slice(0, 16);
}

function storageKey(slot: string) {
  return `${TOKEN_PREFIX}${slot}`;
}

function readStored(slot: string): StoredToken | null {
  try {
    const raw = localStorage.getItem(storageKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    return typeof parsed?.token === "string" ? parsed : null;
  } catch {
    return null; // old plain-string format — treated as logged out
  }
}

function writeStored(slot: string, token: string) {
  const value: StoredToken = { token, usedAt: Date.now() };
  localStorage.setItem(storageKey(slot), JSON.stringify(value));
}

/** Remove tokens of tabs that were closed long ago (or are in the old format). */
function purgeStaleTokens() {
  const now = Date.now();
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(TOKEN_PREFIX)) continue;
    const stored = readStored(key.slice(TOKEN_PREFIX.length));
    if (!stored || now - stored.usedAt > STALE_AFTER_MS) localStorage.removeItem(key);
  }
}

function listenForSlotQuestions() {
  if (channel || typeof BroadcastChannel === "undefined") return;
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (ev: MessageEvent) => {
    const msg = ev.data as { type?: string; slot?: string; nonce?: string };
    if (msg?.type === "who-owns" && msg.slot && msg.slot === currentSlot) {
      channel?.postMessage({ type: "i-own", slot: msg.slot, nonce: msg.nonce });
    }
  };
}

function isSlotOwnedByAnotherTab(slot: string): Promise<boolean> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    const nonce = newSlotId();
    const ch = new BroadcastChannel(CHANNEL_NAME);
    const done = (owned: boolean) => {
      clearTimeout(timer);
      ch.close();
      resolve(owned);
    };
    ch.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as { type?: string; slot?: string; nonce?: string };
      if (msg?.type === "i-own" && msg.slot === slot && msg.nonce === nonce) done(true);
    };
    const timer = setTimeout(() => done(false), 200);
    ch.postMessage({ type: "who-owns", slot, nonce });
  });
}

/** Running as the installed app (home-screen icon) rather than a browser tab. */
function isInstalledApp(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

async function initSlot(): Promise<string> {
  purgeStaleTokens();
  // Support view opened from /admin into a new tab: bind that token to its own fresh slot.
  if (window.location.hash.startsWith("#support_token=")) {
    const token = decodeURIComponent(window.location.hash.slice("#support_token=".length));
    history.replaceState(null, "", window.location.pathname + window.location.search);
    if (token) {
      const slot = newSlotId();
      sessionStorage.setItem(SLOT_KEY, slot);
      writeStored(slot, token);
      currentSlot = slot;
      listenForSlotQuestions();
      return slot;
    }
  }
  let slot = sessionStorage.getItem(SLOT_KEY);

  // The installed app has one window, and phones wipe sessionStorage whenever
  // the app is closed — so it keeps its slot on the device instead, and stays
  // logged in between launches. Browser tabs keep one account per tab.
  if (!slot && isInstalledApp()) {
    slot = localStorage.getItem(APP_SLOT_KEY);
    if (!slot) {
      slot = newSlotId();
      localStorage.setItem(APP_SLOT_KEY, slot);
    }
    sessionStorage.setItem(SLOT_KEY, slot);
    currentSlot = slot;
    listenForSlotQuestions();
    return slot;
  }

  if (slot && (await isSlotOwnedByAnotherTab(slot))) {
    // This tab is a duplicate. Keep the same login, but in a slot of its own.
    const inherited = readStored(slot);
    slot = newSlotId();
    if (inherited) writeStored(slot, inherited.token);
    sessionStorage.setItem(SLOT_KEY, slot);
  }

  if (!slot) {
    slot = newSlotId();
    sessionStorage.setItem(SLOT_KEY, slot);
  }

  currentSlot = slot;
  listenForSlotQuestions();
  return slot;
}

/** This tab's slot id (created on first use). */
export function getTabSlot(): Promise<string> {
  if (!isBrowser()) return Promise.resolve("ssr");
  if (!slotPromise) slotPromise = initSlot();
  return slotPromise;
}

export async function setTabToken(token: string) {
  const slot = await getTabSlot();
  writeStored(slot, token);
}

export async function clearTabToken() {
  const slot = await getTabSlot();
  localStorage.removeItem(storageKey(slot));
}

export async function hasTabToken(): Promise<boolean> {
  const slot = await getTabSlot();
  return readStored(slot) !== null;
}

/**
 * fetch() that sends this tab's login. Every authenticated call must use it.
 * On 401 the tab's token is dropped and UNAUTHORIZED_EVENT is fired so the
 * page can send the user to /login. On 402 PLAN_BLOCKED_EVENT is fired so the
 * dashboard can switch to the renewal page.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const slot = await getTabSlot();
  const stored = readStored(slot);
  const headers = new Headers(init.headers);
  if (stored) headers.set("Authorization", `Bearer ${stored.token}`);
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(input, { ...init, headers, cache: "no-store" });

  if (res.status === 401) {
    if (stored) localStorage.removeItem(storageKey(slot));
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  } else if (res.status === 402) {
    window.dispatchEvent(new Event(PLAN_BLOCKED_EVENT));
  } else if (stored && Date.now() - stored.usedAt > 60 * 60 * 1000) {
    writeStored(slot, stored.token); // refresh "last used" at most hourly
  }
  return res;
}

/** JSON helper on top of authFetch. */
export function authJson(input: string, method: string, body?: unknown): Promise<Response> {
  return authFetch(input, { method, body: body === undefined ? undefined : JSON.stringify(body) });
}
