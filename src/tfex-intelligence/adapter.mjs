import { readFile } from 'node:fs/promises';
import { TFEX_PRODUCTS } from '../markets/tfex-contracts.mjs';
import { createTfexClient } from '../market-data/settrade.mjs';
import { rightsEvidence } from '../market-data/contracts/v1/runtime.mjs';
import { displayRights } from '../market-data/contracts/v1/pipeline.mjs';
import { closedBars, DEFAULT_THRESHOLDS, FRAMES } from './engine.mjs';
import { costReady } from './risk.mjs';

export const ROOTS = ['S50', 'GO'];
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
const epoch = value => Number.isSafeInteger(value) && value > 1_000_000_000;

export function normalizeManifest(raw) {
  if (!raw || typeof raw.source !== 'string' || !raw.source.trim() || !epoch(raw.validUntil) ||
      ![0, 900].includes(raw.delaySeconds) || !Array.isArray(raw.contracts) || raw.contracts.length > 16) throw Error('TFEX_METADATA_INVALID');
  const seen = new Set();
  const contracts = raw.contracts.map(row => {
    const product = TFEX_PRODUCTS.find(item => item.root === row?.root && ROOTS.includes(item.root));
    if (!product || !new RegExp('^' + row.root + '[FGHJKMNQUVXZ]\\d{2}$').test(row.symbol) || seen.has(row.symbol) ||
        !epoch(row.lastTradingAt) || !epoch(row.costValidUntil) || typeof row.costSource !== 'string' || !row.costSource.trim() ||
        !Number.isInteger(row.maxSpreadTicks) || row.maxSpreadTicks < 1 || row.maxSpreadTicks > 50 ||
        !Array.isArray(row.sessions) || !row.sessions.length || row.sessions.length > 850) throw Error('TFEX_METADATA_INVALID');
    const sessions = row.sessions.map(session => {
      if (!epoch(session?.start) || !epoch(session?.end) || session.end <= session.start ||
          session.end > row.lastTradingAt || session.end - session.start > 12 * 3600 ||
          session.start % 300 || !day(session.tradeDay)) throw Error('TFEX_SESSION_INVALID');
      return { start: session.start, end: session.end, tradeDay: session.tradeDay };
    }).toSorted((a, b) => a.start - b.start);
    if (sessions.some((item, index) => index && (item.start < sessions[index - 1].end || item.tradeDay < sessions[index - 1].tradeDay))) throw Error('TFEX_SESSION_OVERLAP');
    seen.add(row.symbol);
    const contract = { root: row.root, symbol: row.symbol, name: product.product, tickSize: product.tickSize, multiplier: product.multiplier,
      priceUnit: product.priceUnit, feePerSide: row.feePerSide, slippageTicks: row.slippageTicks, margin: row.margin,
      costSource: row.costSource, costValidUntil: row.costValidUntil, maxSpreadTicks: row.maxSpreadTicks, lastTradingAt: row.lastTradingAt, sessions };
    if (!costReady(contract)) throw Error('TFEX_COST_METADATA_INVALID');
    return contract;
  });
  const thresholds = raw.thresholds ?? DEFAULT_THRESHOLDS;
  if (!Number.isInteger(thresholds.candidate) || !Number.isInteger(thresholds.confirmation) ||
      thresholds.confirmation < 1 || thresholds.candidate > 100 || thresholds.confirmation >= thresholds.candidate) throw Error('TFEX_THRESHOLDS_INVALID');
  return { source: raw.source.trim(), validUntil: raw.validUntil, delaySeconds: raw.delaySeconds, contracts,
    thresholds: { candidate: thresholds.candidate, confirmation: thresholds.confirmation } };
}

export async function loadMetadata(env = process.env) {
  if (!env.TFEX_INTELLIGENCE_METADATA_PATH) return null;
  const file = await readFile(env.TFEX_INTELLIGENCE_METADATA_PATH, 'utf8');
  if (file.length > 1_000_000) throw Error('TFEX_METADATA_SIZE');
  return normalizeManifest(JSON.parse(file));
}

export function allowedTfexData(env, now, evidence = rightsEvidence(env)) {
  return env.TFEX_INTELLIGENCE_ENABLED === 'true' && env.TFEX_DISPLAY_RIGHTS_CONFIRMED === 'true' &&
    displayRights(evidence, 'tfex', 'settrade', now * 1000) === 'CONFIRMED';
}

