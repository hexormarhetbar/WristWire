import { OAuth2Client } from "google-auth-library";
import { describe, expect, it } from "vitest";
import { credentialsToStored } from "../../src/auth/oauth.ts";
import { READONLY_SCOPES } from "../../src/config.ts";

describe("OAuth URL and token mapping", () => {
  it("builds a PKCE installed-app URL with offline consent and the five read-only scopes", async () => {
    const oauth = new OAuth2Client({
      clientId: "synthetic-client-id.example",
      clientSecret: "synthetic-client-secret",
      redirectUri: "http://127.0.0.1:34567",
    });
    const { codeChallenge } = await oauth.generateCodeVerifierAsync();
    const url = new URL(
      oauth.generateAuthUrl({
        access_type: "offline",
        prompt: "consent",
        scope: [...READONLY_SCOPES],
        state: "synthetic-state",
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe(codeChallenge);
    expect(url.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:34567");
    expect(url.searchParams.get("state")).toBe("synthetic-state");
    const scopes = url.searchParams.get("scope")?.split(" ") ?? [];
    expect(scopes).toEqual([...READONLY_SCOPES]);
    expect(scopes.every((s) => s.endsWith(".readonly"))).toBe(true);
    expect(scopes.some((s) => s.includes("write"))).toBe(false);
  });

  it("records refresh token expiry metadata when Google returns it", () => {
    const acquired = new Date("2026-11-29T17:15:00.000Z");
    const stored = credentialsToStored(
      {
        access_token: "synthetic-access-token",
        refresh_token: "synthetic-refresh-token",
        expiry_date: acquired.getTime() + 3600_000,
        scope: READONLY_SCOPES.join(" "),
      },
      acquired,
      { refresh_token_expires_in: 604800, expires_in: 3600 },
    );
    expect(stored.refresh_token_expires_in).toBe(604800);
    expect(stored.refresh_token_acquired_at).toBe("2026-11-29T17:15:00.000Z");
  });
});
