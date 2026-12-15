import { describe, expect, it } from "vitest";
import { categoryNames, categoryOf, cleanCategory, groupServices, sameCategory } from "../serviceGroups";

const svc = (name: string, category: string | null, day: number) => ({ name, category, createdAt: new Date(2026, 0, day).toISOString() });

describe("artists' own service groups", () => {
  it("uses the group the artist chose, never a guess from the name", () => {
    const groups = groupServices([svc("groom HD 4K makeup", "Groom", 1), svc("Bridal look", "Mehndi Specials", 2)]);
    expect(groups.map((g) => g.category)).toEqual(["Groom", "Mehndi Specials"]);
  });

  it("puts services without a group under General", () => {
    expect(categoryOf({ category: null })).toBe("General");
    expect(categoryOf({ category: "   " })).toBe("General");
    expect(groupServices([svc("A", null, 1), svc("B", "general", 2)])).toHaveLength(1);
  });

  it("treats different capitals and spaces as the same group", () => {
    const groups = groupServices([svc("A", "Bridal Makeup", 1), svc("B", "bridal  makeup ", 2)]);
    expect(groups).toHaveLength(1);
    expect(groups[0].category).toBe("Bridal Makeup");
    expect(sameCategory("Nail Art", " nail   art")).toBe(true);
    expect(cleanCategory("  Hair   &  Draping ")).toBe("Hair & Draping");
  });

  it("follows the artist's saved order, then shows new groups oldest first", () => {
    const services = [svc("A", "Hair", 1), svc("B", "Mehndi", 2), svc("C", "Bridal", 3), svc("D", "Nails", 4)];
    expect(categoryNames(services)).toEqual(["Hair", "Mehndi", "Bridal", "Nails"]);
    expect(categoryNames(services, ["Bridal", "hair"])).toEqual(["Bridal", "Hair", "Mehndi", "Nails"]);
  });

  it("ignores saved names of groups that no longer have services", () => {
    expect(categoryNames([svc("A", "Hair", 1)], ["Old Group", "Hair"])).toEqual(["Hair"]);
  });
});
