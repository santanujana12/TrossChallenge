import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../src/app.js';

function makeApp() {
  return buildApp({
    profileService: {
      async fetchProfile(url) {
        return { sourceUrl: url, profile: { fullName: 'Test Person' }, meta: { provider: 'test', partial: false } };
      }
    }
  });
}

test('health endpoint responds', async (t) => {
  const app = makeApp();
  t.after(() => app.close());
  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});

test('profile endpoint validates and passes a canonical LinkedIn URL to the provider', async (t) => {
  const app = makeApp();
  t.after(() => app.close());
  const response = await app.inject({
    method: 'POST',
    url: '/v1/profiles',
    payload: { linkedinProfileUrl: 'https://www.linkedin.com/in/test-person?trk=public' }
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().sourceUrl, 'https://www.linkedin.com/in/test-person?trk=public');
});

test('profile endpoint rejects non-profile LinkedIn URLs', async (t) => {
  const app = makeApp();
  t.after(() => app.close());
  const response = await app.inject({ method: 'POST', url: '/v1/profiles', payload: { linkedinProfileUrl: 'https://www.linkedin.com/feed/' } });
  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error, 'VALIDATION_ERROR');
});
