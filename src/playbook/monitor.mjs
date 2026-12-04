import { ALL_ASSETS } from '../markets/catalog.mjs';
import { CANDLE_MS, weekly2RSlots } from '../community/weekly-2r-calendar.mjs';
import { playbookProviders } from './prices.mjs';
import { rightsEvidence } from '../market-data/contracts/v1/runtime.mjs';
import { readStockIntraday } from '../market-data/stock-intraday.mjs';
import { duePlaybookPlans, savePlaybookProgress } from './store.mjs';

const CHECK_INTERVAL_MS = 5 * 60_000;

export function evaluatePlaybookPlan(plan, bars, asset, now) {
  const progress = JSON.parse(plan.tracking_json);
  const through = Math.min(now - CANDLE_MS, plan.expires_ms);
  const expected = through > plan.published_ms ? [...weekly2RSlots(asset, plan.published_ms, through)] : [];
  const byOpen = new Map(bars.map(bar => [bar.time * 1000, bar]));
  let status = plan.status;
  let dataState = expected.length ? 'CURRENT' : 'PENDING';
  for (const open of expected) {
    const bar = byOpen.get(open);
    if (bar?.volume > 0 && open + CANDLE_MS > (progress.latestAt ?? 0)) {
      progress.latestAt = open + CANDLE_MS;
      progress.latestPrice = bar.close;
    }
  }
  for (const open of expected) {
    if (open === null) { dataState = 'CALENDAR_UNKNOWN'; break; }
    if (open < (progress.cursor ?? 0)) continue;
    const bar = byOpen.get(open);
    if (!bar) { dataState = 'GAP'; break; }
    const closeAt = open + CANDLE_MS;
    progress.cursor = closeAt;
    if (bar.volume === 0) continue;
    const firstEntry = status === 'WAITING';
    if (firstEntry) {
      if (bar.low > plan.entry || bar.high < plan.entry) continue;
      progress.enteredAt = closeAt;
      status = 'ENTERED';
    }
    const hitTarget = bar.high >= plan.tp1;
    const hitStop = bar.low <= plan.sl;
    if (!hitTarget && !hitStop) continue;
    // OHLC cannot reveal the order of touches within a single candle.
    status = (hitTarget && hitStop) || (firstEntry && bar.open !== plan.entry) ? 'REVIEW'
      : hitStop ? 'STOP' : 'TARGET';
    progress.outcomeAt = closeAt;
    progress.latestAt = closeAt;
    progress.latestPrice = bar.close;
    break;
  }
  if (through >= plan.expires_ms && dataState === 'CURRENT') {
    if (status === 'WAITING') status = 'EXPIRED';
    else if (status === 'ENTERED') status = 'ENDED';
    if (['EXPIRED', 'ENDED'].includes(status)) progress.outcomeAt = plan.expires_ms;
  }
  return { status, progress: { ...progress, dataState } };
}

export async function trackPublishedPlaybooks({ now = Date.now(), due = duePlaybookPlans, save = savePlaybookProgress,
  read = readStockIntraday, evidence = rightsEvidence(), env = process.env } = {}) {
  const plans = await due(now);
  const instruments = new Map();
  for (const plan of plans) {
    const key = [plan.market, plan.instrument_id, plan.symbol].join(':');
    if (!instruments.has(key)) instruments.set(key, []);
    instruments.get(key).push(plan);
  }
  const groups = [...instruments.values()];
  const settlements = await Promise.allSettled(Array.from({ length: Math.min(3, groups.length) }, async () => {
    while (groups.length) {
      const group = groups.shift();
      const { market, symbol, instrument_id: instrumentId } = group[0];
      const asset = ALL_ASSETS.find(value => value.instrumentId === instrumentId && value.id === market && value.symbol === symbol);
      const providers = playbookProviders(market, now, evidence, env);
      const needsBars = asset && group.some(plan => {
        const next = JSON.parse(plan.tracking_json).cursor ?? plan.published_ms;
        const through = Math.min(now - CANDLE_MS, plan.expires_ms);
        if (through <= next) return false;
        const first = weekly2RSlots(asset, next, through).next();
        return !first.done && first.value !== null;
      });
      let bars = needsBars ? null : [];
      if (needsBars && providers.length) {
        try { bars = (await read(asset, providers)).bars; } catch { /* Keep the last verified close and status. */ }
      }
      for (const plan of group) {
        const update = asset && bars ? evaluatePlaybookPlan(plan, bars, asset, now)
          : { status: plan.status, progress: { ...JSON.parse(plan.tracking_json), dataState: 'UNAVAILABLE' } };
        await save(plan, update.status, update.progress, now);
      }
    }
  }));
  if (settlements.some(result => result.status === 'rejected')) throw Error('PLAYBOOK_TRACKING_SAVE_FAILED');
  return plans.length;
}

export function startPlaybookTracking({ onError = () => {} } = {}) {
  let stopped = false;
  let timer;
  async function tick() {
    try { await trackPublishedPlaybooks(); } catch (error) { onError(error); }
    if (!stopped) timer = setTimeout(tick, CHECK_INTERVAL_MS).unref();
  }
  timer = setTimeout(tick, 30_000).unref();
  return () => { stopped = true; clearTimeout(timer); };
}
