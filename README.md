# LinkedIn Profile Scraper & Structured Data API

A robust, HTTPS-ready REST API built with Node.js, Fastify, and Playwright that accepts a LinkedIn profile URL (`/in/...`) and returns a rich, structured JSON response containing comprehensive profile information.

---

## Features

- **Reverse Engineered React Flight / SDUI Parser**: Intercepts and decodes LinkedIn's Server-Driven UI (SDUI) React Server Component (`application/octet-stream`) Flight wire streams.
- **Reference Graph Resolution**: Safely resolves `$L<id>` and lazy references with circular-reference protection to reconstruct complete object trees.
- **Comprehensive Profile Extraction**:
  - **Identity & Header**: First name, last name, full name, public identifier, headline, structured location (`city`, `region`, `country`, `displayName`), profile picture, and background banner image.
  - **About Section**: Clean summary and narrative text.
  - **Experience**: Titles, company names, company logos, employment types, locations, start/end dates, durations, and role descriptions.
  - **Education**: School names, degrees, fields of study, start/end dates, grades, activities, and descriptions.
  - **Skills**: Skill names and endorsement counts.
  - **Certifications**: Credential names, issuing authorities, issue/expiration dates, credential IDs, and URLs.
  - **Languages**: Language names and proficiency levels.
- **Resilient Dual-Source Extraction**: Combines React Flight component decoding with in-page JSON-LD / DOM fallback extraction.
- **Security & Safety**:
  - In-memory short-lived browser contexts (zero credentials written to disk).
  - Optional API Key authentication via `X-API-Key` or `Authorization: Bearer <key>`.
  - Built-in sliding-window rate limiting per client IP.
  - Automatic error sanitization to ensure tokens and cookies are never leaked in logs or API errors.
  - Request timeout protection with `504 Gateway Timeout`.
- **Production Container Ready**: Includes a multi-stage `Dockerfile` with Chromium and system dependencies pre-configured for one-click deployment on Render, Railway, Fly.io, or Google Cloud Run.

---

## Reverse Engineering Approach

### 1. The Challenge with Modern LinkedIn Profiles
Modern LinkedIn profile pages no longer rely on simple public HTML scraping or static GraphQL REST endpoints. Profile cards are rendered using **React Server Components (RSC) / Server-Driven UI (SDUI)** streaming over HTTP POST requests to:

```text
POST /flagship-web/rsc-action/actions/component?componentId=...&sduiid=...&parentSpanId=...
```

The response header is `Content-Type: application/octet-stream` containing newline-delimited React Flight records:
```text
0:{"componentKey":"com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity",...}
1:I["./module.js",[],"Component"]
2:{"title":"Software Engineer","company":"$L3"}
```

### 2. The Solution Architecture
1. **Isolated Browser Worker**: A short-lived Playwright Chromium instance is initialized with in-memory session cookies (`li_at` and `JSESSIONID`).
2. **Smooth Page Traversal**: The worker navigates to the target profile URL and performs controlled viewport scrolling to trigger lazy loading of below-the-fold component streams.
3. **Flight Stream Interception**: Intercepts raw `application/octet-stream` responses corresponding to:
   - `profileCardsAboveActivity` (Identity, headline, about, top skills, images)
   - `profileCardsExperienceOnly` (Full work history and positions)
   - `profileCardsBelowActivityPart1WithoutExp` (Education, certifications, projects)
   - `profileCardsBelowActivity...` (Skills, languages, interests)
4. **Reference Resolution & Semantic Mapping**: Resolves lazy reference pointers (`$L<id>`) into coherent trees, parses LinkedIn VectorArtifact image models, and normalizes fields into the standardized JSON response contract.

---

## API Documentation

### `GET /health`
Health check endpoint to verify server status.

**Response (`200 OK`)**:
```json
{
  "status": "ok"
}
```

---

### `POST /v1/profiles`
Fetches and structures LinkedIn profile data.

#### Headers
| Header | Type | Description |
| --- | --- | --- |
| `Content-Type` | `application/json` | Required |
| `X-API-Key` | `string` | Optional (Required if `API_KEY` is set in server environment) |
| `Authorization` | `string` | Optional (`Bearer <API_KEY>`) |

#### Request Body
```json
{
  "linkedinProfileUrl": "https://www.linkedin.com/in/satyanadella/"
}
```

