import { describe, expect, it } from "vitest";
import {
  addCivilDays,
  civilDateFromInstant,
  civilRangeForDay,
  formatCivilDate,
  yesterdayCivil,
} from "../../src/civilDate.ts";

describe("civil dates in America/Los_Angeles", () => {
  it("reads the Pacific civil date from a UTC instant", () => {
    // 2026-11-29 08:00 UTC is 2026-11-29 00:00 PST.
    const instant = new Date("2026-11-29T08:00:00Z");
    expect(civilDateFromInstant(instant, "America/Los_Angeles")).toEqual({
      year: 2026,
      month: 11,
      day: 29,
    });
  });

  it("is still the previous Pacific date just before midnight Pacific", () => {
    // 2026-11-29 07:59 UTC is 2026-11-28 23:59 PST.
    const instant = new Date("2026-11-29T07:59:00Z");
    expect(civilDateFromInstant(instant, "America/Los_Angeles")).toEqual({
      year: 2026,
      month: 11,
      day: 28,
    });
  });

  it("computes yesterday as a civil date, not a 24-hour rewind", () => {
    const now = new Date("2026-11-29T16:00:00Z"); // 08:00 PST
    expect(formatCivilDate(yesterdayCivil("America/Los_Angeles", now))).toBe("2026-11-28");
  });

  it("builds a closed-open dailyRollUp range", () => {
    const range = civilRangeForDay({ year: 2026, month: 11, day: 28 });
    expect(range.start.date).toEqual({ year: 2026, month: 11, day: 28 });
    expect(range.end.date).toEqual({ year: 2026, month: 11, day: 29 });
    expect(range.start.time.hours).toBe(0);
    expect(range.end.time.hours).toBe(0);
  });

  it("crosses month boundaries", () => {
    expect(addCivilDays({ year: 2026, month: 11, day: 30 }, 1)).toEqual({
      year: 2026,
      month: 12,
      day: 1,
    });
  });
});
