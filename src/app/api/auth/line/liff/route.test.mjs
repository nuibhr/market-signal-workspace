import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'nugaom-liff-route-'));
const prevEnv = {
  DATABASE_PATH: process.env.DATABASE_PATH,
  SESSION_SECRET: process.env.SESSION_SECRET,
  PORTFOLIO_HASH_SECRET: process.env.PORTFOLIO_HASH_SECRET,
  LINE_CHANNEL_ID: process.env.LINE_CHANNEL_ID,
  LINE_CHANNEL_SECRET: process.env.LINE_CHANNEL_SECRET,
  LINE_REDIRECT_URI: process.env.LINE_REDIRECT_URI,
  LINE_LIFF_ID: process.env.LINE_LIFF_ID,
};

process.env.DATABASE_PATH = join(tempDir, 'liff.sqlite');
process.env.SESSION_SECRET = 'liff-test-session-secret-value-'.repeat(2);
process.env.PORTFOLIO_HASH_SECRET = 'liff-test-portfolio-hash-secret-'.repeat(2);
process.env.LINE_CHANNEL_ID = '2011817257';
process.env.LINE_CHANNEL_SECRET = 'test-line-secret-value';
process.env.LINE_REDIRECT_URI = 'http://localhost:3000/api/auth/line/callback';
process.env.LINE_LIFF_ID = '2011817257-AbCdEf12';

const { GET, handleLiffPost } = await import('./route.js');
const { isLineBrowser } = await import('../../../../../membership/liff-client.mjs');

test.after(() => {
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(tempDir, { recursive: true, force: true });
});

test('isLineBrowser detects LINE WebView UA and LIFF query parameters accurately', () => {
  assert.equal(isLineBrowser('Mozilla/5.0 (iPhone) Line/14.2.0 Safari/604.1', ''), true);
  assert.equal(isLineBrowser('Mozilla/5.0 Chrome/120.0', '?liff.state=%2Fdr'), true);
  assert.equal(isLineBrowser('Mozilla/5.0 Chrome/120.0', ''), false);
});

test('GET /api/auth/line/liff returns enabled flag and liffId when configured', async () => {
  const res = await GET(new Request('http://localhost:3000/api/auth/line/liff'));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.enabled, true);
  assert.equal(data.liffId, '2011817257-AbCdEf12');
  assert.equal(data.authenticated, false);
});

test('POST /api/auth/line/liff enforces same-origin, validates idToken, and rejects spoofed LINE identity', async () => {
  // Invalid origin
  const badOrigin = await handleLiffPost(
    new Request('http://localhost:3000/api/auth/line/liff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ idToken: 'a.b.c' }),
    })
  );
  assert.equal(badOrigin.status, 403);

  // Malformed token
  const badTok = await handleLiffPost(
    new Request('http://localhost:3000/api/auth/line/liff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ idToken: 'not-a-jwt' }),
    })
  );
  assert.equal(badTok.status, 400);

  // Spoofed audience rejected
  const wrongAud = await handleLiffPost(
    new Request('http://localhost:3000/api/auth/line/liff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ idToken: 'head.body.sig' }),
    }),
    {
      fetcher: async () =>
        Response.json({
          iss: 'https://access.line.me',
          aud: '9999999999',
          sub: 'Uaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          exp: Math.floor(Date.now() / 1000) + 3600,
          name: 'Spoofed',
        }),
    }
  );
  assert.equal(wrongAud.status, 401);
});

test('POST /api/auth/line/liff verifies LINE ID token and sets HttpOnly session cookie', async () => {
  const res = await handleLiffPost(
    new Request('http://localhost:3000/api/auth/line/liff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ idToken: 'valid.jwt.token' }),
    }),
    {
      fetcher: async () =>
        Response.json({
          iss: 'https://access.line.me',
          aud: '2011817257',
          sub: 'U1234567890abcdef1234567890abcdef',
          exp: Math.floor(Date.now() / 1000) + 3600,
          name: 'หนุ่มนักออม LIFF',
          picture: 'https://profile.line-scdn.net/test-avatar',
        }),
    }
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.member.displayName, 'หนุ่มนักออม LIFF');
  const setCookie = res.headers.get('set-cookie') || '';
  assert.match(setCookie, /nugaom_session=/);
  assert.match(setCookie, /HttpOnly/i);
});
