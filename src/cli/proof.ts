// SPDX-License-Identifier: Apache-2.0
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { clientFromTokens } from "../auth/oauth.ts";
import { loadInstalledClient } from "../auth/loadClient.ts";
import { loadTokens, saveTokens, tokenLifetimeHints } from "../auth/tokenStore.ts";
import { civilRangeForDay, formatCivilDate, yesterdayCivil } from "../civilDate.ts";
import { configDir, defaultTokenPath, timeZone } from "../config.ts";
import { dailyRollUp, getIdentity } from "../google/client.ts";
import { GoogleHealthApiError } from "../google/errors.ts";
import { logError, logInfo } from "./log.ts";

export type ProofResult = {
  fetched_at: string;
  time_zone: string;
  civil_date: string;
  identity: { health_user_id_present: boolean; account_linked: boolean };
  steps: { status: string };
  distance: { status: string };
  token: ReturnType<typeof tokenLifetimeHints>;
  granted_scopes: string[];
};

async function writePrivateProof(result: unknown, measures: unknown): Promise<string> {
  const filePath = `${configDir()}/m1-proof.json`;
  await mkdir(dirname(filePath), { recursive: true, mode: 0o700 });
  await chmod(dirname(filePath), 0o700).catch(() => undefined);
  const payload = { result, measures };
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  await chmod(filePath, 0o600);
  return filePath;
}

export async function runProof(): Promise<ProofResult> {
  const tokenPath = defaultTokenPath();
  const { client: installed } = await loadInstalledClient();
  let tokens = await loadTokens(tokenPath);
  const oauth = clientFromTokens(installed, tokens);
  oauth.on("tokens", (refreshed) => {
    void (async () => {
      const merged = {
        ...tokens,
        ...refreshed,
        refresh_token: refreshed.refresh_token ?? tokens.refresh_token,
        refresh_token_acquired_at: tokens.refresh_token_acquired_at,
        refresh_token_expires_in: tokens.refresh_token_expires_in,
      };
      if (refreshed.access_token) {
        tokens = {
          access_token: refreshed.access_token,
          refresh_token: merged.refresh_token,
          scope: refreshed.scope ?? tokens.scope,
          token_type: refreshed.token_type ?? tokens.token_type,
          expiry_date: refreshed.expiry_date ?? tokens.expiry_date,
          refresh_token_expires_in: tokens.refresh_token_expires_in,
          refresh_token_acquired_at: tokens.refresh_token_acquired_at,
        };
        await saveTokens(tokenPath, tokens);
      }
    })().catch(() => {
      logError("warning: failed to persist a refreshed access token (values not logged)");
    });
  });

  const tz = timeZone();
  const civilDate = yesterdayCivil(tz);
  const range = civilRangeForDay(civilDate);
  const fetchedAt = new Date().toISOString();

  let healthUserIdPresent = false;
  let accountLinked = true;
  try {
    const identity = await getIdentity(oauth);
    healthUserIdPresent = Boolean(identity.healthUserId);
  } catch (err) {
    if (err instanceof GoogleHealthApiError && err.reason === "ACCOUNT_NOT_LINKED") {
      accountLinked = false;
      logError(err.message);
    } else {
      throw err;
    }
  }

  let stepsStatus = "error";
  let distanceStatus = "error";
  let stepsMeasure: unknown = null;
  let distanceMeasure: unknown = null;
  if (accountLinked) {
    const steps = await dailyRollUp(oauth, "steps", range);
    const distance = await dailyRollUp(oauth, "distance", range);
    stepsStatus = steps.status;
    distanceStatus = distance.status;
    stepsMeasure = steps;
    distanceMeasure = distance;
  }

  const result: ProofResult = {
    fetched_at: fetchedAt,
    time_zone: tz,
    civil_date: formatCivilDate(civilDate),
    identity: {
      health_user_id_present: healthUserIdPresent,
      account_linked: accountLinked,
    },
    steps: { status: stepsStatus },
    distance: { status: distanceStatus },
    token: tokenLifetimeHints(tokens),
    granted_scopes: (tokens.scope ?? "").split(" ").filter(Boolean),
  };

  const privatePath = await writePrivateProof(result, { steps: stepsMeasure, distance: distanceMeasure });

  logInfo(`M1 proof finished for civil date ${result.civil_date} (${tz}).`);
  logInfo(`identity healthUserId present: ${healthUserIdPresent ? "yes" : "no"}`);
  logInfo(`account linked: ${accountLinked ? "yes" : "no"}`);
  logInfo(`steps dailyRollUp: ${stepsStatus}`);
  logInfo(`distance dailyRollUp: ${distanceStatus}`);
  logInfo(`refresh token present: ${result.token.has_refresh_token ? "yes" : "no"}`);
  if (result.token.refresh_token_expires_in_seconds !== null) {
    logInfo(
      `refresh_token_expires_in: ${result.token.refresh_token_expires_in_seconds}s (testing_mode_7d_hint=${result.token.testing_mode_7d_hint})`,
    );
  } else {
    logInfo("refresh_token_expires_in: not present in the token response");
  }
  logInfo(`private proof file written (mode 0600) at ${privatePath} — not for git`);
  logInfo("Numeric health values are not printed here.");
  return result;
}

const isDirect = import.meta.url === `file://${process.argv[1]}`;
if (isDirect) {
  runProof().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    logError(message);
    process.exitCode = 1;
  });
}
