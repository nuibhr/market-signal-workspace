import { currentMember, privateHeaders, sameOrigin } from '../../../membership/server.mjs';
import { membershipFor } from '../../../membership/rights.mjs';
import { isLocalDevRequest } from '../../../membership/dev-mode-policy.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../security/request-guard.mjs';
import { fetchExternalConsensus, getStockResearch, listResearchDirectory } from '../../../research/consensus-store.mjs';
import {
  buildOnlineConsensusPeriod,
  fetchOnlineStockResearch,
  formatOnlineResearchForAi,
  listAutomatedOnlineResearch,
} from '../../../research/online-automation.mjs';
import { storage } from '../../../storage/database.mjs';
import { analyzeStockWithGrok } from '../../../analysis/grok-client.mjs';
import { fetchLiveQuotesBySymbol, resolveCatalogOrDynamicAsset } from '../../../market-data/stock-doctor.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const localDev = isLocalDevRequest(request);
  const allowOnlineAuto = process.env.NODE_ENV !== 'test' && params.get('auto') !== '0';
  const forceRefresh = params.get('refresh') === '1';

  if (params.get('list') === '1') {
    const market = params.get('market') || 'all';
    const q = params.get('q') || '';
    const directory = await listResearchDirectory({ market, q, includeLocalDev: localDev });

    if (!allowOnlineAuto) {
      return Response.json({ status: 'available', localDev, ...directory }, { headers: privateHeaders });
    }

    const online = await listAutomatedOnlineResearch({ market, q, force: forceRefresh });
    const mergedBySym = new Map();
    for (const row of online.items || []) {
      mergedBySym.set(row.symbol, row);
    }
    for (const row of directory.items || []) {
      const existing = mergedBySym.get(row.symbol);
      mergedBySym.set(row.symbol, existing ? { ...existing, ...row, trailingPE: existing.trailingPE, dividendYieldPct: existing.dividendYieldPct, roePct: existing.roePct } : row);
    }
    const items = [...mergedBySym.values()].sort(
      (a, b) => (b.upsidePct ?? -9999) - (a.upsidePct ?? -9999) || (b.analystCount - a.analystCount) || a.symbol.localeCompare(b.symbol)
    );
    return Response.json(
      { status: 'available', localDev, automated: true, updatedAt: online.updatedAt, items, total: items.length },
      { headers: privateHeaders }
    );
  }

  const symbol = params.get('symbol') || '';
  if (!symbol.trim()) {
    return Response.json({ status: 'no_data', error: 'SYMBOL_REQUIRED' }, { status: 400, headers: privateHeaders });
  }

  let research = await getStockResearch(symbol, { includeLocalDev: localDev });
  if (!research) {
    return Response.json({ status: 'no_data', error: 'INVALID_SYMBOL' }, { status: 400, headers: privateHeaders });
  }

  // On-demand safe external lookup (FMP US with rights or Yahoo Finance strictly in Local Dev) if nothing stored yet
  if (research.consensusPeriods.length === 0 && (localDev || (research.market === 'us' && process.env.FMP_DISPLAY_RIGHTS_CONFIRMED === 'true'))) {
    await fetchExternalConsensus(research.symbol, { localDev });
    research = await getStockResearch(symbol, { includeLocalDev: localDev });
  }

  // Automated online research fetch (live analyst consensus, valuation fundamentals, broker actions & news)
  let onlineResearch = null;
  if (allowOnlineAuto) {
    onlineResearch = await fetchOnlineStockResearch(research.symbol, { force: forceRefresh, includeNews: true });
    if (onlineResearch?.status === 'available') {
      const autoPeriod = buildOnlineConsensusPeriod(onlineResearch);
      if (autoPeriod && research.consensusPeriods.length === 0) {
        research = {
          ...research,
          status: 'available',
          consensusPeriods: [autoPeriod],
          warnings: research.warnings.filter((w) => w !== 'NO_DATA'),
        };
      }
    }
  }

  let latestPrice = onlineResearch?.currentPrice ?? null;
  let priceDay = onlineResearch?.fetchedAt?.slice(0, 10) ?? null;
  try {
    const asset = resolveCatalogOrDynamicAsset(research.symbol, research.market || 'thai');
    if (asset && process.env.NODE_ENV !== 'test' && latestPrice === null) {
      const liveQuotes = await fetchLiveQuotesBySymbol([asset]);
      const lq = liveQuotes.get(asset.symbol);
      if (lq && Number.isFinite(lq.price)) {
        latestPrice = lq.price;
        priceDay = lq.priceDay;
      }
    }
    if (latestPrice === null) {
      const row = await storage.first(
        "SELECT time, bar_json FROM scanner_candles WHERE symbol = ? AND timeframe = '1d' ORDER BY time DESC LIMIT 1",
        research.symbol
      );
      if (row?.bar_json) {
        const bar = JSON.parse(row.bar_json);
        if (Number.isFinite(Number(bar?.close))) {
          latestPrice = Number(bar.close);
          priceDay = row.time;
        }
      }
    }
  } catch { }

  return Response.json({ ...research, onlineResearch, latestPrice, priceDay, automated: allowOnlineAuto }, { headers: privateHeaders });
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  const member = await currentMember(request);
  if (!member) {
    return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
  }
  const caps = membershipFor(member).capabilities;
  if (!caps.aiQuestions && !caps.manualDailyScan) {
    return Response.json({ error: 'MEMBERSHIP_REQUIRED' }, { status: 403, headers: privateHeaders });
  }
  const limited = await rateLimit('research-analyze', member.id, 10);
  if (limited) return limited;

  let body;
  try {
    body = await readJsonBody(request, 8192);
  } catch (err) {
    return requestErrorResponse(err);
  }

  const symbol = String(body?.symbol || '').trim().toUpperCase();
  if (!symbol) {
    return Response.json({ error: 'SYMBOL_REQUIRED' }, { status: 400, headers: privateHeaders });
  }

  const localDev = isLocalDevRequest(request);
  try {
    let enrichedSnapshot = body?.snapshot ? { ...body.snapshot } : {};
    if (process.env.NODE_ENV !== 'test') {
      const online = await fetchOnlineStockResearch(symbol, { includeNews: true }).catch(() => null);
      if (online?.status === 'available') {
        if (!enrichedSnapshot.price && online.currentPrice != null) enrichedSnapshot.price = online.currentPrice;
        enrichedSnapshot.onlineResearchSummary = formatOnlineResearchForAi(online);
      }
    }
    const result = await analyzeStockWithGrok(symbol, {
      clientSnapshot: Object.keys(enrichedSnapshot).length ? enrichedSnapshot : null,
      includeLocalDev: localDev,
    });
    return Response.json(result, { headers: privateHeaders });
  } catch (err) {
    const code = err?.message || 'AI_UNAVAILABLE';
    return Response.json({ status: 'unavailable', error: code }, { status: 503, headers: privateHeaders });
  }
}
