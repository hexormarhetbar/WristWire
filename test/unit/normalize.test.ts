import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DailyRollupResponseSchema, measureFromRollup } from "../../src/google/types.ts";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");

function load(name: string) {
  return JSON.parse(readFileSync(path.join(fixtures, name), "utf8")) as unknown;
}

describe("dailyRollUp missing vs zero", () => {
  it("treats a missing steps field as no_data, never zero", () => {
    const parsed = DailyRollupResponseSchema.parse(load("steps-no-data.json"));
    const measure = measureFromRollup({
      dataType: "steps",
      civilDate: "2026-11-28",
      point: parsed.rollupDataPoints?.[0],
    });
    expect(measure).toEqual({
      status: "no_data",
      data_type: "steps",
      civil_date: "2026-11-28",
    });
  });

  it("keeps an explicit zero as ok with value 0", () => {
    const parsed = DailyRollupResponseSchema.parse(load("steps-zero.json"));
    const measure = measureFromRollup({
      dataType: "steps",
      civilDate: "2026-11-28",
      point: parsed.rollupDataPoints?.[0],
    });
    expect(measure.status).toBe("ok");
    if (measure.status === "ok") {
      expect(measure.value).toBe(0);
      expect(measure.unit).toBe("count");
      expect(measure.source).toBe("dailyRollUp");
    }
  });

  it("parses a synthetic step total", () => {
    const parsed = DailyRollupResponseSchema.parse(load("steps-ok.json"));
    const measure = measureFromRollup({
      dataType: "steps",
      civilDate: "2026-11-28",
      point: parsed.rollupDataPoints?.[0],
    });
    expect(measure.status).toBe("ok");
    if (measure.status === "ok") {
      expect(measure.value).toBe(4321);
    }
  });

  it("parses a synthetic distance total in millimeters", () => {
    const parsed = DailyRollupResponseSchema.parse(load("distance-ok.json"));
    const measure = measureFromRollup({
      dataType: "distance",
      civilDate: "2026-11-28",
      point: parsed.rollupDataPoints?.[0],
    });
    expect(measure.status).toBe("ok");
    if (measure.status === "ok") {
      expect(measure.value).toBe(2_500_000);
      expect(measure.unit).toBe("mm");
    }
  });
});
