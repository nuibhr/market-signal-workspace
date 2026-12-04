import { spawn } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FMP_QUOTE_URL = 'https://financialmodelingprep.com/stable/quote';
const QUOTE_TTL_MS = 20_000;
const WEBULL_COOLDOWN_MS = 5 * 60_000;
const FMP_CONCURRENCY = 5;
const WEBULL_PROD_HOSTS = {
  us: 'api.webull.com',
  th: 'api.webull.co.th',
};
const WEBULL_SNAPSHOT_URI = '/market-data/stocks/snapshots/list';

const usQuoteCache = new Map();
let webullCooldownUntil = 0;
let webullLastCode = null;
let cachedTokenFile = { mtime: 0, token: null };

function dayInNewYork(ms = Date.now()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(ms));
    const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function numeric(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function resolveWebullAccessToken(rootDir = process.cwd()) {
  const envToken = process.env.WEBULL_ACCESS_TOKEN?.trim();
  if (envToken) return envToken;
  const tokenPath = resolve(rootDir, 'conf', 'token.txt');
  try {
    if (!existsSync(tokenPath)) return null;
    const raw = readFileSync(tokenPath, 'utf8').trim();
    if (!raw) return null;
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    // Webull SDK TokenManager format: line 0 = token, line 1 = status (NORMAL)
    const tokenLine = lines.find(l => l.startsWith('token='))?.slice(6) || lines[0] || '';
    const statusLine = lines.find(l => l.startsWith('status='))?.slice(7) || lines[1] || 'NORMAL';
    if (!tokenLine || (statusLine && statusLine.toUpperCase() !== 'NORMAL' && !/^[0-9]+$/.test(statusLine))) {
      return null;
    }
    cachedTokenFile = { mtime: Date.now(), token: tokenLine };
    return tokenLine;
  } catch {
    return cachedTokenFile.token || null;
  }
}

function rfc3986Encode(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

export function buildWebullSignedHeaders({ host, uri, queries, appKey, appSecret, accessToken, version = 'v3', now = Date.now(), nonce = randomUUID() }) {
  const ts = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const headers = {
    'x-version': version,
    'x-app-key': appKey,
    'x-timestamp': ts,
    'x-signature-version': '1.0',
    'x-signature-algorithm': 'HMAC-SHA256',
    'x-signature-nonce': nonce,
  };
  if (accessToken) headers['x-access-token'] = accessToken;

  const signParams = {
    host,
    'x-app-key': appKey,
    'x-timestamp': ts,
    'x-signature-version': '1.0',
    'x-signature-algorithm': 'HMAC-SHA256',
    'x-signature-nonce': nonce,
    ...queries,
  };
  const sorted = Object.keys(signParams)
    .sort()
    .map(k => `${k}=${signParams[k]}`)
    .join('&');
  const encoded = rfc3986Encode(`${uri}&${sorted}`);
  headers['x-signature'] = createHmac('sha256', `${appSecret}&`).update(encoded).digest('base64');
  return headers;
}

export async function webullSignedGet(uri, queries = {}, { version = 'v3', rootDir = process.cwd(), fetcher = fetch, now = Date.now(), timeoutMs = 6_000 } = {}) {
  if (process.env.WEBULL_ENVIRONMENT !== 'prod') return null;
  const region = (process.env.WEBULL_REGION_ID || 'us').toLowerCase();
  const host = WEBULL_PROD_HOSTS[region];
  const appKey = process.env.WEBULL_APP_KEY?.trim();
  const appSecret = process.env.WEBULL_APP_SECRET?.trim();
  const accessToken = resolveWebullAccessToken(rootDir);
  if (!host || !appKey || !appSecret || !accessToken) return null;

  const cleanQueries = Object.fromEntries(
    Object.entries(queries).filter(([, v]) => v !== undefined && v !== null && v !== '')
  );
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = buildWebullSignedHeaders({
      host,
      uri,
      queries: cleanQueries,
      appKey,
      appSecret,
      accessToken,
      version,
      now: Date.now(),
    });
    try {
      const qs = new URLSearchParams(cleanQueries).toString();
      const url = `https://${host}${uri}${qs ? `?${qs}` : ''}`;
      const res = await fetcher(url, {
        method: 'GET',
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 429 && attempt === 0) {
        await new Promise(r => setTimeout(r, 350));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (attempt === 0) {
        await new Promise(r => setTimeout(r, 200));
        continue;
      }
      return null;
    }
  }
  return null;
}

export function usLiveProviderStatus({ rootDir = process.cwd() } = {}) {
  const webullConfigured = Boolean(
    process.env.WEBULL_APP_KEY?.trim() &&
    process.env.WEBULL_APP_SECRET?.trim() &&
    process.env.WEBULL_ENVIRONMENT === 'prod'
  );
  const webullNativeReady = webullConfigured && Boolean(resolveWebullAccessToken(rootDir));
  const fmpConfigured = Boolean(process.env.FMP_API_KEY?.trim());
  return {
    webullProdConfigured: webullConfigured,
    webullNativeReady,
    webullRegion: process.env.WEBULL_REGION_ID || 'us',
    webullBlockedUntil: webullCooldownUntil > Date.now() ? new Date(webullCooldownUntil).toISOString() : null,
    webullLastCode,
    fmpConfigured,
    activePrimary: webullConfigured && webullCooldownUntil <= Date.now()
      ? 'webull-prod'
      : fmpConfigured
        ? 'fmp'
        : 'yahoo-fallback',
  };
}

export function resetUsLiveQuoteCacheForTests() {
  usQuoteCache.clear();
  webullCooldownUntil = 0;
  webullLastCode = null;
}

export async function fetchWebullNativeSnapshots(symbols, { rootDir = process.cwd(), fetcher = fetch, now = Date.now() } = {}) {
  const region = (process.env.WEBULL_REGION_ID || 'us').toLowerCase();
  const host = WEBULL_PROD_HOSTS[region];
  const appKey = process.env.WEBULL_APP_KEY?.trim();
  const appSecret = process.env.WEBULL_APP_SECRET?.trim();
  const accessToken = resolveWebullAccessToken(rootDir);
  if (!host || !appKey || !appSecret || !accessToken || !symbols.length) return null;

  const queries = {
    category: 'US_STOCK',
    symbols: symbols.slice(0, 50).join(','),
  };
  const headers = buildWebullSignedHeaders({
    host,
    uri: WEBULL_SNAPSHOT_URI,
    queries,
    appKey,
    appSecret,
    accessToken,
    now,
  });

  try {
    const url = `https://${host}${WEBULL_SNAPSHOT_URI}?${new URLSearchParams(queries)}`;
    const res = await fetcher(url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(6_000),
    });
    if (res.status === 401) {
      webullLastCode = 'UNAUTHORIZED';
      webullCooldownUntil = Date.now() + WEBULL_COOLDOWN_MS;
      return new Map();
    }
    if (!res.ok) {
      webullLastCode = `HTTP_${res.status}`;
      return new Map();
    }
    const payload = await res.json();
    const rows = Array.isArray(payload) ? payload : [];
    const map = new Map();
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const sym = String(row.symbol || '').trim().toUpperCase();
      const price = numeric(row.price);
      if (!sym || price === null || price <= 0) continue;
      const prevClose = numeric(row.pre_close ?? row.close);
      const rawChg = numeric(row.change_ratio);
      const changePercent = rawChg !== null
        ? (Math.abs(rawChg) < 1 ? Number((rawChg * 100).toFixed(2)) : Number(rawChg.toFixed(2)))
        : prevClose && prevClose > 0
          ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
          : 0;
      const openVal = numeric(row.open);
      const highVal = numeric(row.high);
      const lowVal = numeric(row.low);
      const volVal = numeric(row.volume);
      const tsVal = numeric(row.last_trade_time ?? row.quote_time);
      const bidVal = numeric(row.bid);
      const askVal = numeric(row.ask);
      const bidSizeVal = numeric(row.bid_size);
      const askSizeVal = numeric(row.ask_size);
      const spreadPct = bidVal && askVal && bidVal > 0 && askVal >= bidVal
        ? Number((((askVal - bidVal) / ((askVal + bidVal) / 2)) * 100).toFixed(3))
        : null;
      const peVal = numeric(row.pe_ratio);
      const pbVal = numeric(row.pb_ratio);
      const divRaw = numeric(row.yield);
      const epsVal = numeric(row.eps_ttm);
      const yearHighVal = numeric(row.fifty_two_wk_high);
      const yearLowVal = numeric(row.fifty_two_wk_low);
      const turnoverVal = numeric(row.turnover);
      map.set(sym, {
        symbol: sym,
        price: Number(price.toFixed(2)),
        prevClose: prevClose && prevClose > 0 ? Number(prevClose.toFixed(2)) : null,
        changePercent,
        open: openVal && openVal > 0 ? Number(openVal.toFixed(2)) : Number(price.toFixed(2)),
        high: highVal && highVal > 0 ? Number(Math.max(highVal, price).toFixed(2)) : Number(price.toFixed(2)),
        low: lowVal && lowVal > 0 ? Number(Math.min(lowVal, price).toFixed(2)) : Number(price.toFixed(2)),
        volume: volVal && volVal >= 0 ? Math.trunc(volVal) : 0,
        bid: bidVal && bidVal > 0 ? Number(bidVal.toFixed(2)) : null,
        ask: askVal && askVal > 0 ? Number(askVal.toFixed(2)) : null,
        bidSize: bidSizeVal !== null && bidSizeVal >= 0 ? Math.trunc(bidSizeVal) : null,
        askSize: askSizeVal !== null && askSizeVal >= 0 ? Math.trunc(askSizeVal) : null,
        spreadPercent: spreadPct,
        pe: peVal && peVal > 0 ? Number(peVal.toFixed(2)) : null,
        pb: pbVal && pbVal > 0 ? Number(pbVal.toFixed(2)) : null,
        dividendPercent: divRaw !== null && divRaw >= 0 ? Number((divRaw * 100).toFixed(2)) : null,
        epsTtm: epsVal !== null ? Number(epsVal.toFixed(2)) : null,
        yearHigh: yearHighVal && yearHighVal > 0 ? Number(yearHighVal.toFixed(2)) : null,
        yearLow: yearLowVal && yearLowVal > 0 ? Number(yearLowVal.toFixed(2)) : null,
        turnover: turnoverVal !== null && turnoverVal >= 0 ? Number((turnoverVal * 100).toFixed(2)) : null,
        tradeStatus: typeof row.trade_status === 'string' ? row.trade_status : null,
        timestamp: tsVal,
      });
    }
    webullLastCode = map.size ? 'OK_NATIVE' : 'EMPTY';
    return map;
  } catch {
    webullLastCode = 'NATIVE_FETCH_FAILED';
    return new Map();
  }
}

async function fetchWebullProdSnapshots(symbols, { rootDir = process.cwd(), fetcher = fetch, now = Date.now() } = {}) {
  if (!symbols.length) return new Map();
  if (process.env.WEBULL_ENVIRONMENT !== 'prod') return new Map();
  if (!process.env.WEBULL_APP_KEY?.trim() || !process.env.WEBULL_APP_SECRET?.trim()) return new Map();
  if (Date.now() < webullCooldownUntil) return new Map();

  // 1. Prefer zero-overhead native Node.js HMAC-SHA256 client (works on VPS Docker & local Mac)
  const nativeMap = await fetchWebullNativeSnapshots(symbols, { rootDir, fetcher, now });
  if (nativeMap && nativeMap.size > 0) return nativeMap;
  if (Date.now() < webullCooldownUntil) return new Map();

  // 2. Optional local fallback via Python SDK if available on this host
  const python = process.env.WEBULL_PYTHON_PATH || resolve(rootDir, 'data', 'webull-sdk', 'bin', 'python');
  const script = resolve(rootDir, 'scripts', 'webull-live-quote.py');
  if (!existsSync(python) || !existsSync(script)) {
    if (!nativeMap) {
      webullLastCode = 'RUNTIME_MISSING';
      webullCooldownUntil = Date.now() + WEBULL_COOLDOWN_MS;
    }
    return new Map();
  }

  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      ['PATH', 'HOME', 'LANG', 'SSL_CERT_FILE'].includes(key) || key.startsWith('WEBULL_')
    )
  );
  env.PYTHONUNBUFFERED = '1';

  return new Promise(resolvePromise => {
    const child = spawn(python, [script, ...symbols.slice(0, 50)], {
      cwd: rootDir,
      env,
      stdio: ['ignore', 'pipe', 'ignore'],
      shell: false,
    });
    let stdout = '';
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      resolvePromise(new Map());
    }, 8_000);

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (stdout.length < 200_000) stdout += chunk;
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolvePromise(new Map());
    });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(stdout.trim().split('\n').pop() || '{}');
        if (!parsed.ok || !Array.isArray(parsed.quotes)) {
          webullLastCode = parsed.code || 'UNAVAILABLE';
          if (['UNAUTHORIZED', 'MOBILE_APPROVAL_REQUIRED', 'PROD_REQUIRED', 'NOT_CONFIGURED'].includes(webullLastCode)) {
            webullCooldownUntil = Date.now() + WEBULL_COOLDOWN_MS;
          }
          resolvePromise(new Map());
          return;
        }
        webullLastCode = 'OK';
        const map = new Map();
        for (const q of parsed.quotes) {
          if (q?.symbol && Number.isFinite(q.price) && q.price > 0) {
            map.set(q.symbol.toUpperCase(), q);
          }
        }
        resolvePromise(map);
      } catch {
        resolvePromise(new Map());
      }
    });
  });
}

