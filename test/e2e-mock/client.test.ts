import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OAuth2Client } from "google-auth-library";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { civilRangeForDay } from "../../src/civilDate.ts";
import { API_ORIGIN } from "../../src/config.ts";
import { dailyRollUp, getIdentity } from "../../src/google/client.ts";
import { GoogleHealthApiError } from "../../src/google/errors.ts";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const load = (name: string) =>
  JSON.parse(readFileSync(path.join(fixtures, name), "utf8")) as Record<string, unknown>;

function authedClient(): OAuth2Client {
  const oauth = new OAuth2Client();
  oauth.setCredentials({ access_token: "synthetic-access-token" });
  return oauth;
}

const server = setupServer(
  http.get(`${API_ORIGIN}/v4/users/me/identity`, () => HttpResponse.json(load("identity.json"))),
  http.post(`${API_ORIGIN}/v4/users/me/dataTypes/steps/dataPoints:dailyRollUp`, () =>
    HttpResponse.json(load("steps-ok.json")),
  ),
  http.post(`${API_ORIGIN}/v4/users/me/dataTypes/distance/dataPoints:dailyRollUp`, () =>
    HttpResponse.json(load("distance-ok.json")),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("Google Health v4 client (mocked)", () => {
  it("reads identity", async () => {
    const identity = await getIdentity(authedClient());
    expect(identity.healthUserId).toBe("synthetic-health-user-id");
  });

  it("reads steps and distance dailyRollUp for a civil day", async () => {
    const range = civilRangeForDay({ year: 2026, month: 11, day: 28 });
    const steps = await dailyRollUp(authedClient(), "steps", range);
    const distance = await dailyRollUp(authedClient(), "distance", range);
    expect(steps).toMatchObject({
      status: "ok",
      data_type: "steps",
      civil_date: "2026-11-28",
      value: 4321,
      unit: "count",
    });
    expect(distance).toMatchObject({
      status: "ok",
      data_type: "distance",
      civil_date: "2026-11-28",
      value: 2_500_000,
      unit: "mm",
    });
  });

  it("maps ACCOUNT_NOT_LINKED to a typed error", async () => {
    server.use(
      http.get(`${API_ORIGIN}/v4/users/me/identity`, () =>
        HttpResponse.json(load("account-not-linked.json"), { status: 400 }),
      ),
    );
    await expect(getIdentity(authedClient())).rejects.toSatisfy((err: unknown) => {
      return err instanceof GoogleHealthApiError && err.reason === "ACCOUNT_NOT_LINKED";
    });
  });

  it("maps a missing steps field to no_data", async () => {
    server.use(
      http.post(`${API_ORIGIN}/v4/users/me/dataTypes/steps/dataPoints:dailyRollUp`, () =>
        HttpResponse.json(load("steps-no-data.json")),
      ),
    );
    const range = civilRangeForDay({ year: 2026, month: 11, day: 28 });
    const steps = await dailyRollUp(authedClient(), "steps", range);
    expect(steps.status).toBe("no_data");
  });
});
