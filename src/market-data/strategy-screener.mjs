import { storage } from '../storage/database.mjs';
import { THAI_SECTOR_GROUPS, resolveThaiSector } from '../markets/thai-dr-sectors.mjs';
import { THAI_DIVIDEND_PORTFOLIO_MODEL } from '../dr/strategy-tracker.mjs';
import { enrichThaiRow } from './contracts/v1/adapters.mjs';
import { rightsEvidence } from './contracts/v1/runtime.mjs';
import { loadStoredSeriesMap, universeAssetsFor } from './contracts/v1/universe-scanner.mjs';

const UNIVERSE_CACHE_TTL_MS = 5 * 60 * 1000;
const PRESET_IDS = ['all', 'buyzone', 'smc-bos', 'smc-zone', 'smc-sweep', 'stage2', 'breakout', 'dividend', 'pullback'];
const SETHD_DIVIDEND_SYMBOLS = new Set([
  ...THAI_DIVIDEND_PORTFOLIO_MODEL.map((s) => s.symbol),
  'SCB', 'KBANK', 'BBL', 'KTB', 'TISCO', 'KKP', 'TTB', 'PTT', 'PTTEP', 'TOP', 'ADVANC', 'LH', 'AP', 'SPALI', 'SIRI', 'RATCH', 'EGCO', 'TU', 'HMPRO',
]);

let thaiCache = { at: 0, rows: [] };

export function clearStrategyScreenerCache() {
  thaiCache = { at: 0, rows: [] };
}

function isInBuyZone(row) {
  return Boolean(
    row?.plan &&
    Number.isFinite(row.price) &&
    Number.isFinite(row.plan.entry) &&
    Number.isFinite(row.plan.stopLoss) &&
    row.price <= row.plan.entry * 1.018 &&
    row.price >= row.plan.stopLoss
  );
}

export function matchesThaiPreset(row, preset = 'all') {
  if (!row || ['stale', 'unavailable'].includes(row.status)) return preset === 'all';
  switch (preset) {
    case 'all':
      return true;
    case 'buyzone':
      return isInBuyZone(row);
    case 'smc-bos':
      return Boolean(row.smc?.recentBos || row.smc?.recentChoch);
    case 'smc-zone':
      return Boolean(row.smc?.obRetest || row.smc?.fvgRetest);
    case 'smc-sweep':
      return Boolean(row.smc?.sweep);
    case 'stage2':
      return Boolean(row.templatePass || (row.stage === 2 && (row.score ?? 0) >= 5));
    case 'breakout':
      return Boolean(row.volumeBreakout || (Number.isFinite(row.rvol) && row.rvol >= 1.25 && (row.changePercent ?? 0) > 0));
    case 'dividend':
      if (Number.isFinite(row.pe) && Number.isFinite(row.dividendPercent)) {
        return row.pe > 0 && row.pe <= 15 && row.dividendPercent >= 3;
      }
      return SETHD_DIVIDEND_SYMBOLS.has(row.symbol) && row.stage !== 4;
    case 'pullback':
      return Boolean(row.pullback);
    default:
      return true;
  }
}

function scoreForPreset(row, preset) {
  const base =
    (row.templatePass ? 28 : 0) +
    (row.stage === 2 ? 16 : row.stage === 1 ? 6 : 0) +
    (Number.isFinite(row.score) ? row.score * 3.5 : 0) +
    (isInBuyZone(row) ? 14 : 0) +
    (row.smc?.primarySetup ? 10 : 0) +
    (Number.isFinite(row.rvol) ? Math.min(12, row.rvol * 4) : 0);

  if (preset === 'buyzone') {
    const gap = row.plan?.entry ? Math.abs(row.price - row.plan.entry) / Math.max(0.01, row.plan.entry) : 0.05;
    return base + Math.max(0, 20 - gap * 400);
  }
  if (preset === 'smc-bos') {
    return base + (row.smc?.recentChoch ? 22 : 0) + (row.smc?.recentBos ? 18 : 0);
  }
  if (preset === 'smc-zone') {
    return base + (row.smc?.obRetest ? 20 : 0) + (row.smc?.fvgRetest ? 18 : 0);
  }
  if (preset === 'smc-sweep') {
    return base + (row.smc?.sweep ? 25 : 0) + (Number.isFinite(row.rvol) ? row.rvol * 5 : 0);
  }
  if (preset === 'breakout') {
    return base + (Number.isFinite(row.rvol) ? row.rvol * 14 : 0) + Math.max(0, row.changePercent ?? 0) * 3;
  }
  if (preset === 'pullback') {
    return base + (row.plan?.stopPercent ? Math.max(0, 12 - row.plan.stopPercent * 2) : 0);
  }
  if (preset === 'dividend') {
    return base + (Number.isFinite(row.dividendPercent) ? row.dividendPercent * 4 : 8) + (row.stage === 2 ? 10 : 0);
  }
  return base;
}

function diversifyBySector(rows) {
  const buckets = new Map();
  for (const row of rows) {
    const group = row.sectorGroup || 'other';
    if (!buckets.has(group)) buckets.set(group, []);
    buckets.get(group).push(row);
  }
  const groupKeys = [...buckets.keys()];
  const out = [];
  let added = true;
  let round = 0;
  while (added) {
    added = false;
    for (const key of groupKeys) {
      const list = buckets.get(key);
      if (round < list.length) {
        out.push(list[round]);
        added = true;
      }
    }
    round += 1;
  }
  return out;
}

