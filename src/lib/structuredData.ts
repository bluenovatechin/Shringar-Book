/**
 * schema.org data that search engines and AI answer engines read to understand
 * who runs the site and what each page is. Only facts the pages themselves show.
 */
import { SITE, absUrl } from "./site";

type Json = Record<string, unknown>;

export const ORG_ID = `${SITE.url}/#organization`;
export const WEBSITE_ID = `${SITE.url}/#website`;

export function organization(): Json {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: SITE.name,
    ...(SITE.legalName ? { legalName: SITE.legalName } : {}),
    url: SITE.url,
    logo: { "@type": "ImageObject", url: absUrl("/icons/icon-512.png"), width: 512, height: 512 },
    description: SITE.tagline,
    areaServed: { "@type": "Country", name: "India" },
    ...(SITE.supportEmail ? { contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: SITE.supportEmail } } : {}),
    ...(SITE.sameAs.length ? { sameAs: SITE.sameAs } : {}),
  };
}

export function website(): Json {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE.url,
    name: SITE.name,
    alternateName: ["ShringarBook", "Shringar Book CRM"],
    inLanguage: "en-IN",
    publisher: { "@id": ORG_ID },
    // The artist search reads ?q= from the address (app/artists/MarketplaceClient.tsx).
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE.url}/artists?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

/** The artist app itself: a web app that runs in the browser and installs on phones. */
export function webApplication(): Json {
  return {
    "@type": "WebApplication",
    "@id": `${SITE.url}/#app`,
    name: SITE.name,
    url: SITE.url,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any (web browser; installs on Android, iPhone and computers)",
    description:
      "Booking and business app for makeup and mehndi artists in India: a booking form link for clients, one calendar for every event day, helpers and side artists for big functions, bills with UPI details shared on WhatsApp, payments, expenses and profit reports.",
    audience: { "@type": "BusinessAudience", audienceType: "Makeup artists and mehndi artists" },
    inLanguage: "en-IN",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
      description: "30-day free trial with every feature. After that, a paid plan for 1 month, 3 months or 1 year.",
      url: absUrl("/register"),
    },
    publisher: { "@id": ORG_ID },
  };
}

/** An information page with the date it last changed (shown on the page too). */
export function webPage({ path, name, description, dateModified }: { path: string; name: string; description: string; dateModified: string }): Json {
  return {
    "@type": "WebPage",
    "@id": absUrl(path),
    url: absUrl(path),
    name,
    description,
    inLanguage: "en-IN",
    dateModified,
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORG_ID },
  };
}

export function breadcrumbs(items: { name: string; path: string }[]): Json {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absUrl(it.path) })),
  };
}

export function faqPage(items: { q: string; a: string }[], path: string): Json {
  return {
    "@type": "FAQPage",
    "@id": `${absUrl(path)}#faq`,
    mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

/** One <script type="application/ld+json"> body with several linked items. */
export function graph(...items: Json[]): string {
  // "<" is escaped so text from the database can never close the script tag.
  return JSON.stringify({ "@context": "https://schema.org", "@graph": items }).replace(/</g, "\\u003c");
}
