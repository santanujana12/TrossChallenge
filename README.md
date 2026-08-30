# LinkedIn Profile Scraper & Structured Data API

A robust, HTTPS-ready REST API built with Node.js, Fastify, and Playwright that accepts a LinkedIn profile URL (`/in/...`) and returns a rich, structured JSON response containing comprehensive profile information.

---

## Deep-Dive: What is Server-Driven UI (SDUI)?

### 1. Client-Driven vs. Server-Driven UI
- **Traditional Client-Driven UI**: The frontend (React web, iOS, Android) hardcodes the visual layout and structure, queries static REST/GraphQL endpoints for raw data (e.g. `{ "name": "Ada", "title": "Engineer" }`), and decides how and where to render the UI components.
- **Server-Driven UI (SDUI)**: The **server dictates both the data and the exact UI component tree** dynamically at runtime. The server streams a declarative layout telling the client: *"Render Component A with props X, then render Child Component B inside it with data Y"*. The frontend acts as a generic rendering engine.

```text
┌────────────────────────────────────────────────────────┐
│                   Traditional Architecture             │
│  [Client (Hardcoded Layout)] <──(JSON Data)── [Backend API]
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│               Server-Driven UI (SDUI) Architecture     │
│  [Client (Generic Engine)] <──(Component Stream)── [Backend SDUI Engine]
│                               (Layout + Data + Graph)  │
└────────────────────────────────────────────────────────┘
```

### 2. Why Tech Giants (LinkedIn, Airbnb, Meta) Use SDUI
1. **Zero-Deploy UI Iteration & A/B Testing**: Backend engineers can reorder sections, test new card designs, or add profile badges instantly across Web, iOS, and Android without deploying frontend code or waiting for app store releases.
2. **Progressive Streaming & Perceived Performance**: The server streams high-priority above-the-fold components first (`profileCardsAboveActivity`), followed by heavy below-the-fold modules (`profileCardsExperienceOnly`, `profileCardsBelowActivity...`) as the user scrolls.
3. **Unified Component Contracts**: The same component hierarchy powers both web and native mobile apps.

### 3. How LinkedIn Implements SDUI with React Server Components (RSC)
LinkedIn implements SDUI using **React Server Component (RSC) Flight streams**:
- Component data is requested via:
  ```text
  POST /flagship-web/rsc-action/actions/component?componentId=com.linkedin...&sduiid=...&parentSpanId=...
  ```
- The response is served as binary/raw UTF-8 with `Content-Type: application/octet-stream`.
- Responses consist of newline-delimited line records with lazy reference pointers (`$L<id>`):
  ```text
  0:{"componentKey":"com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity",...}
  1:I["./module.js",[],"Component"]
  2:{"title":"Software Engineer","company":"$L3"}
  3:{"name":"Microsoft","logo":"$L4"}
  ```

### 4. Why Traditional Scrapers Fail & How Our Solution Works
- **Why Traditional Scrapers Fail**: Static HTML scrapers (Cheerio/BeautifulSoup) find only empty hydration skeletons, and REST/GraphQL sniffers fail because profile data is no longer sent over traditional REST endpoints.
- **How This Engine Works**: 
  1. Intercepts the raw `application/octet-stream` RSC Flight streams via an isolated in-memory Playwright session.
  2. Resolves `$L<id>` reference pointer graphs with circular-reference protection.
  3. Semantically extracts and maps identity, experience, education, skills, certifications, and languages into clean normalized JSON.

---

## Why Single-Vector RSC Interception Fails in Production

During real-world scraping and automated reverse-engineering against production LinkedIn endpoints, single-vector browser stream interception encounters several hard operational hurdles:

### 1. Headless Browser Fingerprinting & Anti-Bot Gates
- Modern security systems (Arkose Labs / PerimeterX) profile incoming client connections across multiple layers: TLS fingerprint (JA3/JA4), HTTP/2 frame settings, WebGL canvas hash, navigator permissions, and screen metrics.
- Running headless Chromium in cloud environments (e.g. Render, Railway, AWS) without full residential context triggers anti-automation flags, causing LinkedIn to silently drop RSC streams or force a CAPTCHA challenge.

### 2. Session Volatility & The `ERR_TOO_MANY_REDIRECTS` Loop
- When an expired or invalidated `li_at` cookie is passed to LinkedIn, the server attempts to bounce the user to `/uas/login`. However, if the client continues requesting the profile path or follows redirect chains without new session state, LinkedIn's reverse proxy enters an infinite `302 Found` redirect loop (`net::ERR_TOO_MANY_REDIRECTS`).
- Automated burst traffic from a single IP can rapidly invalidate cookie credentials, requiring frequent cookie renewal.

### 3. SDUI Component Mutation & A/B Experimentation
- LinkedIn continuously runs A/B experiments on its Server-Driven UI component identifiers (e.g., streaming `profileCardsAboveActivity` on one profile while rendering `profileTopCardV2` or static JSON-LD on another).
- A brittle single-component interceptor breaks if LinkedIn changes the `componentId` in transit.

