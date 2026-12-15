/**
 * Artists name their own service groups ("Bridal Makeup", "Mehndi", "Nail Art"...).
 * Used by the dashboard's Services screen and the public profile, so both show the same groups.
 */

export const DEFAULT_CATEGORY = "General";
export const CATEGORY_MAX = 60;

/** The group a service is shown under. Blank or missing = "General". */
export function categoryOf(s: { category?: string | null }): string {
  return cleanCategory(s.category) || DEFAULT_CATEGORY;
}

/** Tidy a typed group name: single spaces, trimmed, length-limited. */
export function cleanCategory(name: string | null | undefined): string {
  return (name ?? "").replace(/\s+/g, " ").trim().slice(0, CATEGORY_MAX);
}

/** Same group, typed with different capitals or spaces ("bridal  makeup" = "Bridal Makeup"). */
export const sameCategory = (a: string, b: string) => cleanCategory(a).toLowerCase() === cleanCategory(b).toLowerCase();

/**
 * Services grouped by category, groups in the artist's chosen order.
 * Groups not in `order` follow, in the order they were first used (oldest service first).
 */
export function groupServices<T extends { category?: string | null; createdAt?: string | Date }>(
  services: T[],
  order: string[] = [],
): { category: string; items: T[] }[] {
  const groups = new Map<string, { category: string; items: T[]; firstUsed: number }>();
  for (const s of services) {
    const name = categoryOf(s);
    const key = name.toLowerCase();
    const at = s.createdAt ? new Date(s.createdAt).getTime() : 0;
    const g = groups.get(key);
    if (g) {
      g.items.push(s);
      g.firstUsed = Math.min(g.firstUsed, at);
    } else {
      groups.set(key, { category: name, items: [s], firstUsed: at });
    }
  }
  const rank = new Map(order.map((c, i) => [cleanCategory(c).toLowerCase(), i]));
  return [...groups.entries()]
    .sort(([ka, a], [kb, b]) => {
      const ra = rank.get(ka) ?? Infinity;
      const rb = rank.get(kb) ?? Infinity;
      return ra !== rb ? ra - rb : a.firstUsed - b.firstUsed;
    })
    .map(([, g]) => ({ category: g.category, items: g.items }));
}

/** The artist's groups as a list in display order (for the category picker and reordering). */
export function categoryNames(services: { category?: string | null; createdAt?: string | Date }[], order: string[] = []): string[] {
  return groupServices(services, order).map((g) => g.category);
}
