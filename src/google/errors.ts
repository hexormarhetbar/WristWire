// SPDX-License-Identifier: Apache-2.0

export class GoogleHealthApiError extends Error {
  readonly status: number;
  readonly reason: string | null;
  readonly apiStatus: string | null;

  constructor(options: {
    message: string;
    status: number;
    reason?: string | null;
    apiStatus?: string | null;
  }) {
    super(options.message);
    this.name = "GoogleHealthApiError";
    this.status = options.status;
    this.reason = options.reason ?? null;
    this.apiStatus = options.apiStatus ?? null;
  }
}

export function parseGoogleError(status: number, bodyText: string): GoogleHealthApiError {
  let reason: string | null = null;
  let apiStatus: string | null = null;
  let message = `Google Health API request failed with HTTP ${status}`;
  try {
    const body = JSON.parse(bodyText) as {
      error?: {
        message?: string;
        status?: string;
        details?: Array<{ reason?: string }>;
      };
    };
    apiStatus = body.error?.status ?? null;
    reason = body.error?.details?.find((d) => d.reason)?.reason ?? null;
    if (body.error?.message) message = body.error.message;
  } catch {
    // Body was not JSON; keep the generic message. Never include the raw body
    // in case it contains health values or tokens.
  }
  if (reason === "ACCOUNT_NOT_LINKED" || apiStatus === "FAILED_PRECONDITION") {
    if (reason === "ACCOUNT_NOT_LINKED") {
      message =
        "ACCOUNT_NOT_LINKED: this Google account has not been signed in to the Google Health mobile app. Open the app, sign in as the same account, finish any Fitbit migration, then run npm run auth again.";
    }
  }
  return new GoogleHealthApiError({ message, status, reason, apiStatus });
}
