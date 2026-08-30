import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLinkedInCookies, LinkedInSessionError } from '../src/linkedin/browser-session.js';

test('browser session requires both session secrets', () => {
  assert.throws(() => buildLinkedInCookies({ liAt: 'session', jSessionId: null }), LinkedInSessionError);
});

test('browser session builds secure LinkedIn cookies without exposing values', () => {
  const cookies = buildLinkedInCookies({ liAt: 'session-value', jSessionId: 'csrf-value' });
  assert.deepEqual(cookies.map(({ name, domain, path, httpOnly, secure }) => ({ name, domain, path, httpOnly, secure })), [
    { name: 'li_at', domain: '.linkedin.com', path: '/', httpOnly: true, secure: true },
    { name: 'JSESSIONID', domain: '.linkedin.com', path: '/', httpOnly: false, secure: true }
  ]);
});
