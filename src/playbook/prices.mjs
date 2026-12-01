import { ALL_ASSETS } from '../markets/catalog.mjs';
import { CANDLE_MS } from '../community/weekly-2r-calendar.mjs';
import { displayRights } from '../market-data/contracts/v1/pipeline.mjs';
import { intradayDisplayAllowed, readStockIntraday } from '../market-data/stock-intraday.mjs';

export function playbookProviders(market, now, evidence, env) {
  return (market === 'us' ? ['fmp', 'yahoo'] : ['settrade', 'yahoo'])
    .filter(provider => intradayDisplayAllowed(provider, env) && displayRights(evidence, market, provider, now) === 'CONFIRMED');
}

export async function playbookReferencePrices(market, picks, { now, evidence, env, read = readStockIntraday,
  waitMs = 7_500 }) {
  const providers = playbookProviders(market, now, evidence, env);
  if (!providers.length) return picks;

  const frozen = [...picks];
  let timer;
  const pending = Promise.allSettled(picks.map(async (pick, index) => {
    const asset = ALL_ASSETS.find(value => value.id === market && value.instrumentId === pick.instrumentId);
    if (!asset) return;
    const series = await read(asset, providers);
    const price = series.bars.at(-1)?.close;
    const asOf = Date.parse(series.dataAsOf);
    const original = Date.parse(pick.referenceAt);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(asOf) || asOf > now - CANDLE_MS ||
        (Number.isFinite(original) && asOf <= original)) return;
    frozen[index] = { ...pick, referencePrice: Number(price.toFixed(4)), referenceAt: new Date(asOf).toISOString(),
      referenceSource: series.source, referenceFrame: '15m' };
  }));

  // Slow provider calls must not delay a scheduled post. Keep the validated scan
  // reference for symbols whose more recent candle is not available in time.
  try { await Promise.race([pending, new Promise(resolve => { timer = setTimeout(resolve, waitMs); })]); }
  finally { clearTimeout(timer); }
  return frozen.slice();
}
