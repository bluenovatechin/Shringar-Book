import { describe, expect, it } from "vitest";
import { addDaysUTC, dateKey, dateOnlySchema, dayRangeUTC, parseDateOnly } from "../dates";

describe("calendar-day dates", () => {
  it("parses YYYY-MM-DD as UTC midnight, whatever the server's time zone", () => {
    expect(parseDateOnly("2026-12-12")?.toISOString()).toBe("2026-12-12T00:00:00.000Z");
    expect(parseDateOnly("2026-12-12T18:30:00.000Z")?.toISOString()).toBe("2026-12-12T00:00:00.000Z");
  });

  it("refuses impossible or badly written dates", () => {
    expect(parseDateOnly("2026-02-30")).toBeNull();
    expect(parseDateOnly("2027-02-29")).toBeNull();
    expect(parseDateOnly("12-12-2026")).toBeNull();
    expect(parseDateOnly("")).toBeNull();
    expect(parseDateOnly("2028-02-29")).not.toBeNull(); // leap year
  });

  it("adds days across month and year ends", () => {
    expect(dateKey(addDaysUTC(parseDateOnly("2026-12-31")!, 1))).toBe("2027-01-01");
    expect(dateKey(addDaysUTC(parseDateOnly("2027-03-01")!, -1))).toBe("2027-02-28");
  });

  it("day range covers exactly one day", () => {
    const r = dayRangeUTC(new Date("2026-12-12T15:45:00Z"));
    expect(r.gte.toISOString()).toBe("2026-12-12T00:00:00.000Z");
    expect(r.lt.toISOString()).toBe("2026-12-13T00:00:00.000Z");
  });

  it("schema accepts only real dates", () => {
    expect(dateOnlySchema.safeParse("2026-12-12").success).toBe(true);
    expect(dateOnlySchema.safeParse("2026-13-01").success).toBe(false);
  });
});
