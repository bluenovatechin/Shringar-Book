/**
 * Cookie / analytics consent. The site itself sets no cookies (the login token is kept
 * in local storage and is strictly necessary). Google Analytics 4 is the only optional
 * tracker, and it is loaded only after the visitor says yes. See components/ConsentManager.
 */
export type ConsentChoice = "granted" | "denied";

export const CONSENT_KEY = "sb_analytics_consent";
/** Fired by the footer's "Cookie settings" link to show the choice again. */
export const OPEN_CONSENT_EVENT = "sb:open-consent";
/** Ask again after a year, as the guidance on consent suggests. */
const MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

/** GA4 measurement ID (G-XXXXXXX). Without it there is no analytics and no banner. */
export const GA_ID = (process.env.NEXT_PUBLIC_GA_ID || "").trim();

/** Analytics never runs on private screens, so no client or booking data can reach it. */
export function isPrivatePath(pathname: string): boolean {
  return /^\/(dashboard|admin|welcome|reset-password)(\/|$)/.test(pathname);
}

export function readConsent(): ConsentChoice | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const { choice, at } = JSON.parse(raw) as { choice: ConsentChoice; at: number };
    if (choice !== "granted" && choice !== "denied") return null;
    if (Date.now() - at > MAX_AGE_MS) return null;
    return choice;
  } catch {
    return null;
  }
}

export function saveConsent(choice: ConsentChoice) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, at: Date.now() }));
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
}
