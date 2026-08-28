# LinkedIn Profile API - Handoff

## Goal

Build and deploy a public HTTPS API that accepts a LinkedIn member profile URL and returns structured JSON containing the available profile data. Required deliverables are a public GitHub repository, setup/API/approach/limitations documentation, and no committed secrets.

Source brief: `C:\Users\santa\Downloads\Engineer Hiring Challenge.pdf`.

## Current completion estimate

Approximately 35% complete.

Completed:

- Node/Fastify API foundation.
- `POST /v1/profiles` request validation for HTTPS `linkedin.com/in/...` URLs.
- `GET /health` endpoint.
- Initial response schema.
- Mock data provider.
- Docker/README/.env baseline.
- React Flight/LinkedIn SDUI stream decoder.
- Authenticated browser-session boundary using Playwright.
- Automated tests: **10 passing** via `npm test`.

Not complete:

- Live profile field mapper.
- Full end-to-end authenticated browser test.
- API authentication, rate limiting, and observability.
- Production browser Docker image and public HTTPS deployment.
- GitHub repository commit/push and final README polish.

## Repository layout

```text
src/
  app.js                              Fastify routes
  config.js                           Runtime configuration
  server.js                           Startup/provider selection
  profile-service.js                  Provider boundary
  linkedin/
    flight.js                         Decodes/parses React Flight streams
    browser-session.js                Playwright session and response capture
  providers/
    mock-profile-provider.js          Local fixture provider
    linkedin-rsc-provider.js          Captured-component provider (mapper pending)
test/
  app.test.js
  browser-session.test.js
  config.test.js
  flight.test.js
```

## API today

### `GET /health`

Returns:

```json
{ "status": "ok" }
```

### `POST /v1/profiles`

Request:

```json
{
  "linkedinProfileUrl": "https://www.linkedin.com/in/example-person/"
}
```

`PROFILE_PROVIDER=mock` is the default and returns a fixture response.

`PROFILE_PROVIDER=linkedin-rsc` captures real LinkedIn SDUI component responses but still returns an empty normalized profile plus component diagnostics. It is intentionally not a finished scraper yet.

## Key reverse-engineering findings

LinkedIn's current profile page in the captured session is not primarily served by the GraphQL calls initially observed. The GraphQL requests in the HAR were messaging/settings requests and were not profile data.

Profile UI data arrived through requests like:

```text
POST /flagship-web/rsc-action/actions/component?componentId=...&sduiid=...&parentSpanId=...
```

Responses have `Content-Type: application/octet-stream`. DevTools therefore showed a hex viewer, but the response is neither encrypted nor hex-encoded. The bytes decode as UTF-8 React Server Components / React Flight line records, e.g. `1:I[...]`.

Do **not** replay static captured requests. `sduiid`, `parentSpanId`, and related context are ephemeral/session-bound. The selected approach is to load the profile in an authenticated short-lived browser context and capture LinkedIn's own component responses.

Observed component mapping:

| Component ID suffix | Content |
| --- | --- |
| `profileCardsAboveActivity` | Core profile, About, top skills, Featured, Services, highlights |
| `profileCardsExperienceOnly` | Experience |
| `profileCardsBelowActivityPart1WithoutExp` | Education, certifications, projects, volunteer experience, connected accounts |
| `profileCardsBelowActivityPart2` | Recommendations |
| `profileCardsBelowActivityPart3` | Courses, honors, patents, publications, test scores |
| `profileCardsBelowActivityPart5` | Interests |
| `profileCardsBelowActivityPart6` | Volunteer causes |
| `profileCardsActivity` | Activity/posts; not needed for the initial challenge scope |

The user supplied Base64 DevTools copies of representative responses. They live only in Codex attachment directories and must **not** be copied into this repository because they include real profile content.

## Local setup

```powershell
cd C:\Users\santa\Desktop\TrossChallenge
npm install
npm test
Copy-Item .env.example .env
```

Install the Playwright browser runtime once in the user's normal local terminal:

```powershell
npx playwright install chromium
```

