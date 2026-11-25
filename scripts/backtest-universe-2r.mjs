import { storage } from '../src/storage/database.mjs';
import { ALL_ASSETS } from '../src/markets/catalog.mjs';
import { computeHistorical2RStats } from '../src/market-data/contracts/v1/adapters.mjs';

const MARKET_ARG = (process.argv[2] || 'all').toLowerCase();
const MODEL_ID = 'universe-2r-eod-v1';

async function loadMarketBars(market) {
  const catalog = ALL_ASSETS.filter((a) => a.id === market);
  const symbols = catalog.map((a) => a.symbol);
  if (!symbols.length) return [];

  const rows = await storage.all(
    "SELECT symbol, time, bar_json FROM scanner_candles WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?)) ORDER BY symbol ASC, time ASC",
    JSON.stringify(symbols)
  );

  const grouped = new Map();
  for (const r of rows || []) {
    let b;
    try {
      b = JSON.parse(r.bar_json);
    } catch {
      continue;
    }
    if (![b.open, b.high, b.low, b.close].every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)) continue;
    if (!grouped.has(r.symbol)) grouped.set(r.symbol, []);
    grouped.get(r.symbol).push({
      time: r.time,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: Number.isFinite(b.volume) && b.volume >= 0 ? b.volume : 0,
    });
  }

  return [...grouped.entries()].map(([symbol, bars]) => ({ symbol, bars }));
}

function breakdownTrades(trades) {
  const bySetup = {};
  const byStage = {};
  const bySymbol = new Map();

  for (const t of trades) {
    for (const [bucket, key] of [
      [bySetup, t.setup || 'UNKNOWN'],
      [byStage, t.stage || 'UNKNOWN'],
    ]) {
      if (!bucket[key]) bucket[key] = { trades: 0, wins: 0, losses: 0, sumR: 0, grossWinR: 0, grossLossR: 0 };
      bucket[key].trades++;
      if (t.netR > 0) {
        bucket[key].wins++;
        bucket[key].grossWinR += t.netR;
      } else {
        bucket[key].losses++;
        bucket[key].grossLossR += Math.abs(t.netR);
      }
      bucket[key].sumR += t.netR;
    }

    const sym = bySymbol.get(t.symbol) || { symbol: t.symbol, trades: 0, wins: 0, sumR: 0 };
    sym.trades++;
    if (t.netR > 0) sym.wins++;
    sym.sumR += t.netR;
    bySymbol.set(t.symbol, sym);
  }

  const finalize = (obj) =>
    Object.fromEntries(
      Object.entries(obj).map(([k, v]) => [
        k,
        {
          trades: v.trades,
          winRate: Number(((v.wins / v.trades) * 100).toFixed(1)),
          expectancyR: Number((v.sumR / v.trades).toFixed(3)),
          netReturnR: Number(v.sumR.toFixed(2)),
          profitFactor: v.grossLossR > 0 ? Number((v.grossWinR / v.grossLossR).toFixed(2)) : null,
        },
      ])
    );

  const symList = [...bySymbol.values()]
    .map((s) => ({ ...s, sumR: Number(s.sumR.toFixed(2)), winRate: Number(((s.wins / s.trades) * 100).toFixed(1)) }))
    .sort((a, b) => b.sumR - a.sumR);

  return {
    bySetup: finalize(bySetup),
    byStage: finalize(byStage),
    top5Symbols: symList.slice(0, 5),
    bottom5Symbols: symList.slice(-5).reverse(),
  };
}

async function runMarket(market) {
  const rows = await loadMarketBars(market);
  const stats = computeHistorical2RStats(rows, market);
  if (!stats) {
    return { market, evaluatedSymbols: rows.length, closed: 0, message: 'NO_TRADES' };
  }

  const detail = breakdownTrades(stats.trades || []);
  const reportDay = new Date().toISOString().slice(0, 10);
  const summary = {
    market,
    model: MODEL_ID,
    basis: stats.basis,
    validated: stats.validated,
    method: stats.method,
    costPct: stats.costPct,
    evaluatedSymbols: stats.symbols,
    from: stats.from,
    to: stats.to,
    closed: stats.closed,
    wins: stats.wins,
    losses: stats.losses,
    winRate: stats.winRate,
    avgWinPct: stats.avgWinPct,
    avgLossPct: stats.avgLossPct,
    netRr: stats.netRr,
    profitFactor: stats.profitFactor,
    expectancyR: stats.expectancyR,
    netReturnR: stats.netReturnR,
    maxDrawdownR: stats.maxDrawdownR,
    ...detail,
  };

  await storage.run(
    `INSERT INTO historical_replay_summaries(report_day, market, symbol, model, result_json, updated_at)
     VALUES (?, ?, '__ALL__', ?, ?, ?)
     ON CONFLICT(report_day, market, symbol, model) DO UPDATE SET
       result_json = excluded.result_json, updated_at = excluded.updated_at`,
    reportDay,
    market,
    MODEL_ID,
    JSON.stringify(summary),
    new Date().toISOString()
  );

  return summary;
}

async function main() {
  const markets = MARKET_ARG === 'all' ? ['thai', 'dr', 'us'] : [MARKET_ARG];
  const results = [];
  for (const m of markets) {
    if (!['thai', 'dr', 'us'].includes(m)) continue;
    results.push(await runMarket(m));
  }
  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
