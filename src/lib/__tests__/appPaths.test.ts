import { describe, expect, it } from "vitest";
import { dashboardPath, dashboardSectionFromUrl } from "../appPaths";

const at = (pathname: string, hash = "") => dashboardSectionFromUrl({ pathname, hash });

describe("dashboard addresses", () => {
  it("Settings lives at /dashboard/settings", () => {
    expect(dashboardPath("more")).toBe("/dashboard/settings");
    expect(at("/dashboard/settings")).toEqual({ section: "more", known: true });
  });

  it("the old /dashboard/more address still opens Settings, marked for rewriting", () => {
    expect(at("/dashboard/more")).toEqual({ section: "more", known: false });
  });

  it("new Settings pages have their own addresses", () => {
    expect(dashboardPath("security")).toBe("/dashboard/security");
    expect(dashboardPath("payments")).toBe("/dashboard/payment-details");
    expect(at("/dashboard/payment-details")).toEqual({ section: "payments", known: true });
  });

  it("/dashboard/expenses still opens (Reports → Expenses)", () => {
    expect(at("/dashboard/expenses")).toEqual({ section: "expenses", known: true });
  });

  it("unknown addresses fall back to Home", () => {
    expect(at("/dashboard/nope")).toEqual({ section: "home", known: false });
  });
});
