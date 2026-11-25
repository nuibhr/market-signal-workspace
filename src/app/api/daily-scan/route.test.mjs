import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'daily-scan-route-test-'));
const prevDb = process.env.DATABASE_PATH;
const prevSecret = process.env.DAILY_SCAN_CRON_SECRET;

process.env.DATABASE_PATH = join(dir, 'daily-scan.sqlite');
const { sharedDatabase } = await import('../../../storage/sqlite.mjs');
const { POST } = await import('./route.js');

test.after(() => {
  sharedDatabase().close();
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  if (prevSecret === undefined) delete process.env.DAILY_SCAN_CRON_SECRET;
  else process.env.DAILY_SCAN_CRON_SECRET = prevSecret;
  rmSync(dir, { recursive: true, force: true });
});

test('POST /api/daily-scan rejects unauthenticated and invalid bearer requests', async () => {
  process.env.DAILY_SCAN_CRON_SECRET = 'cron-secret-with-more-than-32-characters-1234';

  const noOrigin = await POST(
    new Request('http://localhost:3000/api/daily-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ market: 'thai' }),
    })
  );
  assert.equal(noOrigin.status, 403);

  const badBearer = await POST(
    new Request('http://localhost:3000/api/daily-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer wrong-token' },
      body: JSON.stringify({ market: 'thai' }),
    })
  );
  assert.equal(badBearer.status, 403);

  process.env.DAILY_SCAN_CRON_SECRET = 'short-secret';
  const shortSecret = await POST(
    new Request('http://localhost:3000/api/daily-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer short-secret' },
      body: JSON.stringify({ market: 'thai' }),
    })
  );
  assert.equal(shortSecret.status, 403);
});

test('POST /api/daily-scan allows >=32 char cron bearer trigger without cookie session', async () => {
  process.env.DAILY_SCAN_CRON_SECRET = 'cron-secret-with-more-than-32-characters-1234';
  const res = await POST(
    new Request('http://localhost:3000/api/daily-scan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer cron-secret-with-more-than-32-characters-1234',
      },
      body: JSON.stringify({ markets: ['thai', 'dr'], round: 'afternoon_1330', broadcastTelegram: false }),
    })
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.round, 'afternoon_1330');
  assert.equal(data.results.length, 2);
  assert.equal(data.results[0].telegram.reason, 'SKIPPED_BY_REQUEST');
});
