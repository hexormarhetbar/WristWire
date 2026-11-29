// SPDX-License-Identifier: Apache-2.0
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { loadInstalledClient } from "../auth/loadClient.ts";
import { startAuthSession } from "../auth/oauth.ts";
import { tokenLifetimeHints } from "../auth/tokenStore.ts";
import { configDir, defaultTokenPath } from "../config.ts";
import { logError, logInfo } from "./log.ts";
import { runProof } from "./proof.ts";

async function main(): Promise<void> {
  const skipProof = process.argv.includes("--no-proof");
  const { path: clientPath, client } = await loadInstalledClient();
  const tokenPath = defaultTokenPath();
  logInfo(`Using OAuth client JSON at ${clientPath} (contents not logged).`);
  logInfo(`Tokens will be saved to ${tokenPath} with mode 0600.`);

  const session = startAuthSession({ client, tokenPath });
  const started = await session;

  const urlFile = `${configDir()}/consent-url.txt`;
  await mkdir(configDir(), { recursive: true, mode: 0o700 });
  await chmod(configDir(), 0o700).catch(() => undefined);
  await writeFile(urlFile, `${started.consentUrl}\n`, { mode: 0o600 });
  await chmod(urlFile, 0o600);

  logInfo(`Loopback listener is running on ${started.redirectUri}`);
  logInfo("Open the consent URL in the BOX browser, not on your own computer.");
  logInfo("The redirect comes back to this machine's 127.0.0.1, so a browser elsewhere cannot finish login.");
  logInfo("Sign in as marhetbar@gmail.com. If Google says the app is not verified, use Advanced → Go to WristWire (personal), then approve all five read-only scopes.");
  logInfo("Do not click Publish app on the OAuth consent screen.");
  // The URL is also written to stdout so a parent process can parse it.
  process.stdout.write(`CONSENT_URL=${started.consentUrl}\n`);
  logInfo(`Consent URL also written to ${urlFile}`);
  logInfo("Waiting for consent (timeout 2 hours)...");

  const tokens = await started.completed;
  const hints = tokenLifetimeHints(tokens);
  logInfo("Authorization succeeded. Tokens saved (values not logged).");
  logInfo(`refresh token present: ${hints.has_refresh_token ? "yes" : "no"}`);
  if (hints.refresh_token_expires_in_seconds !== null) {
    logInfo(`refresh_token_expires_in: ${hints.refresh_token_expires_in_seconds}s`);
  } else {
    logInfo("refresh_token_expires_in: not present in the token response");
  }
  logInfo(`granted scope count: ${(tokens.scope ?? "").split(" ").filter(Boolean).length}`);

  if (skipProof) {
    logInfo("Skipping first reads because --no-proof was set. Run npm run proof after this.");
    return;
  }
  logInfo("Running first reads (identity, steps, distance)...");
  await runProof();
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  logError(message);
  process.exitCode = 1;
});