#### Response (`200 OK`)
```json
{
  "sourceUrl": "https://www.linkedin.com/in/satyanadella/",
  "fetchedAt": "2026-08-28T22:00:00.000Z",
  "profile": {
    "firstName": "Satya",
    "lastName": "Nadella",
    "fullName": "Satya Nadella",
    "publicIdentifier": "satyanadella",
    "headline": "Chairman and CEO at Microsoft",
    "location": {
      "country": "United States",
      "region": "Washington",
      "city": "Redmond",
      "displayName": "Redmond, Washington, United States"
    },
    "about": "Chairman and CEO at Microsoft...",
    "profilePictureUrl": "https://media.licdn.com/dms/image/v2/...",
    "bannerPictureUrl": "https://media.licdn.com/dms/image/v2/...",
    "experience": [
      {
        "title": "Chairman and CEO",
        "companyName": "Microsoft",
        "companyLogoUrl": "https://media.licdn.com/dms/image/v2/...",
        "employmentType": "Full-time",
        "location": "Redmond, WA",
        "startDate": "Feb 2014",
        "endDate": "Present",
        "dateRange": "Feb 2014 - Present",
        "duration": "10 yrs 8 mos",
        "description": "Leading Microsoft's mission to empower every person and organization..."
      }
    ],
    "education": [
      {
        "schoolName": "The University of Chicago Booth School of Business",
        "degreeName": "Master of Business Administration - MBA",
        "fieldOfStudy": "Business",
        "startDate": "1994",
        "endDate": "1996",
        "dateRange": "1994 - 1996",
        "grade": null,
        "activities": null,
        "description": null,
        "schoolLogoUrl": "https://media.licdn.com/dms/image/v2/..."
      }
    ],
    "skills": [
      {
        "name": "Cloud Computing",
        "endorsementCount": 99
      },
      {
        "name": "Enterprise Software",
        "endorsementCount": 85
      }
    ],
    "certifications": [
      {
        "name": "Executive Leadership",
        "authority": "Microsoft",
        "issueDate": "2015",
        "expirationDate": null,
        "credentialId": null,
        "credentialUrl": null,
        "logoUrl": null
      }
    ],
    "languages": [
      {
        "name": "English",
        "proficiency": "Native or bilingual proficiency"
      },
      {
        "name": "Telugu",
        "proficiency": "Native or bilingual proficiency"
      }
    ]
  },
  "meta": {
    "provider": "linkedin-rsc",
    "partial": false,
    "capturedComponentCount": 6,
    "stats": {
      "experienceCount": 3,
      "educationCount": 2,
      "skillsCount": 12,
      "certificationsCount": 1,
      "languagesCount": 2
    }
  }
}
```

#### Error Responses
- **`400 Bad Request`**: When `linkedinProfileUrl` is invalid, non-HTTPS, or not a member profile URL (`/in/...`).
- **`401 Unauthorized`**: When `API_KEY` is configured on the server and the client does not provide a matching key.
- **`429 Too Many Requests`**: When the client IP exceeds the configured request rate limit (`Retry-After` header included).
- **`502 Bad Gateway`**: When LinkedIn blocks the session, the account session is invalid/expired, or the profile is private/unavailable.
- **`504 Gateway Timeout`**: When profile retrieval exceeds the configured `REQUEST_TIMEOUT_MS`.

---

## Local Setup & Development

### 1. Prerequisites
- Node.js >= 20
- npm

### 2. Installation
```bash
# Clone the repository
git clone <your-repo-url>
cd TrossChallenge

# Install dependencies
npm install

# Install Playwright browser dependencies (for live provider)
npx playwright install chromium
```

### 3. Environment Configuration
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Edit `.env`:
```env
PORT=3000
HOST=0.0.0.0

# Use 'mock' for local offline testing, or 'linkedin-rsc' for live scraping
PROFILE_PROVIDER=mock

# Required only if PROFILE_PROVIDER=linkedin-rsc:
LINKEDIN_LI_AT=your_li_at_cookie_value
LINKEDIN_JSESSIONID=your_jsessionid_cookie_value

# Optional security and rate limits
API_KEY=
RATE_LIMIT_MAX=30
RATE_LIMIT_WINDOW_MS=60000
REQUEST_TIMEOUT_MS=45000
BROWSER_HEADLESS=true
```

### 4. Running the Server
```bash
# Development mode with hot reload
npm run dev

# Production mode
npm start
```

### 5. Running Automated Tests
```bash
npm test
```
The suite includes **33 unit and integration tests** covering routing, validation, React Flight decoding, reference resolution, semantic mapping, rate limiting, and timeout handling.

---

## Production Deployment

### Option A: Docker Deployment (Render, Railway, Fly.io, Cloud Run)
The included `Dockerfile` is based on Debian Bookworm Slim with Chromium and system libraries pre-installed.

1. **Deploy to Render / Railway / Fly.io / GCP Cloud Run**:
   - Point your deployment to the GitHub repository.
   - Set environment variables in the provider's dashboard:
     - `PROFILE_PROVIDER=linkedin-rsc`
     - `LINKEDIN_LI_AT=<your_cookie>`
     - `LINKEDIN_JSESSIONID=<your_cookie>`
     - `API_KEY=<your_chosen_api_key>` (Optional, recommended for public endpoints)
     - `PORT=3000` (or the platform's default)
2. **Verify Public HTTPS Endpoint**:
   ```bash
   curl -X POST "https://your-app.onrender.com/v1/profiles" \
     -H "Content-Type: application/json" \
     -H "X-API-Key: your_chosen_api_key" \
     -d '{"linkedinProfileUrl": "https://www.linkedin.com/in/example-person/"}'
   ```

---

## Known Limitations & Best Practices

1. **Session Volatility**: LinkedIn sessions (`li_at`) expire periodically or if security checkpoints (2FA / CAPTCHA) are triggered. When expired, the API safely returns `502 Bad Gateway` without leaking secrets. Session secrets should be renewed in the deployment platform's secret manager.
2. **LinkedIn Rate Limits**: Repeated, high-frequency requests from a single account can result in temporary throttling. It is recommended to keep `RATE_LIMIT_MAX` conservative (e.g. 15-30 requests per minute) and use a dedicated service account.
3. **Data Availability**: Information visibility depends on the privacy settings of the target LinkedIn member and the connection degree with the authenticated session account. Fields not disclosed by the user are returned as `null` (scalars) or `[]` (arrays).
4. **Legal & Terms Notice**: This project is built as an engineering demonstration for the hiring challenge. Ensure any live deployment complies with applicable terms of service and laws.
