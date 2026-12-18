/**
 * Public facts about the service, used by the home page, legal pages, sitemap and emails.
 * Contact and legal details come from environment variables so they can be set on
 * Vercel without a code change. Pages leave a line out when its value isn't set.
 */

/** The live domain. Canonical links, the sitemap, share previews and emails point here. */
export const PRODUCTION_URL = "https://shringarbook.com";

/**
 * Where this copy of the site lives. NEXT_PUBLIC_APP_URL wins when set; otherwise a
 * production build uses the live domain (so a missing variable never puts localhost
 * into search results or emails) and local development uses localhost.
 */
function siteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? PRODUCTION_URL : "http://localhost:3000";
}

/**
 * Only the real production site may appear in search results. Vercel preview and
 * development deployments set VERCEL_ENV to something else and are kept out.
 */
export const IS_INDEXABLE = process.env.NODE_ENV === "production" && (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production");

export const SITE = {
  name: "Shringar Book",
  url: siteUrl(),
  /** One line that says what it is, used in descriptions and structured data. */
  tagline: "Bookings, helpers and bills for makeup and mehndi artists",
  /** Where people write for help, privacy requests and complaints. */
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "",
  /** The business that runs the service, as it should appear in the privacy policy and terms. */
  legalName: process.env.NEXT_PUBLIC_LEGAL_NAME || "",
  /** Links to the official social profiles, comma separated (used in structured data). */
  sameAs: (process.env.NEXT_PUBLIC_SOCIAL_LINKS || "").split(",").map((s) => s.trim()).filter((s) => /^https:\/\//.test(s)),
  /** Date the privacy policy and terms were last changed. Update it whenever their text changes. */
  legalUpdated: "18 December 2026",
  /** The same date for search engines (YYYY-MM-DD). Change both together. */
  legalUpdatedIso: "2026-12-18",
  /** Last time the help guides and FAQ answers changed (YYYY-MM-DD). */
  helpUpdatedIso: "2026-12-18",
} as const;

/** "Shringar Book (operated by X)" when the operator is set, else just the name. */
export const operatorLine = SITE.legalName ? `${SITE.name}, operated by ${SITE.legalName}` : SITE.name;

/** Absolute link on the site, e.g. absUrl("/artists") → https://shringarbook.com/artists */
export const absUrl = (path: string) => `${SITE.url}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * The address to put in links people share (booking form, login): always the live domain
 * in a deployed build, so links never point at a preview or *.vercel.app copy. Local
 * development uses the address in the browser.
 */
export function publicOrigin(): string {
  if (process.env.NODE_ENV === "production") return SITE.url;
  return typeof window !== "undefined" ? window.location.origin : SITE.url;
}
