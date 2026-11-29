// SPDX-License-Identifier: Apache-2.0
export type CivilDate = {
  year: number;
  month: number;
  day: number;
};

export type CivilDateTime = {
  date: CivilDate;
  time: { hours: number; minutes: number; seconds: number; nanos: number };
};

export type CivilTimeInterval = {
  start: CivilDateTime;
  end: CivilDateTime;
};

const MIDNIGHT = { hours: 0, minutes: 0, seconds: 0, nanos: 0 } as const;

export function civilDateFromInstant(instant: Date, timeZone: string): CivilDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(instant);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new Error(`could not read a civil date in time zone ${timeZone}`);
  }
  return { year, month, day };
}

/** Shift a civil date by a whole number of calendar days (not physical instants). */
export function addCivilDays(date: CivilDate, days: number): CivilDate {
  const utc = new Date(Date.UTC(date.year, date.month - 1, date.day + days, 12, 0, 0));
  return {
    year: utc.getUTCFullYear(),
    month: utc.getUTCMonth() + 1,
    day: utc.getUTCDate(),
  };
}

export function yesterdayCivil(timeZone: string, now: Date = new Date()): CivilDate {
  return addCivilDays(civilDateFromInstant(now, timeZone), -1);
}

/** Closed-open civil day range [date, date+1) at midnight, as required by dailyRollUp. */
export function civilRangeForDay(date: CivilDate): CivilTimeInterval {
  return {
    start: { date, time: { ...MIDNIGHT } },
    end: { date: addCivilDays(date, 1), time: { ...MIDNIGHT } },
  };
}

export function formatCivilDate(date: CivilDate): string {
  const mm = String(date.month).padStart(2, "0");
  const dd = String(date.day).padStart(2, "0");
  return `${date.year}-${mm}-${dd}`;
}
