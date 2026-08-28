# LinkedIn Profile API

An HTTPS-ready API that accepts a LinkedIn member-profile URL and returns a stable, structured profile response.

## Current status

The HTTP API, validation, response contract, error handling, tests, and container configuration are complete. The development provider returns fixture data. The LinkedIn SDUI/React Flight decoder is implemented and the authenticated-provider boundary is in place; the browser session adapter and field mapper are the next work items.

## Run locally

```bash
npm install
copy .env.example .env
npm start
```

The server starts at `http://localhost:3000` by default.

## API

### `GET /health`

Returns `{ "status": "ok" }`.

### `POST /v1/profiles`

Request body:

```json
{
  "linkedinProfileUrl": "https://www.linkedin.com/in/example-person/"
}
```

Successful response shape:

```json
{
  "sourceUrl": "https://www.linkedin.com/in/example-person/",
  "fetchedAt": "2026-08-28T00:00:00.000Z",
  "profile": {
    "firstName": "Example",
    "lastName": "Candidate",
    "fullName": "Example Candidate",
    "publicIdentifier": "example-person",
    "headline": "Software Engineer",
    "location": { "country": null, "region": null, "city": null, "displayName": null },
    "about": null,
    "profilePictureUrl": null,
    "experience": [],
    "education": [],
    "skills": [],
    "certifications": [],
    "languages": []
  },
  "meta": { "provider": "mock", "partial": true }
}
```

The `profile` object is intentionally explicit: missing/undisclosed fields are `null`, while unavailable collection data is an empty array.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | Interface to bind |
| `PORT` | `3000` | HTTP port |
| `PROFILE_PROVIDER` | `mock` | Data source implementation |
| `LINKEDIN_LI_AT` | - | Authorized session cookie; required only for `linkedin-rsc` |
| `LINKEDIN_JSESSIONID` | - | Authorized session/CSRF cookie; required only for `linkedin-rsc` |
| `CHROMIUM_EXECUTABLE_PATH` | Playwright Chromium | Optional browser executable path |
| `BROWSER_HEADLESS` | `true` | Set `false` for local browser-worker debugging |

Never commit session cookies, account passwords, CSRF values, or other credentials. Store any production credentials in the deployment platform's secret manager.

## Local browser worker setup

Install the browser runtime once:

```bash
npx playwright install chromium
```

Set `PROFILE_PROVIDER=linkedin-rsc` in your local `.env`, then set `LINKEDIN_LI_AT` and `LINKEDIN_JSESSIONID` from an account you are authorized to operate. Keep these values local; do not paste them into source code, issues, logs, or chat. The browser worker uses a short-lived isolated context, injects the cookies only in memory, and captures only LinkedIn profile SDUI component responses.

## Test

```bash
npm test
```

## Deployment

The included `Dockerfile` can be deployed to any HTTPS-capable container host (for example, Render, Railway, Fly.io, or Google Cloud Run). Configure the platform to expose port `3000` or supply its port via `PORT`; terminate TLS at the hosting platform.

## Known limitations

- `mock` is only a development provider and does not query LinkedIn.
- LinkedIn profile pages currently use SDUI/React Flight component streams. Component identifiers and request context values are volatile, so the production provider will use an authenticated browser session to capture those responses rather than replaying static copied requests.
- LinkedIn's official APIs generally do not provide arbitrary, full member-profile access. The retrieval provider must be authenticated, rate-limited, observable, and used only under the account/operator's authorized terms.
- Profile fields vary by account visibility, relationship, locale, and LinkedIn's product changes. The API reports unavailable values as `null` or empty arrays.