export function quoteIsTimely(quote, now, delay = 0) {
  const observed = Date.parse(quote?.observedAt) / 1000;
  return !/closed|halt|pause|pre.?open|auction/i.test(quote?.marketStatus ?? '') && Number.isFinite(observed) && observed <= now - delay && now - delay - observed <= 45 &&
    [quote.bid, quote.ask, quote.price].every(value => Number.isFinite(value) && value > 0) && quote.ask >= quote.bid;
}

export function selectActiveContract(contracts, quoteBySymbol, root, now, delay = 0) {
  const ranked = contracts.filter(item => item.root === root && item.lastTradingAt > now &&
    item.costValidUntil > now && item.sessions.some(session => session.start <= now && now < session.end))
    .map(contract => ({ contract, quote: quoteBySymbol[contract.symbol] }))
    .filter(({ quote }) => quoteIsTimely(quote, now, delay) && Number.isFinite(quote.volume) && quote.volume > 0)
    .sort((a, b) => b.quote.volume - a.quote.volume || (b.quote.openInterest ?? 0) - (a.quote.openInterest ?? 0) ||
      a.contract.lastTradingAt - b.contract.lastTradingAt || a.contract.symbol.localeCompare(b.contract.symbol));
  return ranked[0] ?? null;
}

export function sessionSlots(sessions, frame, asOf, from = 0, count = Infinity) {
  const slots = [];
  for (let index = sessions.length - 1; index >= 0 && slots.length < count; index--) {
    const session = sessions[index];
    const last = Math.floor((Math.min(asOf, session.end) - session.start) / frame) - 1;
    for (let i = last; i >= 0 && slots.length < count; i--) {
      const time = session.start + i * frame;
      if (time < from) break;
      slots.push(time);
    }
  }
  return slots.reverse();
}

export function continuousHistory(bars, sessions, frame, asOf, count, minimum = count) {
  const expected = sessionSlots(sessions, frame, asOf, 0, count);
  const map = new Map(bars.map(bar => [bar.time, bar]));
  const continuous = [];
  for (const time of expected.toReversed()) {
    if (!map.has(time)) break;
    continuous.push(map.get(time));
  }
  return continuous.length >= minimum ? continuous.reverse() : [];
}

export function createTfexAdapter({ client, env = process.env } = {}) {
  // The existing shared snapshot mode is respected by the Settrade client.
  client ??= createTfexClient({ env, marketDataJob: true });
  const priorDays = new Map();
  return {
    async quote(contract, asOf, delay) {
      const value = await client.getQuote(contract.symbol);
      if (value?.symbol !== contract.symbol || !quoteIsTimely(value, asOf, delay)) return null;
      return value;
    },
    async candles(contract, frame, asOf, limit) {
      if (frame === '1d') {
        const days = new Map(contract.sessions.map(session => [session.tradeDay, session.end]));
        const previous = [...days.entries()].findLast(([, end]) => end <= asOf)?.[0];
        const cached = priorDays.get(contract.symbol);
        if (cached && cached.previous === previous && cached.asOf + 900 > asOf) return cached.bars;
        const series = await client.getCandles(contract.symbol, frame, limit);
        if (series?.symbol !== contract.symbol || !Array.isArray(series.bars)) return [];
        const bars = series.bars.filter(bar => day(bar.time) && days.has(bar.time) && days.get(bar.time) <= asOf);
        if (previous && bars.some(bar => bar.time === previous)) {
          if (priorDays.size >= 32) priorDays.delete(priorDays.keys().next().value);
          priorDays.set(contract.symbol, { previous, bars, asOf });
        }
        return bars;
      }
      const series = await client.getCandles(contract.symbol, frame === '60m' ? '1h' : frame, limit);
      if (series?.symbol !== contract.symbol || !Array.isArray(series.bars)) return [];
      return closedBars(series.bars, asOf, FRAMES[frame]).filter(bar =>
        contract.sessions.some(session => bar.time >= session.start && bar.time + FRAMES[frame] <= session.end &&
          (bar.time - session.start) % FRAMES[frame] === 0));
    },
  };
}

export function publicContract({ sessions, ...contract }) { return contract; }

export function safeSnapshot(snapshot, now) {
  if (!snapshot || snapshot.quality === 'DEMO') return snapshot;
  if (snapshot.asOf <= now && snapshot.expiresAt > now) return snapshot;
  return { ...snapshot, quality: 'STALE', quote: null, signal: null,
    scan: { side: 'WAIT', status: 'NO_TRADE', reason: 'STALE_DATA', overlays: snapshot.scan?.overlays } };
}
