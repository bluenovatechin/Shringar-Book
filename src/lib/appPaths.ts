/**
 * Clean addresses for the single-page screens: /dashboard/clients, /admin/artists.
 * The screen changes without a page load (history.pushState); refresh and shared
 * links open the same screen because the [[...section]] route serves every one.
 */

export const DASHBOARD_SECTIONS = ["home", "calendar", "clients", "more", "services", "collaborations", "profile", "errors"] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];
const DASHBOARD_SLUG: Record<DashboardSection, string> = {
  home: "", calendar: "calendar", clients: "clients", more: "more",
  services: "services", collaborations: "helpers", profile: "profile", errors: "errors",
};

export const ADMIN_TABS = ["overview", "artists", "clients", "bookings", "activity", "errors", "settings", "account"] as const;
export type AdminTabKey = (typeof ADMIN_TABS)[number];
const ADMIN_SLUG: Record<AdminTabKey, string> = {
  overview: "", artists: "artists", clients: "clients", bookings: "bookings",
  activity: "activity", errors: "errors", settings: "settings", account: "account",
};

export const dashboardPath = (s: DashboardSection) => (DASHBOARD_SLUG[s] ? `/dashboard/${DASHBOARD_SLUG[s]}` : "/dashboard");
export const adminPath = (t: AdminTabKey) => (ADMIN_SLUG[t] ? `/admin/${ADMIN_SLUG[t]}` : "/admin");

function fromPath<K extends string>(pathname: string, base: string, slugs: Record<K, string>, fallback: K): { key: K; known: boolean } {
  const rest = pathname.replace(/\/+$/, "").slice(base.length).replace(/^\//, "");
  const match = (Object.keys(slugs) as K[]).find((k) => slugs[k] === rest);
  return match ? { key: match, known: true } : { key: fallback, known: false };
}

/** The section for this address; unknown addresses fall back to Home. Old #hash links still work. */
export function dashboardSectionFromUrl(loc: { pathname: string; hash: string }): { section: DashboardSection; known: boolean } {
  const legacy = loc.hash.slice(1);
  if ((DASHBOARD_SECTIONS as readonly string[]).includes(legacy)) return { section: legacy as DashboardSection, known: false };
  const r = fromPath(loc.pathname, "/dashboard", DASHBOARD_SLUG, "home");
  return { section: r.key, known: r.known };
}

export function adminTabFromUrl(loc: { pathname: string; hash: string }): { tab: AdminTabKey; known: boolean } {
  const legacy = loc.hash.slice(1);
  if ((ADMIN_TABS as readonly string[]).includes(legacy)) return { tab: legacy as AdminTabKey, known: false };
  const r = fromPath(loc.pathname, "/admin", ADMIN_SLUG, "overview");
  return { tab: r.key, known: r.known };
}