async function fetchSingleFmpQuote(ticker, apiKey, fetcher = fetch) {
  const url = new URL(FMP_QUOTE_URL);
  url.searchParams.set('symbol', ticker);
  url.searchParams.set('apikey', apiKey);
  try {
    const res = await fetcher(url, { cache: 'no-store', signal: AbortSignal.timeout(6_000) });
    if (!res.ok) return null;
    const payload = await res.json();
    const row = Array.isArray(payload) ? payload[0] : payload;
    if (!row || String(row.symbol || '').toUpperCase() !== ticker.toUpperCase()) return null;
    if (!Number.isFinite(row.price) || row.price <= 0) return null;
    return row;
  } catch {
    return null;
  }
}

async function fetchFmpQuotes(tickers, { apiKey = process.env.FMP_API_KEY, fetcher = fetch } = {}) {
  const result = new Map();
  const key = apiKey?.trim();
  if (!key || !tickers.length) return result;

  for (let i = 0; i < tickers.length; i += FMP_CONCURRENCY) {
    const chunk = tickers.slice(i, i + FMP_CONCURRENCY);
    const settled = await Promise.all(chunk.map(t => fetchSingleFmpQuote(t, key, fetcher)));
    for (const row of settled) {
      if (row) result.set(String(row.symbol).toUpperCase(), row);
    }
  }
  return result;
}

