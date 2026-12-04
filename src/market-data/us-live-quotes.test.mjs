import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchUsLiveQuotes, fetchWebullNativeSnapshots, resetUsLiveQuoteCacheForTests, usLiveProviderStatus } from './us-live-quotes.mjs';
import { overlayLiveQuoteOnRawRow } from './stock-doctor.mjs';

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

test('fetchWebullNativeSnapshots and overlayLiveQuoteOnRawRow preserve bid/ask, spread, and valuation', async () => {
  resetUsLiveQuoteCacheForTests();
  const prevKey = process.env.WEBULL_APP_KEY;
  const prevSecret = process.env.WEBULL_APP_SECRET;
  const prevEnv = process.env.WEBULL_ENVIRONMENT;
  const prevToken = process.env.WEBULL_ACCESS_TOKEN;
  process.env.WEBULL_APP_KEY = 'demo-key';
  process.env.WEBULL_APP_SECRET = 'demo-secret';
  process.env.WEBULL_ENVIRONMENT = 'prod';
  process.env.WEBULL_ACCESS_TOKEN = 'demo-token';
  try {
    const fetcher = async () => new Response(JSON.stringify([{
      symbol: 'NVDA',
      price: '149.30',
      open: '144.06',
      high: '150.37',
      low: '141.17',
      pre_close: '155.38',
      change_ratio: '-0.039130',
      volume: '366571889',
      bid: '151.21',
      bid_size: '100',
      ask: '151.33',
      ask_size: '275',
      pe_ratio: '16.04',
      pb_ratio: '13.49',
      yield: '0.0067',
      eps_ttm: '9.31',
      fifty_two_wk_high: '243.37',
      fifty_two_wk_low: '124.50',
      trade_status: 'CLS',
      last_trade_time: 1795640401674,
    }]), { status: 200 });

    const snap = await fetchWebullNativeSnapshots(['NVDA'], { fetcher, now: 1795640500000 });
    const raw = snap.get('NVDA');
    assert.ok(raw);
    assert.equal(raw.bid, 151.21);
    assert.equal(raw.ask, 151.33);
    assert.equal(raw.bidSize, 100);
    assert.equal(raw.askSize, 275);
    assert.equal(raw.pe, 16.04);
    assert.equal(raw.pb, 13.49);
    assert.equal(raw.dividendPercent, 0.67);
    assert.equal(raw.epsTtm, 9.31);
    assert.equal(raw.tradeStatus, 'CLS');

    const overlaid = overlayLiveQuoteOnRawRow({ symbol: 'NVDA', bars: [] }, {
      ...raw,
      name: 'NVIDIA Corp.',
      priceDay: '2026-11-25',
      marketTimeIso: '2026-11-25T21:00:01.674Z',
      fiftyTwoWeekHigh: raw.yearHigh,
      fiftyTwoWeekLow: raw.yearLow,
      provider: 'webull',
    });
    assert.equal(overlaid.source, 'Webull OpenAPI · Live Market');
    assert.equal(overlaid.bid, 151.21);
    assert.equal(overlaid.ask, 151.33);
    assert.equal(overlaid.pe, 16.04);
  } finally {
    if (prevKey === undefined) delete process.env.WEBULL_APP_KEY; else process.env.WEBULL_APP_KEY = prevKey;
    if (prevSecret === undefined) delete process.env.WEBULL_APP_SECRET; else process.env.WEBULL_APP_SECRET = prevSecret;
    if (prevEnv === undefined) delete process.env.WEBULL_ENVIRONMENT; else process.env.WEBULL_ENVIRONMENT = prevEnv;
    if (prevToken === undefined) delete process.env.WEBULL_ACCESS_TOKEN; else process.env.WEBULL_ACCESS_TOKEN = prevToken;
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

test('fetchUsLiveQuotes coalesces concurrent in-flight Webull snapshot requests', async () => {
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

  let calls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    calls += 1;
    await new Promise(resolve => setTimeout(resolve, 15));
    return new Response(JSON.stringify([{
      symbol: 'MSFT',
      price: '425.10',
      open: '421.00',
      high: '426.50',
      low: '420.20',
      volume: '18500000',
      pre_close: '420.00',
      change_ratio: '0.01214',
      last_trade_time: 1795640401674,
    }]), { status: 200 });
  };

  try {
    const items = [{ asset: { symbol: 'MSFT', name: 'Microsoft' }, ticker: 'MSFT', zone: 'America/New_York' }];
    const [first, second] = await Promise.all([
      fetchUsLiveQuotes(items, { now: 1_795_640_500_000 }),
      fetchUsLiveQuotes(items, { now: 1_795_640_500_000 }),
    ]);
    assert.equal(calls, 1, 'concurrent callers should share a single in-flight Webull request');
    assert.equal(first.get('MSFT')?.price, 425.1);
    assert.equal(second.get('MSFT')?.price, 425.1);
  } finally {
    globalThis.fetch = origFetch;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('US_TO_THAI_DR conversion ratios match resolveDrSpec across SET DR80 symbols', async () => {
  const { resolveDrSpec } = await import('./stock-doctor.mjs');
  const { US_TO_THAI_DR } = await import('../components/us/us-dr-map.mjs');

  for (const [usSym, entry] of Object.entries(US_TO_THAI_DR)) {
    const spec = resolveDrSpec(entry.drSymbol);
    assert.ok(spec, `missing resolveDrSpec for ${entry.drSymbol}`);
    assert.equal(spec.underlying.toUpperCase(), usSym, `underlying mismatch for ${entry.drSymbol}`);
    assert.equal(spec.ratio, entry.ratio, `ratio mismatch for ${entry.drSymbol}`);
  }
  assert.equal(US_TO_THAI_DR.AMD.ratio, 5000);
  assert.equal(US_TO_THAI_DR.AVGO.ratio, 5000);
  assert.equal(US_TO_THAI_DR.AMZN.ratio, 4000);
  assert.equal(US_TO_THAI_DR.META.ratio, 8000);
});
