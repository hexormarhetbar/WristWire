import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseGoogleError } from "../../src/google/errors.ts";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");

describe("Google Health API errors", () => {
  it("surfaces ACCOUNT_NOT_LINKED as a typed error with a clear message", () => {
    const body = readFileSync(path.join(fixtures, "account-not-linked.json"), "utf8");
    const err = parseGoogleError(400, body);
    expect(err.status).toBe(400);
    expect(err.reason).toBe("ACCOUNT_NOT_LINKED");
    expect(err.apiStatus).toBe("FAILED_PRECONDITION");
    expect(err.message).toContain("Google Health mobile app");
  });
});
