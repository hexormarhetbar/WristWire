// SPDX-License-Identifier: Apache-2.0
import { z } from "zod";

const CivilDateSchema = z.object({
  year: z.number().int(),
  month: z.number().int(),
  day: z.number().int(),
});

const CivilDateTimeSchema = z.object({
  date: CivilDateSchema,
  time: z
    .object({
      hours: z.number().int().optional(),
      minutes: z.number().int().optional(),
      seconds: z.number().int().optional(),
      nanos: z.number().int().optional(),
    })
    .optional(),
});

export const IdentitySchema = z.object({
  name: z.string().optional(),
  legacyUserId: z.string().optional(),
  healthUserId: z.string().min(1).optional(),
});

export type Identity = z.infer<typeof IdentitySchema>;

const StepsRollupSchema = z.object({
  countSum: z.string(),
});

const DistanceRollupSchema = z.object({
  millimetersSum: z.string(),
});

export const DailyRollupDataPointSchema = z.object({
  civilStartTime: CivilDateTimeSchema.optional(),
  civilEndTime: CivilDateTimeSchema.optional(),
  steps: StepsRollupSchema.optional(),
  distance: DistanceRollupSchema.optional(),
});

export const DailyRollupResponseSchema = z.object({
  rollupDataPoints: z.array(DailyRollupDataPointSchema).optional(),
});

export type DailyStatus = "ok" | "no_data";

export type DailyMeasure =
  | { status: "no_data"; data_type: string; civil_date: string }
  | {
      status: "ok";
      data_type: string;
      civil_date: string;
      value: number;
      unit: string;
      source: "dailyRollUp";
    };

export function measureFromRollup(options: {
  dataType: "steps" | "distance";
  civilDate: string;
  point: z.infer<typeof DailyRollupDataPointSchema> | undefined;
}): DailyMeasure {
  const { dataType, civilDate, point } = options;
  if (dataType === "steps") {
    if (!point || point.steps === undefined) {
      return { status: "no_data", data_type: "steps", civil_date: civilDate };
    }
    return {
      status: "ok",
      data_type: "steps",
      civil_date: civilDate,
      value: Number(point.steps.countSum),
      unit: "count",
      source: "dailyRollUp",
    };
  }
  if (!point || point.distance === undefined) {
    return { status: "no_data", data_type: "distance", civil_date: civilDate };
  }
  return {
    status: "ok",
    data_type: "distance",
    civil_date: civilDate,
    value: Number(point.distance.millimetersSum),
    unit: "mm",
    source: "dailyRollUp",
  };
}
