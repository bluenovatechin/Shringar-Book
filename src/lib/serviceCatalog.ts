export interface CatalogServiceItem {
  name: string;
  defaultPrice: number;
  unit: string;
}

export interface CatalogCategory {
  category: string;
  items: CatalogServiceItem[];
}

export const INDIAN_WEDDING_SERVICE_CATALOG: CatalogCategory[] = [
  {
    category: "Bridal Makeup",
    items: [
      { name: "HD Bridal Makeup", defaultPrice: 15000, unit: "per person" },
      { name: "Airbrush Bridal Makeup", defaultPrice: 22000, unit: "per person" },
      { name: "Royal / Traditional Bridal Makeup", defaultPrice: 18000, unit: "per person" },
      { name: "Engagement / Roka Makeup", defaultPrice: 10000, unit: "per person" },
      { name: "Reception Makeup", defaultPrice: 12000, unit: "per person" },
      { name: "Haldi / Sangeet Look", defaultPrice: 8000, unit: "per person" },
    ],
  },
  {
    category: "Sider / Party Makeup",
    items: [
      { name: "Sider HD Makeup", defaultPrice: 3500, unit: "per person" },
      { name: "Sider Basic / Party Makeup", defaultPrice: 2000, unit: "per person" },
      { name: "Groom Makeup & Touch-up", defaultPrice: 3000, unit: "per person" },
    ],
  },
  {
    category: "Hairstyling & Draping",
    items: [
      { name: "Bridal Hairstyle", defaultPrice: 3000, unit: "per person" },
      { name: "Sider / Party Hairstyle", defaultPrice: 1000, unit: "per person" },
      { name: "Saree / Lehenga / Dupatta Draping", defaultPrice: 800, unit: "per person" },
      { name: "Floral Bun / Gajra Styling", defaultPrice: 1200, unit: "per person" },
    ],
  },
  {
    category: "Mehndi (Henna)",
    items: [
      { name: "One-Side Hand Mehndi", defaultPrice: 500, unit: "per hand" },
      { name: "Both Hands Mehndi", defaultPrice: 1000, unit: "per person" },
      { name: "Front & Back Hand Mehndi", defaultPrice: 1500, unit: "per person" },
      { name: "Bridal 2-Figure Mehndi", defaultPrice: 3500, unit: "per person" },
      { name: "Bridal 4-Figure Mehndi", defaultPrice: 5500, unit: "per person" },
      { name: "Full Hand & Feet Bridal Mehndi", defaultPrice: 7500, unit: "per person" },
    ],
  },
  {
    category: "Nail & Beauty Add-ons",
    items: [
      { name: "Gel Nail Extensions", defaultPrice: 1500, unit: "per person" },
      { name: "False Lashes & Lens Fitting", defaultPrice: 500, unit: "per person" },
    ],
  },
];

/**
 * Given a service name, returns the catalog category it belongs to.
 * Falls back to "Other Services" for custom services not in the catalog.
 */
export function getCatalogCategory(serviceName: string): string {
  const lower = serviceName.toLowerCase().trim();
  for (const cat of INDIAN_WEDDING_SERVICE_CATALOG) {
    for (const item of cat.items) {
      if (item.name.toLowerCase() === lower) return cat.category;
    }
  }
  // Fuzzy fallback for custom services
  if (lower.includes("bridal") || lower.includes("airbrush") || lower.includes("reception") || lower.includes("engagement") || lower.includes("roka")) return "Bridal Makeup";
  if (lower.includes("sider") || lower.includes("party makeup") || lower.includes("groom")) return "Sider / Party Makeup";
  if (lower.includes("hair") || lower.includes("draping") || lower.includes("dupatta") || lower.includes("lehenga") || lower.includes("saree") || lower.includes("bun") || lower.includes("gajra")) return "Hairstyling & Draping";
  if (lower.includes("mehndi") || lower.includes("henna") || lower.includes("mehendi")) return "Mehndi (Henna)";
  if (lower.includes("nail") || lower.includes("lash") || lower.includes("lens") || lower.includes("gel")) return "Nail & Beauty Add-ons";
  return "Other Services";
}

/** Canonical display order for categories on the public profile */
export const CATEGORY_ORDER = [
  "Bridal Makeup",
  "Sider / Party Makeup",
  "Hairstyling & Draping",
  "Mehndi (Henna)",
  "Nail & Beauty Add-ons",
  "Other Services",
];

export const OCCASION_OPTIONS = [
  "Wedding / Shaadi",
  "Engagement / Roka",
  "Haldi",
  "Mehndi",
  "Sangeet",
  "Reception",
  "Festival / Pooja",
  "Birthday / Anniversary",
  "Other",
];
