# WristWire

**Unofficial, read-only** connector for the [Google Health API v4](https://developers.google.com/health/about) (Fitbit and Pixel Watch data).

WristWire is **not affiliated with, endorsed by, or sponsored by Google**. It is not a medical device and is **not medical advice**. It returns raw measurements with units and timestamps. It never scores, diagnoses, estimates missing values, or writes to Google Health.

License: [Apache License 2.0](LICENSE). Copyright 2026 James Hubbard.

## Status

This repository is in **M1** (Google access proof). The current code is a local command-line proof:

- Installed-app OAuth with a loopback listener and PKCE (S256)
- Token storage outside the repo (`~/.config/wristwire/tokens.json`, mode `0600`)
- Read-only calls to `users/me/identity` and `dailyRollUp` for `steps` and `distance`

The MCP server, daily-pull CLI, and full tool set land in a later milestone. There is no npm publish and no release yet.

## How it works

You bring your own Google Cloud OAuth **Desktop** client (bring-your-own client). WristWire talks only to `accounts.google.com`, `oauth2.googleapis.com`, and `health.googleapis.com`. Tokens and the client JSON stay on your machine. Nothing is sent to a WristWire server — there isn't one.

Default scopes (all read-only):

- `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
- `https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly`
- `https://www.googleapis.com/auth/googlehealth.sleep.readonly`
- `https://www.googleapis.com/auth/googlehealth.profile.readonly`
- `https://www.googleapis.com/auth/googlehealth.settings.readonly`

## Setup

Requirements: Node.js 24 (current LTS).

1. Create a Google Cloud project, enable the Google Health API, and create an OAuth client of type **Desktop app**. The official setup guide is [Google Health API setup](https://developers.google.com/health/setup).
2. Sign in to the **Google Health** mobile app with the same Google account before the first login. Otherwise the identity call returns `ACCOUNT_NOT_LINKED`.
3. Save the downloaded client JSON as `~/.config/wristwire/google_client.json` with mode `0600`.
4. Clone this repo, run `npm ci`, then `npm run auth`.
5. Open the printed consent URL in a browser **on the same machine** that is running `npm run auth`. The redirect is `http://127.0.0.1:<port>`, so a browser on a different computer cannot complete the login.
6. After you approve access, WristWire stores tokens and can run the read proof with `npm run proof`.

If the OAuth app is still in **Testing**, Google may expire the refresh token after 7 days. Re-run `npm run auth` when that happens.

## Config paths

| File | Default path | Mode |
| --- | --- | --- |
| OAuth client JSON | `~/.config/wristwire/google_client.json` | `0600` |
| Tokens | `~/.config/wristwire/tokens.json` | `0600` |

Override with `WRISTWIRE_CLIENT_JSON` and `WRISTWIRE_TOKEN_FILE`. The civil-day timezone defaults to `America/Los_Angeles` (`WRISTWIRE_TZ`).

**Never commit** client JSON, tokens, or real health data. Test fixtures in this repo are synthetic.

## Development

```bash
npm ci
npm test
npm run typecheck
npm run secret-scan
```