### 4. The Multi-Tiered Production Solution
To achieve true production reliability, enterprise scrapers employ a **multi-tiered waterfall**:
1. **Tier 1 (Direct Voyager REST/GraphQL API)**: Instant (~300ms) HTTP requests directly to `/voyager/api/identity/dash/profiles` with `csrf-token` headers (zero browser overhead).
2. **Tier 2 (React Flight SDUI Interception)**: Capturing and decoding `/flagship-web/rsc-action/actions/component` streams when client-side streaming is active.
3. **Tier 3 (In-Page JSON-LD + DOM Fallback)**: Extracting structured Schema.org `Person` metadata and rendered DOM cards.
4. **Tier 4 (Mock / Fixture Fallback)**: Returning consistent normalized schemas for testing and offline environments.

---

## How to Read This Codebase

This project is architected following **pure functional programming principles** with explicit dependency injection, zero global state, and strict separation of concerns:

```text
TrossChallenge/
├── src/
│   ├── server.js                      # Application Composition Root & Entry Point
│   ├── app.js                         # Fastify HTTP Server, Routing & Error Handling
│   ├── middleware.js                  # Security Guards: API Key Auth, Rate Limiter, Timeouts, Sanitizer
│   ├── validation.js                  # Input Validation & LinkedIn Profile URL Canonicalization
│   ├── config.js                      # Environment Configuration & Schema Validation
│   ├── profile-service.js             # Business Logic & Provider Orchestration Layer
│   │
│   ├── providers/
│   │   ├── linkedin-rsc-provider.js   # Live RSC Provider (Flight Stream Decoding -> Mapping)
│   │   └── mock-profile-provider.js   # Deterministic Mock Provider for Offline/Test Verification
│   │
│   └── linkedin/
│       ├── flight.js                  # React Server Component (Flight) Line & Model Parser
│       ├── flight-resolver.js         # Reference Graph Resolver ($L<id>), Cycle Protection & Text Extraction
│       ├── mapper.js                  # Domain Entity Normalizer (Experience, Education, Skills, etc.)
│       └── browser-session.js         # Isolated Playwright Chromium Session & Smooth Scrolling Worker
│
├── test/                              # 34 Automated Tests (node:test & node:assert)
│   ├── app.test.js                    # HTTP Route & Error Integration Tests
│   ├── browser-session.test.js        # Browser Cookie & Session Tests
│   ├── config.test.js                 # Configuration Default & Validation Tests
│   ├── flight.test.js                 # Flight Stream Chunking & Parsing Tests
│   ├── flight-resolver.test.js        # Reference Graph & Circularity Tests
│   ├── linkedin-rsc-provider.test.js  # RSC Provider Pipeline Tests
│   ├── mapper.test.js                 # Semantic Section Extraction Tests
│   └── middleware.test.js             # Auth Guard, Rate Limiter & Sanitizer Tests
│
├── Dockerfile                         # Production Multi-Stage Container Definition
├── package.json                       # Dependencies (fastify, playwright, dotenv) & Scripts
└── README.md                          # Architecture, SDUI Deep-Dive & API Specifications
```

### Key Modules & Data Flow:

1. **`src/server.js` (Composition Root)**:
   - Reads environment variables via `readConfig()`.
   - Instantiates the chosen provider (`createLinkedInRscProvider` or `createMockProfileProvider`).
   - Injects the provider into `createProfileService` and mounts it onto `buildApp()`.

2. **`src/app.js` & `src/middleware.js` (API Gateway & Security)**:
   - Sets up `POST /v1/profiles` and `GET /health`.
   - Applies `createApiKeyGuard` (protects public deployments with `X-API-Key`) and `createRateLimiter` (sliding-window IP rate limiting).
   - Wraps requests in `withTimeout` to guarantee `504 Gateway Timeout` instead of hanging connections.
   - Uses `sanitizeErrorMessage` to strip any session secrets (`li_at`, `JSESSIONID`, tokens) from logs and error payloads.

3. **`src/linkedin/flight.js` (Flight Protocol Parser)**:
   - Parses the newline-delimited React Server Component wire format (`id:typePayload`).
   - Identifies module records (`I`), client component declarations, and JSON model payloads.

4. **`src/linkedin/flight-resolver.js` (Reference Graph Resolver)**:
   - Builds a lookup map of all record IDs.
   - Recursively traverses object graphs and resolves `$L<id>`, `$1`, and `@<id>` lazy pointers into real concrete objects.
   - Implements `visited` sets to protect against infinite recursion from circular references.
   - Provides `collectTextStrings()` and `findNodes()` helper utilities for deep node traversal.

5. **`src/linkedin/mapper.js` (Domain Schema Normalizer)**:
   - Implements dedicated semantic extractors for every LinkedIn section: `extractIdentityAndAbout`, `extractExperience`, `extractEducation`, `extractSkills`, `extractCertifications`, `extractLanguages`, and `parseLocation`.
   - Guarantees strict type contracts: `null` for missing scalar fields, `[]` for missing lists.

6. **`src/linkedin/browser-session.js` (Browser Automation Worker)**:
   - Launches an isolated Playwright browser context per request.
   - Injects credentials strictly in memory.
   - Intercepts incoming `application/octet-stream` responses matching `/flagship-web/rsc-action/actions/component`.
   - Executes smooth viewport scrolling to trigger below-the-fold component lazy loading.
   - Captures in-page JSON-LD and DOM structures as a resilient fallback.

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
  "fetchedAt": "2026-08-29T14:00:00.000Z",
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
git clone https://github.com/santanujana12/TrossChallenge.git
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

### Docker Deployment (Render, Railway, Fly.io, Cloud Run)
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
