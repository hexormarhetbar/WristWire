// SPDX-License-Identifier: Apache-2.0
import { chmod, mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";

export const StoredTokensSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
  token_type: z.string().optional(),
  expiry_date: z.number().optional(),
  id_token: z.string().optional(),
  refresh_token_expires_in: z.number().int().positive().optional(),
  refresh_token_acquired_at: z.string().optional(),
});

export type StoredTokens = z.infer<typeof StoredTokensSchema>;

const FILE_MODE = 0o600;
const DIR_MODE = 0o700;

export async function saveTokens(filePath: string, tokens: StoredTokens): Promise<void> {
  const parsed = StoredTokensSchema.parse(tokens);
  await mkdir(dirname(filePath), { recursive: true, mode: DIR_MODE });
  // Tighten the directory even if it already existed with a looser mode.
  await chmod(dirname(filePath), DIR_MODE);
  const tmp = `${filePath}.tmp`;
  const body = `${JSON.stringify(parsed, null, 2)}
`;
  const handle = await open(tmp, "w", FILE_MODE);
  try {
    await handle.writeFile(body, "utf8");
    await handle.chmod(FILE_MODE);
  } finally {
    await handle.close();
  }
  await rename(tmp, filePath);
  await chmod(filePath, FILE_MODE);
}

export async function loadTokens(filePath: string): Promise<StoredTokens> {
  const raw = await readFile(filePath, "utf8");
  return StoredTokensSchema.parse(JSON.parse(raw));
}

export async function deleteTokens(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw err;
  }
}

/** Metadata only — never include token values. */
export function tokenLifetimeHints(tokens: StoredTokens, now: Date = new Date()): {
  has_refresh_token: boolean;
  access_token_expires_at: string | null;
  refresh_token_acquired_at: string | null;
  refresh_token_expires_in_seconds: number | null;
  refresh_token_expires_at: string | null;
  testing_mode_7d_hint: boolean;
} {
  const accessExpires = tokens.expiry_date
    ? new Date(tokens.expiry_date).toISOString()
    : null;
  const acquiredAt = tokens.refresh_token_acquired_at ?? null;
  const expiresIn = tokens.refresh_token_expires_in ?? null;
  let refreshExpiresAt: string | null = null;
  if (acquiredAt && expiresIn !== null) {
    refreshExpiresAt = new Date(new Date(acquiredAt).getTime() + expiresIn * 1000).toISOString();
  }
  // Testing-mode refresh tokens are documented as lasting 7 days (604800s).
  const testingHint =
    expiresIn !== null && expiresIn > 0 && expiresIn <= 8 * 24 * 60 * 60;
  void now;
  return {
    has_refresh_token: Boolean(tokens.refresh_token),
    access_token_expires_at: accessExpires,
    refresh_token_acquired_at: acquiredAt,
    refresh_token_expires_in_seconds: expiresIn,
    refresh_token_expires_at: refreshExpiresAt,
    testing_mode_7d_hint: testingHint,
  };
}
