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
