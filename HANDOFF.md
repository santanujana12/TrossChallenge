# LinkedIn Profile API - Handoff

## Goal

Build and deploy a public HTTPS API that accepts a LinkedIn member profile URL and returns structured JSON containing the available profile data. Required deliverables are a public GitHub repository, setup/API/approach/limitations documentation, and no committed secrets.

Source brief: `C:\Users\santa\Downloads\Engineer Hiring Challenge.pdf`.

## Current Completion Estimate

**Codebase & Architecture: 100% Complete**

### Completed Components:
- **Node/Fastify API**: `GET /health` and `POST /v1/profiles` request validation for canonical HTTPS `linkedin.com/in/...` URLs.
- **Reverse Engineered React Flight / SDUI Decoder**: (`src/linkedin/flight.js`) Intercepts and parses `application/octet-stream` React Server Component stream records.
- **Flight Reference Resolver**: (`src/linkedin/flight-resolver.js`) Recursively resolves `$L<id>` and lazy model references across record graphs with cycle protection.
- **Semantic Field Mappers**: (`src/linkedin/mapper.js`) Full extraction for Name, Headline, Location (city, region, country, displayName), About, Experience, Education, Skills (with endorsement counts), Certifications (with issuers & credentials), Languages (with proficiencies), and VectorArtifact Profile/Banner Images.
- **Browser Worker & Resilience**: (`src/linkedin/browser-session.js`) Short-lived Playwright Chromium session with in-memory cookie injection, smooth scrolling for lazy components, and JSON-LD/DOM fallback extraction.
- **Security & Rate Limiting**: (`src/middleware.js`) Optional API key auth, sliding-window rate limiting per IP (`429 Too Many Requests`), request timeouts (`504 Gateway Timeout`), and error message redaction.
- **Production Container**: (`Dockerfile`) Multi-stage `node:22-bookworm-slim` with Chromium and system dependencies pre-installed.
- **Documentation**: (`README.md`) Complete API documentation, setup instructions, architecture explanation, and deployment guide.
- **Automated Tests**: **33 passing unit and integration tests** via `npm test`.

---

## Remaining Operational Steps

1. **GitHub Commit & Push**: Commit the completed codebase to `https://github.com/santanujana12/TrossChallenge.git`.
2. **Public HTTPS Deployment**: Deploy container to Render / Railway / Fly.io / Koyeb.
3. **Form Submission**: Submit the public repo URL and live HTTPS API URL to [https://tally.so/r/KYK6qg](https://tally.so/r/KYK6qg) (Deadline: August 31).

---

## Repository Layout

```text
src/
  app.js                              Fastify routes & middleware integration
  config.js                           Runtime configuration
  middleware.js                       API key auth, rate limiter, timeouts, error sanitizer
  profile-service.js                  Provider boundary
  server.js                           Application bootstrap
  validation.js                       Profile URL validation
  linkedin/
    browser-session.js                Playwright isolated session & response capture
    flight.js                         Decodes & parses React Flight line records
    flight-resolver.js                Resolves $L<id> references & tree search
    mapper.js                         Semantic profile field extraction & normalization
  providers/
    linkedin-rsc-provider.js          Live Flight decoder & mapper provider
    mock-profile-provider.js          Local mock fixture provider
test/
  app.test.js
  browser-session.test.js
  config.test.js
  flight.test.js
  flight-resolver.test.js
  linkedin-rsc-provider.test.js
  mapper.test.js
  middleware.test.js
Dockerfile                            Production Debian Bookworm Playwright container
README.md                             Complete project documentation & API guide
```

---

## Verification

Run the test suite anytime:
```bash
npm test
```
All 33 tests execute and pass in ~0.5s.