function normalizeQuote(item, raw, provider, now) {
  const price = Number(raw.price.toFixed(2));
  const prevCloseRaw = raw.previousClose ?? raw.prevClose;
  const prevClose = Number.isFinite(prevCloseRaw) && prevCloseRaw > 0 ? Number(prevCloseRaw.toFixed(2)) : null;
  const changeRaw = raw.changePercentage ?? raw.changePercent;
  const changePercent = Number.isFinite(changeRaw)
    ? Number(changeRaw.toFixed(2))
    : prevClose
      ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
      : 0;
  const marketMs = Number.isFinite(raw.timestamp)
    ? (raw.timestamp > 1_000_000_000_000 ? raw.timestamp : raw.timestamp * 1000)
    : raw.marketTimeIso
      ? Date.parse(raw.marketTimeIso)
      : now;
  const safeMs = Number.isFinite(marketMs) ? marketMs : now;
  const openRaw = raw.open;
  const highRaw = raw.dayHigh ?? raw.high;
  const lowRaw = raw.dayLow ?? raw.low;

  const bidVal = Number.isFinite(raw.bid) && raw.bid > 0 ? Number(raw.bid.toFixed(2)) : null;
  const askVal = Number.isFinite(raw.ask) && raw.ask > 0 ? Number(raw.ask.toFixed(2)) : null;
  const spreadPercent = Number.isFinite(raw.spreadPercent)
    ? raw.spreadPercent
    : bidVal && askVal && askVal >= bidVal
      ? Number((((askVal - bidVal) / ((askVal + bidVal) / 2)) * 100).toFixed(3))
      : null;

  return {
    symbol: item.asset.symbol,
    ticker: item.ticker,
    name: raw.name || item.asset.name || item.asset.symbol,
    price,
    prevClose,
    changePercent,
    open: Number.isFinite(openRaw) && openRaw > 0 ? Number(openRaw.toFixed(2)) : price,
    high: Number.isFinite(highRaw) && highRaw > 0 ? Number(Math.max(highRaw, price).toFixed(2)) : price,
    low: Number.isFinite(lowRaw) && lowRaw > 0 ? Number(Math.min(lowRaw, price).toFixed(2)) : price,
    volume: Number.isFinite(raw.volume) && raw.volume >= 0 ? raw.volume : 0,
    bid: bidVal,
    ask: askVal,
    bidSize: Number.isFinite(raw.bidSize) && raw.bidSize >= 0 ? raw.bidSize : null,
    askSize: Number.isFinite(raw.askSize) && raw.askSize >= 0 ? raw.askSize : null,
    spreadPercent,
    pe: Number.isFinite(raw.pe) && raw.pe > 0 ? Number(raw.pe.toFixed(2)) : null,
    pb: Number.isFinite(raw.pb) && raw.pb > 0 ? Number(raw.pb.toFixed(2)) : null,
    dividendPercent: Number.isFinite(raw.dividendPercent) && raw.dividendPercent >= 0 ? Number(raw.dividendPercent.toFixed(2)) : null,
    epsTtm: Number.isFinite(raw.epsTtm) ? Number(raw.epsTtm.toFixed(2)) : null,
    fiftyTwoWeekHigh: Number.isFinite(raw.yearHigh) ? Number(raw.yearHigh.toFixed(2)) : null,
    fiftyTwoWeekLow: Number.isFinite(raw.yearLow) ? Number(raw.yearLow.toFixed(2)) : null,
    turnover: Number.isFinite(raw.turnover) ? raw.turnover : null,
    tradeStatus: typeof raw.tradeStatus === 'string' ? raw.tradeStatus : null,
    priceDay: dayInNewYork(safeMs),
    marketTimeIso: new Date(safeMs).toISOString(),
    provider,
  };
}

