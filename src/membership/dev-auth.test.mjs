import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server.js';

const dir = mkdtempSync(join(tmpdir(), 'dev-auth-'));
process.env.DATABASE_PATH = join(dir, 'fixture.sqlite');
process.env.SESSION_SECRET = 'fixture-session-secret-at-least-32-characters';

const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { storage } = await import('../storage/database.mjs');
const { GET, POST, DELETE } = await import('../app/api/auth/dev/route.js');
const { sessionMember, isAdmin, getBrokerStaffRole } = await import('./store.mjs');
const { getAffiliateProfile } = await import('./affiliates.mjs');
const { membershipFor } = await import('./rights.mjs');
const { SESSION_COOKIE, secureCookie } = await import('./server.mjs');
const { isLocalDevHeaders, isLocalDevRequest } = await import('./dev-mode-policy.mjs');

test.after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

function makeReq(method, body, { cookie = '', origin = 'http://localhost:3000', url = 'http://localhost:3000/api/auth/dev', host = 'localhost:3000', extraHeaders = {} } = {}) {
  return new NextRequest(url, {
    method,
    headers: {
      host,
      origin,
      'content-type': 'application/json',
      ...(cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {}),
      ...extraHeaders,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function cookieValue(setCookieHeader, name) {
  const m = String(setCookieHeader || '').match(new RegExp(`${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

test('local dev policy blocks production, HTTPS, D1, and non-loopback hosts', () => {
  const localEnv = { LOCAL_DEV_MODE: 'true', APP_ORIGIN: 'http://localhost:3000' };
  assert.equal(isLocalDevRequest(makeReq('GET'), localEnv), true);
  assert.equal(isLocalDevRequest(makeReq('GET', null, { url: 'http://127.0.0.1:3000/api/auth/dev', host: '127.0.0.1:3000' }), { LOCAL_DEV_MODE: 'true' }), true);

  // Disabled when flag is false or missing
  assert.equal(isLocalDevRequest(makeReq('GET'), { LOCAL_DEV_MODE: 'false', APP_ORIGIN: 'http://localhost:3000' }), false);
  // Blocked on D1 / cloudflare
  assert.equal(isLocalDevRequest(makeReq('GET'), { ...localEnv, STORAGE_PROVIDER: 'd1' }), false);
  assert.equal(isLocalDevRequest(makeReq('GET'), { ...localEnv, STORAGE_PROVIDER: 'd1-http' }), false);
  // Blocked when APP_ORIGIN is public https
  assert.equal(isLocalDevRequest(makeReq('GET'), { LOCAL_DEV_MODE: 'true', APP_ORIGIN: 'https://nugaom.com' }), false);
  // Blocked when request protocol or forwarded headers are non-local / https
  assert.equal(isLocalDevRequest(makeReq('GET', null, { url: 'https://nugaom.com/api/auth/dev', host: 'nugaom.com' }), { LOCAL_DEV_MODE: 'true' }), false);
  assert.equal(isLocalDevRequest(makeReq('GET', null, { extraHeaders: { 'x-forwarded-host': 'nugaom.com' } }), localEnv), false);
  assert.equal(isLocalDevRequest(makeReq('GET', null, { extraHeaders: { 'x-forwarded-proto': 'https' } }), localEnv), false);

  // Server component header guard
  assert.equal(isLocalDevHeaders(new Headers({ host: 'localhost:3000' }), localEnv), true);
  assert.equal(isLocalDevHeaders(new Headers({ host: 'nugaom.com' }), { LOCAL_DEV_MODE: 'true' }), false);
  assert.equal(isLocalDevHeaders(new Headers({ host: 'localhost:3000', 'x-forwarded-proto': 'https' }), localEnv), false);
});

test('secureCookie omits Secure on local HTTP loopback even in production NODE_ENV, and enforces Secure on HTTPS/public', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAppOrigin = process.env.APP_ORIGIN;
  const prevStorage = process.env.STORAGE_PROVIDER;
  try {
    process.env.NODE_ENV = 'production';
    process.env.APP_ORIGIN = 'http://localhost:3000';
    delete process.env.STORAGE_PROVIDER;
    assert.equal(secureCookie(makeReq('POST')), false);

    // Public HTTPS or forwarded HTTPS always sets Secure
    assert.equal(secureCookie(makeReq('POST', null, { extraHeaders: { 'x-forwarded-proto': 'https' } })), true);
    process.env.APP_ORIGIN = 'https://nugaom.com';
    assert.equal(secureCookie(makeReq('POST')), true);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevNodeEnv;
    if (prevAppOrigin === undefined) delete process.env.APP_ORIGIN; else process.env.APP_ORIGIN = prevAppOrigin;
    if (prevStorage === undefined) delete process.env.STORAGE_PROVIDER; else process.env.STORAGE_PROVIDER = prevStorage;
  }
});

test('POST /api/auth/dev rejects when disabled and issues real non-demo sessions when local dev enabled', async () => {
  const keys = [
    'LOCAL_DEV_MODE', 'APP_ORIGIN', 'ADMIN_LINE_IDS',
    'BROKER_050_KAIJA_ADMIN_LINE_IDS', 'BROKER_050_MIRA_ADMIN_LINE_IDS',
    'BROKER_050_ADMIN_LINE_IDS', 'BROKER_022_ADMIN_LINE_IDS', 'BROKER_003_ADMIN_LINE_IDS',
  ];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));

  try {
    delete process.env.LOCAL_DEV_MODE;
    assert.equal((await GET(makeReq('GET'))).status, 404);
    assert.equal((await POST(makeReq('POST', { profile: 'super_admin' }))).status, 404);

    process.env.LOCAL_DEV_MODE = 'true';
    process.env.APP_ORIGIN = 'http://localhost:3000';
    process.env.ADMIN_LINE_IDS = 'U778899aabbccddeeff00112233445566';
    process.env.BROKER_050_KAIJA_ADMIN_LINE_IDS = 'U050a1a10500500500500500500500501';
    process.env.BROKER_050_MIRA_ADMIN_LINE_IDS = 'U050b2b20500500500500500500500502';

    // Cross-origin CSRF blocked
    const badOrigin = await POST(makeReq('POST', { profile: 'super_admin' }, { origin: 'https://evil.example' }));
    assert.equal(badOrigin.status, 403);

    // 1. Super Admin -> real session + full admin + PRO VIP
    const adminRes = await POST(makeReq('POST', { profile: 'super_admin' }));
    assert.equal(adminRes.status, 200);
    const adminData = await adminRes.json();
    assert.equal(adminData.redirect, '/admin');
    const adminToken = cookieValue(adminRes.headers.get('set-cookie'), SESSION_COOKIE);
    assert.ok(adminToken);
    const adminMember = await sessionMember(adminToken);
    assert.equal(isAdmin(adminMember), true);
    assert.equal(membershipFor(adminMember).tier, 'subscriber');

    // 2. ASL Kaija subteam staff
    const kaijaRes = await POST(makeReq('POST', { profile: 'asl_kaija' }));
    assert.equal(kaijaRes.status, 200);
    const kaijaMember = await sessionMember(cookieValue(kaijaRes.headers.get('set-cookie'), SESSION_COOKIE));
    assert.equal(getBrokerStaffRole(kaijaMember)?.brokerTeam, 'kaija');

    // 3. ASL Mira & Toke subteam staff
    const miraRes = await POST(makeReq('POST', { profile: 'asl_mira' }));
    assert.equal(miraRes.status, 200);
    const miraMember = await sessionMember(cookieValue(miraRes.headers.get('set-cookie'), SESSION_COOKIE));
    assert.equal(getBrokerStaffRole(miraMember)?.brokerTeam, 'mira');

    const tokeRes = await POST(makeReq('POST', { profile: 'asl_toke' }));
    assert.equal(tokeRes.status, 200);
    const tokeMember = await sessionMember(cookieValue(tokeRes.headers.get('set-cookie'), SESSION_COOKIE));
    assert.equal(getBrokerStaffRole(tokeMember)?.brokerTeam, 'toke');

    // 4. Affiliate partner 30%
    const affRes = await POST(makeReq('POST', { profile: 'affiliate' }));
    assert.equal(affRes.status, 200);
    const affMember = await sessionMember(cookieValue(affRes.headers.get('set-cookie'), SESSION_COOKIE));
    const affProfile = await getAffiliateProfile(affMember);
    assert.equal(affProfile?.code, 'DEV_PARTNER');
    assert.equal(affProfile?.status, 'active');

    // 5. Real customer states: VIP -> Trial -> New
    const vipRes = await POST(makeReq('POST', { profile: 'customer_vip' }));
    assert.equal(vipRes.status, 200);
    const vipMember = await sessionMember(cookieValue(vipRes.headers.get('set-cookie'), SESSION_COOKIE));
    assert.equal(membershipFor(vipMember).tier, 'subscriber');
    assert.equal(membershipFor(vipMember).capabilities.telegramVip, true);

    const newRes = await POST(makeReq('POST', { profile: 'customer_new' }));
    assert.equal(newRes.status, 200);
    const newToken = cookieValue(newRes.headers.get('set-cookie'), SESSION_COOKIE);
    const newMember = await sessionMember(newToken);
    assert.equal(membershipFor(newMember).tier, 'onboarding');

    // 6. DELETE logs out and revokes token
    const delRes = await DELETE(makeReq('DELETE', null, { cookie: newToken }));
    assert.equal(delRes.status, 200);
    assert.equal(await sessionMember(newToken), null);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
});
