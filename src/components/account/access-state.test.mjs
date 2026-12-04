import test from 'node:test';
import assert from 'node:assert/strict';
import { apiIssueCode, requiredAccess } from './access-state.mjs';
import { lineLoginHref, lineReturnPath } from '../../membership/return-path.mjs';

test('a LINE return accepts an in-app destination with its query and anchor', () => {
  const path = '/backtest?market=us&from=%2Fthai#backtest-hub';
  assert.equal(lineReturnPath(path), path);
  assert.equal(new URL(lineLoginHref(path), 'https://nugaom.io').searchParams.get('returnTo'), path);
  for (const invalid of ['//elsewhere.test/thai', 'https://elsewhere.test/thai', '/\\elsewhere.test/thai',
    '/api/auth/line/start', '/%2felsewhere.test/thai', '/thai\n', '/thai?token=' + 'x'.repeat(512)]) {
    assert.equal(lineReturnPath(invalid), null);
  }
});

test('structured restrictions distinguish invited guests, inactive members, VIP and data errors', () => {
  const memberCode = apiIssueCode({ error: { code: 'MEMBERSHIP_REQUIRED' } }, 403);
  assert.equal(requiredAccess(memberCode, false), 'line');
  assert.equal(requiredAccess(memberCode, true), 'member');
  assert.equal(requiredAccess(apiIssueCode({ code: 'PRO_REQUIRED' }, 403), true), 'vip');
  assert.equal(requiredAccess(apiIssueCode({}, 401), false), 'line');
  assert.equal(requiredAccess(apiIssueCode({ error: { code: 'DISPLAY_RIGHTS_NOT_CONFIRMED' } }, 403), true), null);
  assert.equal(requiredAccess(apiIssueCode({ error: { code: 'RATE_LIMITED' } }, 429), false), null);
});
