import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'v1-scanner-bridge-test-'));
const prevEnv = {
  DATABASE_PATH: process.env.DATABASE_PATH,
  STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
  SCANNER_BRIDGE_SECRET: process.env.SCANNER_BRIDGE_SECRET,
};

process.env.DATABASE_PATH = join(dir, 'bridge.sqlite');
process.env.STORAGE_PROVIDER = 'sqlite';
process.env.SCANNER_BRIDGE_SECRET = 'internal-scanner-bridge-secret-value-1234567890';

const { sharedDatabase } = await import('../../../storage/sqlite.mjs');
const { createScannerClient } = await import('../../../scanner/client.mjs');
const { POST } = await import('./route.js');

test.after(() => {
  sharedDatabase().close();
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(dir, { recursive: true, force: true });
});

test('VPS SQLite /v1/scanner bridge authenticates bearer secret, fences lease, and persists scanner queries', async () => {
  const unauth = await POST(
    new Request('https://nugaom.io/v1/scanner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'status', holder: '00000000-0000-4000-8000-000000000001', instance: 'test' }),
    })
  );
  assert.equal(unauth.status, 401);

  const client = createScannerClient({
    url: 'https://nugaom.io/v1/scanner',
    secret: process.env.SCANNER_BRIDGE_SECRET,
    instance: 'vps-local-test',
    fetcher: (u, opts) => POST(new Request(u, opts)),
  });
  const st = await client.status();
  assert.equal(st.status, 'ready');

  const hb = await client.heartbeat();
  assert.equal(hb.status, 'active');

  await client.storage.run(
    'INSERT INTO provider_cache VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload_json=excluded.payload_json,expires_at=excluded.expires_at',
    'daily-scan-v1:thai:2026-11-25',
    JSON.stringify({ ok: true }),
    Date.now() + 60_000
  );
  const cached = await client.storage.first(
    'SELECT payload_json FROM provider_cache WHERE id=? AND expires_at>?',
    'daily-scan-v1:thai:2026-11-25',
    Date.now()
  );
  assert.deepEqual(JSON.parse(cached.payload_json), { ok: true });

  await client.release();
});
