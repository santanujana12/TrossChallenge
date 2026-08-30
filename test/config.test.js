import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../src/config.js';

test('configuration applies defaults', () => {
  assert.deepEqual(readConfig({}), {
    host: '0.0.0.0',
    port: 3000,
    profileProvider: 'mock',
    apiKey: null,
    rateLimitMax: 30,
    rateLimitWindowMs: 60000,
    requestTimeoutMs: 45000,
    linkedin: { liAt: null, jSessionId: null, executablePath: undefined, headless: true }
  });
});

test('configuration rejects an invalid port', () => {
  assert.throws(() => readConfig({ PORT: 'not-a-port' }), /PORT must be/);
});

test('configuration rejects invalid operational limits', () => {
  assert.throws(() => readConfig({ RATE_LIMIT_MAX: '0' }), /RATE_LIMIT_MAX/);
  assert.throws(() => readConfig({ RATE_LIMIT_WINDOW_MS: 'invalid' }), /RATE_LIMIT_WINDOW_MS/);
  assert.throws(() => readConfig({ REQUEST_TIMEOUT_MS: '-1' }), /REQUEST_TIMEOUT_MS/);
});
