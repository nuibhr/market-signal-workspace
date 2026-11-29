import { storage } from '../storage/database.mjs';
import { ALL_ASSETS } from '../markets/catalog.mjs';

const TICKER_RE = /(?:^|[\s(])[$#]([A-Za-z][A-Za-z0-9._-]{0,14})\b/g;

export function extractTickers(text, max = 4) {
  if (typeof text !== 'string' || !text) return [];
  const found = [];
  const seen = new Set();
  for (const match of text.matchAll(TICKER_RE)) {
    const sym = match[1].toUpperCase();
    if (sym.length < 2 || seen.has(sym)) continue;
    seen.add(sym);
    found.push(sym);
    if (found.length >= max) break;
  }
  return found;
}

function marketHref(market, symbol) {
  const m = String(market || 'thai').toLowerCase();
  const q = `?symbol=${encodeURIComponent(symbol)}`;
  if (m === 'dr') return `/dr${q}`;
  if (m === 'us') return `/us${q}`;
  if (m === 'tfex') return `/tfex${q}`;
  return `/thai${q}`;
}

export async function lookupTickers(symbols = []) {
  const clean = [...new Set(symbols.map(s => String(s || '').trim().toUpperCase()).filter(s => /^[A-Z0-9._-]{1,16}$/.test(s)))].slice(0, 8);
  if (!clean.length) return {};

  const out = {};
  for (const sym of clean) {
    const asset = ALL_ASSETS.find(a => a.symbol?.toUpperCase() === sym || a.symbol?.toUpperCase() === `${sym}.BK`);
    const inferredMarket = asset?.market || (/(?:80|23|19|01|06|13|24)$/.test(sym) ? 'dr' : /^(?:S50|GO|SVF|USD)/i.test(sym) ? 'tfex' : 'thai');
    out[sym] = {
      symbol: sym,
      market: inferredMarket,
      name: asset?.name || sym,
      metric: null,
      badge: inferredMarket.toUpperCase(),
      href: marketHref(inferredMarket, sym),
    };
  }

  const placeholders = clean.map(() => '?').join(',');
  try {
    const [picks, consensus] = await Promise.all([
      storage.all(
        `SELECT symbol, market, status, entry_price FROM auto_pick_signals WHERE UPPER(symbol) IN (${placeholders}) ORDER BY published_at DESC LIMIT 12`,
        ...clean
      ).catch(() => []),
      storage.all(
        `SELECT symbol, market, target_price, currency, recommendation_norm, recommendation_raw FROM research_consensus_records WHERE UPPER(symbol) IN (${placeholders}) ORDER BY retrieved_at DESC LIMIT 12`,
        ...clean
      ).catch(() => []),
    ]);

    for (const p of picks) {
      const s = String(p.symbol || '').toUpperCase();
      if (!out[s]) continue;
      out[s].market = p.market || out[s].market;
      out[s].href = marketHref(out[s].market, s);
      out[s].badge = 'AutoPick';
      out[s].metric = p.entry_price ? `Entry ${Number(p.entry_price).toFixed(2)}` : p.status;
    }
    for (const c of consensus) {
      const s = String(c.symbol || '').toUpperCase();
      if (!out[s] || out[s].metric) continue;
      out[s].market = c.market || out[s].market;
      out[s].href = marketHref(out[s].market, s);
      const rec = String(c.recommendation_norm || c.recommendation_raw || '').replace(/_/g, ' ').toUpperCase();
      out[s].badge = rec || 'Consensus';
      out[s].metric = c.target_price ? `เป้า ${Number(c.target_price).toFixed(2)} ${c.currency || ''}`.trim() : rec;
    }
  } catch {}

  return out;
}
