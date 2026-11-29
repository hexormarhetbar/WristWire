// SPDX-License-Identifier: Apache-2.0
/** Info logs to stderr. Never pass tokens, client secrets, or health values. */
export function logInfo(message: string): void {
  process.stderr.write(`${message}\n`);
}

export function logError(message: string): void {
  process.stderr.write(`${message}\n`);
}
