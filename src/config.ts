// SPDX-License-Identifier: Apache-2.0
import { homedir } from "node:os";
import path from "node:path";

export const API_ORIGIN = "https://health.googleapis.com";
export const API_BASE = `${API_ORIGIN}/v4`;

export const DEFAULT_TIME_ZONE = "America/Los_Angeles";

export const READONLY_SCOPES = [
  "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
  "https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly",
  "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
  "https://www.googleapis.com/auth/googlehealth.profile.readonly",
  "https://www.googleapis.com/auth/googlehealth.settings.readonly",
] as const;

export function configDir(): string {
  const xdg = process.env.XDG_CONFIG_HOME;
  if (xdg && xdg.length > 0) {
    return path.join(xdg, "wristwire");
  }
  return path.join(homedir(), ".config", "wristwire");
}

export function defaultClientJsonPath(): string {
  return process.env.WRISTWIRE_CLIENT_JSON ?? path.join(configDir(), "google_client.json");
}

export function defaultTokenPath(): string {
  return process.env.WRISTWIRE_TOKEN_FILE ?? path.join(configDir(), "tokens.json");
}

export function timeZone(): string {
  return process.env.WRISTWIRE_TZ ?? DEFAULT_TIME_ZONE;
}

/** M1 handoff path used only as a fallback when the default client file is missing. */
export const M1_HANDOFF_CLIENT_JSON =
  "/workspace/projects/google-health-connector/secrets/client_secret.json";
