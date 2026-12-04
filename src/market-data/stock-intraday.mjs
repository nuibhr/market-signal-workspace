import {createSettradeClient} from './settrade.mjs';
import {getYahooHistory} from './yahoo-history.mjs';
import {newYorkParts} from './fmp-us.mjs';
import {canonicalSharedSeries, publishSharedSeries} from './shared-policy.mjs';
import {delayedChartSeries, delayedChartSnapshot} from './delayed-candles.mjs';
import {providerFor} from './contracts/v1/adapters.mjs';

const quarter = 900_000;
const settrade = createSettradeClient({marketDataJob: true});
const flags = {settrade:'SETTRADE_DISPLAY_RIGHTS_CONFIRMED', fmp:'FMP_DISPLAY_RIGHTS_CONFIRMED', yahoo:'YAHOO_DISPLAY_RIGHTS_CONFIRMED'};
export const intradayDisplayAllowed = (provider, env = process.env) => env[flags[provider]] === 'true';

// FMP timestamps are exchange wall times. US regular sessions do not overlap a DST transition.
export async function getFmpIntraday(asset, {now = Date.now(), fetcher = fetch, apiKey = process.env.FMP_API_KEY} = {}) {
  if (!apiKey || asset.id !== 'us') throw Error('SOURCE_NOT_CONFIGURED');
  const url = new URL('https://financialmodelingprep.com/stable/historical-chart/15min');
  url.search = new URLSearchParams({symbol:asset.symbol, apikey:apiKey, from:newYorkParts(now - 14 * 86400000).day, to:newYorkParts(now).day});
  const response = await fetcher(url, {signal:AbortSignal.timeout(8000),cache:'no-store'});
  if (!response.ok) throw Error('PROVIDER_UNAVAILABLE');
  const rows = await response.json();
  if (!Array.isArray(rows)) throw Error('INVALID_SERIES');
  const bars = [];
  const offsets = new Map();
  for (const row of rows) {
    const match = /^(\d{4}-\d\d-\d\d) (\d\d):(00|15|30|45):00$/.exec(row.date);
    if (!match || (row.symbol && row.symbol !== asset.symbol)) throw Error('INVALID_SERIES');
    const [,day,hour,minute] = match;
    const minutes = Number(hour) * 60 + Number(minute);
    if (minutes < 570 || minutes >= 960) continue;
    if (!offsets.has(day)) offsets.set(day, 16 - newYorkParts(Date.parse(day+'T16:00:00Z')).minutes / 60);
    const time = Date.parse(day+'T'+hour+':'+minute+':00Z')/1000 + offsets.get(day)*3600;
    const {open,high,low,close,volume} = row;
    bars.push({time,open,high,low,close,volume});
  }
  return {symbol:asset.symbol,instrumentId:asset.instrumentId,timeframe:'15m',source:'Financial Modeling Prep',receivedAt:new Date(now).toISOString(),bars:bars.sort((a,b)=>a.time-b.time)};
}

const upstream = {
  settrade:asset=>settrade.getCandles(asset.symbol,'15m',300),
  fmp:getFmpIntraday,
  yahoo:asset=>getYahooHistory(asset,'15m',{marketDataJob:true}),
};

export function createStockIntradayReader({sources=upstream, snapshot=delayedChartSnapshot, publish=publishSharedSeries, clock=Date.now}={}) {
  const requests = new Map();
  return async function read(asset, providers) {
    const now = clock();
    const key = [asset.id,asset.instrumentId,...providers].join('|');
    const start = Math.floor(now / quarter) * quarter;
    const hit = requests.get(key);
    if (hit && hit.until > now) return hit.result;
    async function refresh() {
      let best = await snapshot(asset,'15m',now);
      if (best && !providers.includes(providerFor(best.source))) best = null;
      if (best && Date.parse(best.receivedAt) >= start) return best;
      for (const id of providers) {
        try {
          const series = canonicalSharedSeries(await sources[id](asset),asset);
          if (!series || providerFor(series.source) !== id) continue;
          const checked = delayedChartSeries(series,asset,'15m',now);
          if (!checked) continue;
          if (!best || Date.parse(checked.dataAsOf) >= Date.parse(best.dataAsOf)) {
            best = checked;
            await publish(series,asset,'15m',now).catch(()=>{});
          }
          if (best.freshness !== 'stale') break;
        } catch { /* Try the next authorized source or the last verified snapshot. */ }
      }
      if (!best) throw Error('PROVIDER_UNAVAILABLE');
      return best;
    }
    const entry = {until:start+quarter,result:refresh()};
    requests.set(key,entry);
    if (requests.size > 512) requests.delete(requests.keys().next().value);
    try { return await entry.result; }
    catch (error) { entry.until = Math.min(entry.until,clock()+30_000); throw error; }
  };
}
export const readStockIntraday = createStockIntradayReader();