async function loadEnrichedThaiUniverse({ now = Date.now(), evidence = rightsEvidence(), db = storage } = {}) {
  if (thaiCache.rows.length && now - thaiCache.at < UNIVERSE_CACHE_TTL_MS) {
    return thaiCache.rows;
  }
  const catalog = universeAssetsFor('thai', 'default');
  const seriesMap = await loadStoredSeriesMap('thai', catalog, { db, now, evidence });
  const enriched = [];

  for (const asset of catalog) {
    const entry = seriesMap.get(asset.symbol);
    if (!entry?.bars?.length) continue;
    const bars = entry.bars;
    const last = bars.at(-1);
    const prev = bars.at(-2);
    if (!(last?.close > 0)) continue;
    const changePercent = prev?.close > 0 ? ((last.close / prev.close - 1) * 100) : 0;
    const row = enrichThaiRow({
      instrumentId: asset.instrumentId,
      symbol: asset.symbol,
      name: asset.name,
      sector: asset.sector ?? null,
      section: asset.sectionId ?? null,
      status: 'available',
      source: entry.source || entry.providerId,
      dataAsOf: last.time,
      receivedAt: entry.receivedAt,
      freshness: 'daily-snapshot',
      signalEligible: true,
      price: last.close,
      changePercent,
      bars,
    });
    const resolvedSector = resolveThaiSector(row.symbol, row.sector, row.sectorLabel);
    const { bars: _strippedBars, ...leanRow } = row;
    enriched.push({
      ...leanRow,
      sectorGroup: resolvedSector.id,
      sectorLabel: resolvedSector.label,
      sectorShortLabel: resolvedSector.shortLabel,
    });
  }

  if (enriched.length) {
    thaiCache = { at: now, rows: enriched };
  }
  return enriched;
}

export async function scanThaiUniverseByStrategy({
  preset = 'all',
  sectorGroup = 'all',
  offset = 0,
  limit = 8,
  now = Date.now(),
  evidence = rightsEvidence(),
  db = storage,
} = {}) {
  const safePreset = PRESET_IDS.includes(preset) ? preset : 'all';
  const safeSector = typeof sectorGroup === 'string' && sectorGroup.trim() ? sectorGroup.trim() : 'all';
  const safeLimit = Math.max(1, Math.min(24, Number(limit) || 8));

  const universeRows = await loadEnrichedThaiUniverse({ now, evidence, db });
  if (!universeRows.length) return null;

  // Compute sector statistics across the ENTIRE scanned Thai universe
  const sectorStats = THAI_SECTOR_GROUPS.map((g) => {
    const items = universeRows.filter((r) => r.sectorGroup === g.id);
    if (!items.length) return null;
    return {
      id: g.id,
      shortLabel: g.shortLabel,
      total: items.length,
      advancing: items.filter((r) => (r.changePercent ?? 0) > 0).length,
      inBuyZone: items.filter((r) => isInBuyZone(r)).length,
    };
  }).filter(Boolean);

  const otherItems = universeRows.filter((r) => !THAI_SECTOR_GROUPS.some((g) => g.id === r.sectorGroup));
  if (otherItems.length) {
    sectorStats.push({
      id: 'other',
      shortLabel: 'SET / mai อื่นๆ',
      total: otherItems.length,
      advancing: otherItems.filter((r) => (r.changePercent ?? 0) > 0).length,
      inBuyZone: otherItems.filter((r) => isInBuyZone(r)).length,
    });
  }

  const sectorFiltered = safeSector === 'all'
    ? universeRows
    : universeRows.filter((r) => r.sectorGroup === safeSector);

  // Compute formula counts across the entire universe (scoped to active sector if selected)
  const presetCounts = {};
  for (const id of PRESET_IDS) {
    presetCounts[id] = sectorFiltered.filter((r) => matchesThaiPreset(r, id)).length;
  }

  const matched = sectorFiltered
    .filter((r) => matchesThaiPreset(r, safePreset))
    .sort((a, b) => scoreForPreset(b, safePreset) - scoreForPreset(a, safePreset) || a.symbol.localeCompare(b.symbol));

  const ordered = safePreset === 'all' && safeSector === 'all' ? diversifyBySector(matched) : matched;
  const totalMatched = ordered.length;
  const parsedOffset = Math.max(0, Math.floor(Number(offset) || 0));
  const safeOffset = totalMatched > 0 ? parsedOffset % totalMatched : 0;

  let pageRows = ordered.slice(safeOffset, safeOffset + safeLimit);
  if (pageRows.length < safeLimit && totalMatched > safeLimit) {
    pageRows = [...pageRows, ...ordered.slice(0, safeLimit - pageRows.length)];
  }

  const catalogTotal = universeAssetsFor('thai', 'default').length;
  return {
    status: 'available',
    market: 'thai',
    isLiveFeed: false,
    dataMode: 'daily-snapshot',
    strategyScreener: true,
    generatedAt: new Date(now).toISOString(),
    preset: safePreset,
    sectorGroup: safeSector,
    offset: safeOffset,
    limit: safeLimit,
    totalMatched,
    universeTotal: universeRows.length,
    hasMore: totalMatched > safeLimit,
    rows: pageRows,
    presetCounts,
    sectorStats,
    scanSummary: {
      catalogTotal,
      evaluatedTotal: universeRows.length,
      selectedPoolSize: pageRows.length,
      totalMatched,
      nonRepeatingCycle: true,
    },
    stats: {
      expected: catalogTotal,
      observed: universeRows.length,
      stage2: universeRows.filter((r) => r.stage === 2).length,
      surge: universeRows.filter((r) => (r.rvol ?? 0) >= 1.5).length,
      rsLeaders: [],
      advance: universeRows.filter((r) => (r.changePercent ?? 0) > 0).length,
      decline: universeRows.filter((r) => (r.changePercent ?? 0) < 0).length,
      flat: universeRows.filter((r) => (r.changePercent ?? 0) === 0).length,
      index: null,
      trackRecord: null,
    },
  };
}
