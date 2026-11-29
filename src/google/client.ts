// SPDX-License-Identifier: Apache-2.0
import type { OAuth2Client } from "google-auth-library";
import { API_BASE } from "../config.ts";
import type { CivilTimeInterval } from "../civilDate.ts";
import { parseGoogleError } from "./errors.ts";
import {
  DailyRollupResponseSchema,
  IdentitySchema,
  measureFromRollup,
  type DailyMeasure,
  type Identity,
} from "./types.ts";

async function authorizedJson(
  oauth: OAuth2Client,
  url: string,
  init: { method?: string; body?: unknown } = {},
): Promise<unknown> {
  const access = await oauth.getAccessToken();
  const token = access.token;
  if (!token) {
    throw new Error("reauth_required: no access token is available. Run npm run auth.");
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  let body: string | undefined;
  if (init.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.body);
  }
  const res = await fetch(url, body ? { method: init.method ?? "GET", headers, body } : { method: init.method ?? "GET", headers });
  const text = await res.text();
  if (!res.ok) {
    throw parseGoogleError(res.status, text);
  }
  if (!text) return {};
  return JSON.parse(text) as unknown;
}

export async function getIdentity(oauth: OAuth2Client): Promise<Identity> {
  const json = await authorizedJson(oauth, `${API_BASE}/users/me/identity`);
  return IdentitySchema.parse(json);
}

export async function dailyRollUp(
  oauth: OAuth2Client,
  dataType: "steps" | "distance",
  range: CivilTimeInterval,
): Promise<DailyMeasure> {
  const json = await authorizedJson(
    oauth,
    `${API_BASE}/users/me/dataTypes/${dataType}/dataPoints:dailyRollUp`,
    {
      method: "POST",
      body: { range, windowSizeDays: 1 },
    },
  );
  const parsed = DailyRollupResponseSchema.parse(json);
  const points = parsed.rollupDataPoints ?? [];
  // Prefer the point that matches the requested start date when several windows return.
  const wanted = range.start.date;
  const match = points.find((p) => {
    const d = p.civilStartTime?.date;
    return d && d.year === wanted.year && d.month === wanted.month && d.day === wanted.day;
  });
  const point = match ?? points[0];
  const civilDate = `${String(wanted.year).padStart(4, "0")}-${String(wanted.month).padStart(2, "0")}-${String(wanted.day).padStart(2, "0")}`;
  return measureFromRollup({ dataType, civilDate, point });
}
