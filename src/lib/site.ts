/**
 * Public facts about the service, used by the home page, legal pages, sitemap and emails.
 * Contact and legal details come from environment variables so they can be set on
 * Vercel without a code change. Pages leave a line out when its value isn't set.
 */
export const SITE = {
  name: "Shringar Book",
  /** e.g. https://shringarbook.com — used for canonical links, the sitemap and email links. */
  url: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
  /** Where people write for help, privacy requests and complaints. */
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "",
  /** The business that runs the service, as it should appear in the privacy policy and terms. */
  legalName: process.env.NEXT_PUBLIC_LEGAL_NAME || "",
  /** Date the privacy policy and terms were last changed. Update it whenever their text changes. */
  legalUpdated: "17 December 2026",
} as const;

/** "Shringar Book (operated by X)" when the operator is set, else just the name. */
export const operatorLine = SITE.legalName ? `${SITE.name}, operated by ${SITE.legalName}` : SITE.name;
