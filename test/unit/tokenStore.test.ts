import { chmod, mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadTokens,
  saveTokens,
  tokenLifetimeHints,
} from "../../src/auth/tokenStore.ts";

describe("tokenStore", () => {
  it("writes mode 0600 and round-trips tokens", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "wristwire-test-"));
    await chmod(dir, 0o700);
    const file = path.join(dir, "tokens.json");
    await saveTokens(file, {
      access_token: "synthetic-access-token",
      refresh_token: "synthetic-refresh-token",
      scope: "https://www.googleapis.com/auth/googlehealth.profile.readonly",
      expiry_date: Date.UTC(2026, 10, 29, 18, 0, 0),
      refresh_token_expires_in: 604800,
      refresh_token_acquired_at: "2026-11-29T17:00:00.000Z",
    });
    const mode = (await stat(file)).mode & 0o777;
    expect(mode).toBe(0o600);
    const loaded = await loadTokens(file);
    expect(loaded.access_token).toBe("synthetic-access-token");
    expect(loaded.refresh_token).toBe("synthetic-refresh-token");
    const raw = await readFile(file, "utf8");
    expect(raw).toContain("synthetic-access-token");
    const hints = tokenLifetimeHints(loaded, new Date("2026-11-29T17:00:00.000Z"));
    expect(hints.has_refresh_token).toBe(true);
    expect(hints.testing_mode_7d_hint).toBe(true);
    expect(hints.refresh_token_expires_at).toBe("2026-12-06T17:00:00.000Z");
  });
});