/**
 * Fetches live US quotes for stock-doctor items ({ asset, ticker, zone }).
 * Priority: Webull OpenAPI Production (Native Node HMAC-SHA256 -> Python SDK) -> FMP Live Quote.
 * Returns a Map keyed by item.asset.symbol.
 */
const usInflight = new Map();

export async function fetchUsLiveQuotes(items = [], options = {}) {
  const result = new Map();
  const now = options.now ?? Date.now();
  const missing = [];

  for (const item of items) {
    const key = item.ticker.toUpperCase();
    const hit = usQuoteCache.get(key);
    if (hit && hit.expiresAt > now) {
      result.set(item.asset.symbol, hit.value);
    } else {
      missing.push(item);
    }
  }

  if (!missing.length) return result;

  const uniqueTickers = [...new Set(missing.map(m => m.ticker.toUpperCase()))].sort();
  const batchKey = `${options.skipWebull ? 'fmp' : 'wb'}:${uniqueTickers.join(',')}`;

  const loadBatch = async () => {
    const webullMap = options.skipWebull ? new Map() : await fetchWebullProdSnapshots(uniqueTickers, options);
    const remainingTickers = uniqueTickers.filter(t => !webullMap.has(t));
    const fmpMap = remainingTickers.length ? await fetchFmpQuotes(remainingTickers, options) : new Map();
    return { webullMap, fmpMap };
  };

  let batchPromise;
  if (!options.fetcher && usInflight.has(batchKey)) {
    batchPromise = usInflight.get(batchKey);
  } else {
    batchPromise = loadBatch().finally(() => {
      if (!options.fetcher) usInflight.delete(batchKey);
    });
    if (!options.fetcher) usInflight.set(batchKey, batchPromise);
  }

  const { webullMap, fmpMap } = await batchPromise;

  for (const item of missing) {
    const key = item.ticker.toUpperCase();
    const wb = webullMap.get(key);
    const fmp = fmpMap.get(key);
    const normalized = wb
      ? normalizeQuote(item, wb, 'webull', now)
      : fmp
        ? normalizeQuote(item, fmp, 'fmp', now)
        : null;
    if (!normalized) continue;
    usQuoteCache.set(key, { value: normalized, expiresAt: now + QUOTE_TTL_MS });
    result.set(item.asset.symbol, normalized);
  }

  return result;
}