The agent sandbox attempted this download but could not complete it. An incomplete temporary Playwright download lock was removed from `node_modules`; no user files were deleted.

## Secret configuration

In local `.env` only:

```env
PORT=3000
HOST=0.0.0.0
PROFILE_PROVIDER=linkedin-rsc
LINKEDIN_LI_AT=...
LINKEDIN_JSESSIONID=...
BROWSER_HEADLESS=true
```

`li_at` and `JSESSIONID` are from an authorized LinkedIn session. They must never be pasted into chat, logged, committed, added to a HAR, or placed in source files. `.env` is Git-ignored. In production, use a deployment secret manager.

## Current implementation details

### `src/linkedin/flight.js`

- `decodeFlightDataUrl(dataUrl)` decodes DevTools' `data:application/octet-stream;base64,...` output.
- `parseFlightStream(stream)` splits Flight line records and parses module/model records.
- `componentNameFromRequestUrl(url)` reads the `componentId` query parameter.
- `findComponentNames(records)` identifies LinkedIn component identifiers without needing to log profile content.

### `src/linkedin/browser-session.js`

- Uses Playwright Chromium.
- Builds `li_at` and `JSESSIONID` cookies only in memory.
- Opens a clean browser context, visits the target URL, and captures octet-stream component responses.
- Detects login redirection and returns a controlled `LinkedInSessionError`.
- Does not persist cookies, browser profiles, headers, or response bodies.

### `src/providers/linkedin-rsc-provider.js`

- Calls `browserSession.captureProfileComponents()`.
- Produces structural diagnostics only.
- The semantic mapper is intentionally pending.

## Recommended next implementation sequence

1. Run `npx playwright install chromium` locally.
2. Add the session values to the local `.env` without sharing them.
3. Temporarily test browser capture on a profile the operator is authorized to access.
4. Implement a Flight reference resolver: Flight objects use `$L<hex-id>` references between records. Resolve them safely, with cycle protection.
5. Implement component mappers:
   - `profileCardsAboveActivity`: profile name, headline, location, about, image, top skills.
   - `profileCardsExperienceOnly`: title, company, dates, location, description, company image.
   - `profileCardsBelowActivityPart1WithoutExp`: education and certifications.
   - Inspect Part 4 and Part 7 if languages/full skills are not represented in the first three components.
6. Wire the mapper into `LinkedInRscProvider.getProfile()` and set `meta.partial` based on observed sections.
7. Add an integration test that uses recorded, **redacted synthetic fixtures** only. Never commit real LinkedIn responses.
8. Add API-key middleware, basic per-key/IP rate limiting, request timeout, and redacted error logging.
9. Change Docker from `node:22-alpine` to a Playwright-compatible production image or install compatible Chromium dependencies. Document memory/concurrency needs; begin with one browser worker per process.
10. Deploy to a public HTTPS host and verify from an external client.
11. Initialize/push the public GitHub repository, confirm `git status` has no `.env` or recorded profiles, and complete README with real deployment instructions and known limitations.

## Manual validation checklist

For one authorized test profile, compare API output against LinkedIn's visible profile:

- Name, headline, location, About text.
- Each experience item's title, company, dates, location, description.
- Education and certifications.
- Skills and languages when visible.
- Profile image URL only if available.
- Missing/unavailable fields must be `null`; missing lists must be `[]`.

Also test:

- Invalid/non-LinkedIn/non-`/in/` URL returns HTTP 400.
- Expired/missing session produces a safe error without leaking secrets.
- Private/unavailable profile produces a safe error.
- No raw Flight payload, cookie, CSRF token, URL query secret, or profile response is present in logs.

## Important limitations and safety notes

- LinkedIn's product/API behavior can change at any time; component IDs, Flight format, and UI field placement must be treated as unstable.
- The solution must be used only with credentials, profiles, and collection behavior the operator is authorized to use, and in line with applicable LinkedIn terms and law.
- Do not expose the endpoint publicly without authentication/rate limiting: it could otherwise be abused to query profiles or consume the account session.
- The current Dockerfile is adequate for the mock API but not yet for Playwright/Chromium.
