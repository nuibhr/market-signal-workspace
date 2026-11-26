import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchUsLiveQuotes, resetUsLiveQuoteCacheForTests, usLiveProviderStatus } from './us-live-quotes.mjs';

test('fetchUsLiveQuotes normalizes FMP live quotes and caches within TTL', async () => {
  resetUsLiveQuoteCacheForTests();
  let calls = 0;
  const fetcher = async (url) => {
    calls++;
    const sym = new URL(url).searchParams.get('symbol');
    return new Response(JSON.stringify([{
      symbol: sym,
      name: 'NVIDIA Corporation',
      price: 188.45,
      previousClose: 184.0,
      changePercentage: 2.42,
      open: 185.0,
      dayHigh: 190.1,
      dayLow: 184.5,
      volume: 42000000,
      yearHigh: 212.0,
      yearLow: 95.0,
      timestamp: 1795640402,
    }]), { status: 200 });
  };

  const items = [{ asset: { symbol: 'NVDA', name: 'NVIDIA' }, ticker: 'NVDA', zone: 'America/New_York' }];
  const first = await fetchUsLiveQuotes(items, { apiKey: 'test-key', fetcher, skipWebull: true, now: 1_795_640_500_000 });
  const q = first.get('NVDA');
  assert.ok(q);
  assert.equal(q.price, 188.45);
  assert.equal(q.prevClose, 184);
  assert.equal(q.changePercent, 2.42);
  assert.equal(q.provider, 'fmp');
  assert.equal(calls, 1);

  const second = await fetchUsLiveQuotes(items, { apiKey: 'test-key', fetcher, skipWebull: true, now: 1_795_640_505_000 });
  assert.equal(second.get('NVDA').price, 188.45);
  assert.equal(calls, 1, 'cached quote should not trigger another HTTP fetch');
});

test('usLiveProviderStatus never treats sandbox Webull credentials as live prod', () => {
  resetUsLiveQuoteCacheForTests();
  const prevEnv = process.env.WEBULL_ENVIRONMENT;
  const prevFmp = process.env.FMP_API_KEY;
  process.env.WEBULL_ENVIRONMENT = 'sandbox';
  process.env.FMP_API_KEY = 'demo-fmp-key';
  try {
    const status = usLiveProviderStatus();
    assert.equal(status.webullProdConfigured, false);
    assert.equal(status.fmpConfigured, true);
    assert.equal(status.activePrimary, 'fmp');
  } finally {
    if (prevEnv === undefined) delete process.env.WEBULL_ENVIRONMENT;
    else process.env.WEBULL_ENVIRONMENT = prevEnv;
    if (prevFmp === undefined) delete process.env.FMP_API_KEY;
    else process.env.FMP_API_KEY = prevFmp;
  }
});

test('fetchUsLiveQuotes uses native Node.js Webull TH OpenAPI HMAC-SHA256 when prod token is configured', async () => {
  resetUsLiveQuoteCacheForTests();
  const saved = {
    WEBULL_ENVIRONMENT: process.env.WEBULL_ENVIRONMENT,
    WEBULL_REGION_ID: process.env.WEBULL_REGION_ID,
    WEBULL_APP_KEY: process.env.WEBULL_APP_KEY,
    WEBULL_APP_SECRET: process.env.WEBULL_APP_SECRET,
    WEBULL_ACCESS_TOKEN: process.env.WEBULL_ACCESS_TOKEN,
  };
  process.env.WEBULL_ENVIRONMENT = 'prod';
  process.env.WEBULL_REGION_ID = 'th';
  process.env.WEBULL_APP_KEY = 'th.fixturekey';
  process.env.WEBULL_APP_SECRET = 'fixturesecret';
  process.env.WEBULL_ACCESS_TOKEN = 'fixture-token-123';

  let seenUrl = '';
  let seenHeaders = null;
  const fetcher = async (url, init) => {
    seenUrl = String(url);
    seenHeaders = init.headers;
    return new Response(JSON.stringify([{
      symbol: 'NVDA',
      price: '149.30',
      open: '144.06',
      high: '150.37',
      low: '141.17',
      volume: '366571889',
      pre_close: '155.38',
      change_ratio: '-0.03913',
      bid: '151.21',
      ask: '151.33',
      last_trade_time: 1795640401674,
    }]), { status: 200 });
  };

  try {
    const items = [{ asset: { symbol: 'NVDA', name: 'NVIDIA' }, ticker: 'NVDA', zone: 'America/New_York' }];
    const map = await fetchUsLiveQuotes(items, { fetcher, now: 1_795_640_500_000 });
    const q = map.get('NVDA');
    assert.ok(q);
    assert.equal(q.provider, 'webull');
    assert.equal(q.price, 149.3);
    assert.equal(q.changePercent, -3.91);
    assert.equal(q.bid, 151.21);
    assert.equal(q.ask, 151.33);
    assert.match(seenUrl, /^https:\/\/api\.webull\.co\.th\/market-data\/stocks\/snapshots\/list\?/);
    assert.equal(seenHeaders['x-app-key'], 'th.fixturekey');
    assert.equal(seenHeaders['x-access-token'], 'fixture-token-123');
    assert.equal(seenHeaders['x-signature-algorithm'], 'HMAC-SHA256');
    assert.ok(seenHeaders['x-signature'] && seenHeaders['x-signature'].length > 20);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
