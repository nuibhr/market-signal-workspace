import test from 'node:test';
import assert from 'node:assert/strict';
import { readPublicScanSample } from './public-scan-client.mjs';

test('public previews select an available redacted row for the requested market and omit member credentials', async t => {
  const sample = { projection: 'REDACTED', instrument: { market: 'thai', symbol: 'TEST' }, status: { availability: 'AVAILABLE' } };
  const rows = [
    { ...sample, projection: 'FULL' },
    { ...sample, instrument: { market: 'us', symbol: 'TEST' } },
    { ...sample, status: { availability: 'UNAVAILABLE' } },
  ];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/market-data/v1?market=thai');
    assert.equal(options.credentials, 'omit');
    return Response.json({ records: rows });
  });
  const { signal } = new AbortController();
  assert.equal(await readPublicScanSample('thai', signal), null);
  rows.push(sample);
  assert.deepEqual(await readPublicScanSample('thai', signal), sample);
});
