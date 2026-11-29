// SPDX-License-Identifier: Apache-2.0
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import { CodeChallengeMethod, OAuth2Client, type Credentials } from "google-auth-library";
import { READONLY_SCOPES } from "../config.ts";
import type { InstalledClient } from "./loadClient.ts";
import { saveTokens, type StoredTokens } from "./tokenStore.ts";

export const AUTH_TIMEOUT_MS = 2 * 60 * 60 * 1000;

export type AuthSession = {
  consentUrl: string;
  redirectUri: string;
  port: number;
  /** Resolves after a successful token exchange and save. */
  completed: Promise<StoredTokens>;
  close: () => Promise<void>;
};

type GoogleTokenResponse = {
  access_token?: string;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  expires_in?: number;
  id_token?: string;
  refresh_token_expires_in?: number;
};

function htmlPage(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;max-width:36rem;margin:3rem auto;line-height:1.5;padding:0 1rem}</style>
</head>
<body><h1>${title}</h1><p>${body}</p></body>
</html>`;
}

function send(res: ServerResponse, status: number, title: string, body: string): void {
  const page = htmlPage(title, body);
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": Buffer.byteLength(page),
    "Cache-Control": "no-store",
  });
  res.end(page);
}

export function credentialsToStored(
  tokens: Credentials & { refresh_token_expires_in?: number },
  acquiredAt: Date,
  raw?: GoogleTokenResponse,
): StoredTokens {
  const expiresIn = raw?.refresh_token_expires_in ?? tokens.refresh_token_expires_in;
  const stored: StoredTokens = {
    access_token: tokens.access_token ?? raw?.access_token ?? "",
  };
  const refresh = tokens.refresh_token ?? raw?.refresh_token;
  if (refresh) stored.refresh_token = refresh;
  const scope = tokens.scope ?? raw?.scope;
  if (scope) stored.scope = scope;
  const tokenType = tokens.token_type ?? raw?.token_type;
  if (tokenType) stored.token_type = tokenType;
  if (typeof tokens.expiry_date === "number") stored.expiry_date = tokens.expiry_date;
  else if (typeof raw?.expires_in === "number") {
    stored.expiry_date = acquiredAt.getTime() + raw.expires_in * 1000;
  }
  if (tokens.id_token) stored.id_token = tokens.id_token;
  if (typeof expiresIn === "number") stored.refresh_token_expires_in = expiresIn;
  if (refresh) stored.refresh_token_acquired_at = acquiredAt.toISOString();
  return stored;
}

export async function startAuthSession(options: {
  client: InstalledClient;
  tokenPath: string;
  scopes?: readonly string[];
  timeoutMs?: number;
}): Promise<AuthSession> {
  const scopes = [...(options.scopes ?? READONLY_SCOPES)];
  const timeoutMs = options.timeoutMs ?? AUTH_TIMEOUT_MS;

  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("failed to bind the loopback listener on 127.0.0.1");
  }
  const port = address.port;
  const redirectUri = `http://127.0.0.1:${port}`;

  const oauth = new OAuth2Client({
    clientId: options.client.client_id,
    clientSecret: options.client.client_secret,
    redirectUri,
  });
  const { codeVerifier, codeChallenge } = await oauth.generateCodeVerifierAsync();
  if (!codeChallenge) {
    server.close();
    throw new Error("failed to derive a PKCE code challenge");
  }
  const state = randomBytes(32).toString("hex");

  const consentUrl = oauth.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: scopes,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: CodeChallengeMethod.S256,
  });

  let finished = false;
  const close = async (): Promise<void> => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };

  const completed = new Promise<StoredTokens>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      void close();
      reject(new Error(`timed out waiting for Google consent after ${timeoutMs}ms`));
    }, timeoutMs);

    const fail = (err: Error, res?: ServerResponse): void => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (res && !res.headersSent) {
        send(
          res,
          400,
          "WristWire sign-in did not finish",
          "You can close this tab and try <code>npm run auth</code> again.",
        );
      }
      void close().then(() => reject(err), () => reject(err));
    };

    server.on("request", (req: IncomingMessage, res: ServerResponse) => {
      void (async () => {
        if (finished) {
          send(res, 410, "This sign-in link was already used", "You can close this tab.");
          return;
        }
        const host = req.headers.host ?? `127.0.0.1:${port}`;
        const url = new URL(req.url ?? "/", `http://${host}`);
        if (req.method !== "GET") {
          res.writeHead(405).end();
          return;
        }
        // Ignore favicon and such; only handle the OAuth redirect at / .
        if (url.pathname !== "/" && url.pathname !== "") {
          res.writeHead(404).end();
          return;
        }
        if (url.searchParams.has("error")) {
          const err = url.searchParams.get("error") ?? "access_denied";
          fail(new Error(`Google returned error: ${err}`), res);
          return;
        }
        const returnedState = url.searchParams.get("state");
        const code = url.searchParams.get("code");
        if (!returnedState || returnedState !== state) {
          fail(new Error("OAuth state mismatch; refusing the callback"), res);
          return;
        }
        if (!code) {
          fail(new Error("OAuth callback was missing a code"), res);
          return;
        }
        const acquiredAt = new Date();
        const { tokens } = await oauth.getToken({ code, codeVerifier });
        const stored = credentialsToStored(tokens, acquiredAt);
        if (!stored.access_token) {
          fail(new Error("Google did not return an access token"), res);
          return;
        }
        await saveTokens(options.tokenPath, stored);
        send(
          res,
          200,
          "WristWire is signed in",
          "You can close this tab and return to the builder. Tokens were stored on the box only, not in the git repository.",
        );
        finished = true;
        clearTimeout(timer);
        await close();
        resolve(stored);
      })().catch((err: unknown) => {
        fail(err instanceof Error ? err : new Error(String(err)), res);
      });
    });
  });

  return { consentUrl, redirectUri, port, completed, close };
}

/** Build an authorized client from stored tokens, refreshing if needed. */
export function clientFromTokens(installed: InstalledClient, tokens: StoredTokens): OAuth2Client {
  const oauth = new OAuth2Client({
    clientId: installed.client_id,
    clientSecret: installed.client_secret,
  });
  const credentials: Credentials = { access_token: tokens.access_token };
  if (tokens.refresh_token) credentials.refresh_token = tokens.refresh_token;
  if (typeof tokens.expiry_date === "number") credentials.expiry_date = tokens.expiry_date;
  if (tokens.token_type) credentials.token_type = tokens.token_type;
  if (tokens.scope) credentials.scope = tokens.scope;
  if (tokens.id_token) credentials.id_token = tokens.id_token;
  oauth.setCredentials(credentials);
  return oauth;
}
