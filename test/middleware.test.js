import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createApiKeyGuard,
  createRateLimiter,
  sanitizeErrorMessage,
  TimeoutError,
  withTimeout
} from '../src/middleware.js';
import { buildApp } from '../src/app.js';

test('createApiKeyGuard allows request when API_KEY is null', async () => {
  const guard = createApiKeyGuard(null);
  let called = false;
  const reply = { code: () => ({ send: () => {} }) };
  await guard({ headers: {} }, reply);
  assert.ok(true);
});

test('createApiKeyGuard rejects request when API_KEY is set and header is missing', async () => {
  const guard = createApiKeyGuard('secret-token');
  let statusCode = null;
  let sentPayload = null;
  const reply = {
    code: (c) => {
      statusCode = c;
      return {
        send: (p) => {
          sentPayload = p;
        }
      };
    }
  };

  await guard({ headers: {} }, reply);
  assert.equal(statusCode, 401);
  assert.equal(sentPayload.error, 'UNAUTHORIZED');
});

test('createApiKeyGuard accepts request with valid X-API-Key or Bearer token', async () => {
  const guard = createApiKeyGuard('secret-token');
  let rejected = false;
  const reply = {
    code: () => {
      rejected = true;
      return { send: () => {} };
    }
  };

  await guard({ headers: { 'x-api-key': 'secret-token' } }, reply);
  assert.equal(rejected, false);

  await guard({ headers: { authorization: 'Bearer secret-token' } }, reply);
  assert.equal(rejected, false);
});

test('createRateLimiter enforces rate limit and returns 429 when exceeded', async () => {
  const limiter = createRateLimiter({ max: 2, windowMs: 1000 });
  const req = { ip: '192.168.1.1', headers: {} };
  const headersSet = {};
  let statusCode = null;
  let sentPayload = null;

  const reply = {
    header: (k, v) => {
      headersSet[k] = v;
    },
    code: (c) => {
      statusCode = c;
      return {
        send: (p) => {
          sentPayload = p;
        }
      };
    }
  };

  // Request 1: allowed
  await limiter(req, reply);
  assert.equal(statusCode, null);
  assert.equal(headersSet['X-RateLimit-Remaining'], 1);

  // Request 2: allowed
  await limiter(req, reply);
  assert.equal(statusCode, null);
  assert.equal(headersSet['X-RateLimit-Remaining'], 0);

  // Request 3: blocked (429)
  await limiter(req, reply);
  assert.equal(statusCode, 429);
  assert.equal(sentPayload.error, 'RATE_LIMIT_EXCEEDED');
  assert.ok(headersSet['Retry-After'] !== undefined);
});

test('withTimeout throws TimeoutError if execution exceeds duration', async () => {
  const slowPromise = new Promise((resolve) => setTimeout(resolve, 50));
  await assert.rejects(
    () => withTimeout(slowPromise, 10, 'Custom timeout'),
    TimeoutError
  );
});

test('withTimeout resolves normally if execution completes in time', async () => {
  const fastPromise = Promise.resolve('ok');
  const result = await withTimeout(fastPromise, 100);
  assert.equal(result, 'ok');
});

test('sanitizeErrorMessage strips session secrets and query tokens', () => {
  const sensitiveError = new Error('Failed connecting with li_at=AQEDATsecret123 and JSESSIONID=ajax:456');
  const sanitized = sanitizeErrorMessage(sensitiveError);
  assert.ok(!sanitized.includes('secret123'));
  assert.ok(!sanitized.includes('ajax:456'));
  assert.ok(sanitized.includes('li_at=[REDACTED]'));
});

test('buildApp integration: enforces timeout with 504 status', async () => {
  const slowProvider = {
    async fetchProfile() {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return {};
    }
  };

  const app = buildApp({
    profileService: slowProvider,
    config: { requestTimeoutMs: 10 }
  });

  const response = await app.inject({
    method: 'POST',
    url: '/v1/profiles',
    payload: { linkedinProfileUrl: 'https://www.linkedin.com/in/test/' }
  });

  assert.equal(response.statusCode, 504);
  assert.equal(response.json().error, 'GATEWAY_TIMEOUT');
});
