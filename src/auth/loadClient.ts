// SPDX-License-Identifier: Apache-2.0
import { chmod, readFile, stat } from "node:fs/promises";
import { z } from "zod";
import { defaultClientJsonPath, M1_HANDOFF_CLIENT_JSON } from "../config.ts";

export const InstalledClientSchema = z.object({
  installed: z.object({
    client_id: z.string().min(1),
    client_secret: z.string().min(1),
    auth_uri: z.string().url(),
    token_uri: z.string().url(),
    project_id: z.string().optional(),
    redirect_uris: z.array(z.string()).optional(),
  }),
});

export type InstalledClient = z.infer<typeof InstalledClientSchema>["installed"];

export async function resolveClientJsonPath(): Promise<string> {
  const preferred = defaultClientJsonPath();
  try {
    await stat(preferred);
    return preferred;
  } catch {
    try {
      await stat(M1_HANDOFF_CLIENT_JSON);
      return M1_HANDOFF_CLIENT_JSON;
    } catch {
      throw new Error(
        `OAuth client JSON not found at ${preferred}. Save your Desktop client download there (mode 0600), or set WRISTWIRE_CLIENT_JSON.`,
      );
    }
  }
}

export async function loadInstalledClient(filePath?: string): Promise<{
  path: string;
  client: InstalledClient;
}> {
  const path = filePath ?? (await resolveClientJsonPath());
  const raw = await readFile(path, "utf8");
  const parsed = InstalledClientSchema.parse(JSON.parse(raw));
  try {
    await chmod(path, 0o600);
  } catch {
    // Best effort: the file may live on a filesystem that ignores mode bits.
  }
  return { path, client: parsed.installed };
}
