import { setTimeout as delay } from 'node:timers/promises';
import { storage, operation } from '../storage/database.mjs';
import { createSettradeClient, createTfexClient, MAX_CANDLE_BARS } from '../market-data/settrade.mjs';
import { canonicalSharedSeries } from '../market-data/shared-policy.mjs';
import { getYahooHistory } from '../market-data/yahoo-history.mjs';
import { delayedChartSeries } from '../market-data/delayed-candles.mjs';
import { dailyWindow } from '../scanner/daily.mjs';
import { awardWeekly2RTp } from './economy.mjs';
import { weekly2RAsset, weekly2RSourceAllowed } from './weekly-2r-rules.mjs';
import { CANDLE_MS, PLAN_MS, weekly2RSlots } from './weekly-2r-calendar.mjs';

const SETTLEMENT_INTERVAL_MS = 5 * 60_000;
const settrade = createSettradeClient({ marketDataJob: true });
const tfex = createTfexClient({ marketDataJob: true });

export async function readWeekly2RSeries(asset, now = Date.now()) {
  if (!weekly2RSourceAllowed(asset.id, now)) throw new Error('DISPLAY_RIGHTS_NOT_CONFIRMED');
  const series = asset.id === 'us'
    ? await getYahooHistory(asset, '15m', { marketDataJob: true })
    : await (asset.id === 'tfex' ? tfex : settrade).getCandles(asset.symbol, '15m', MAX_CANDLE_BARS);
  const canonical = canonicalSharedSeries(series, asset);
  const checked = delayedChartSeries(canonical, asset, '15m', now);
  if (!checked) throw new Error('INVALID_2R_PRICE_SERIES');
  return { source: canonical.source, bars: checked.bars };
}

export function evaluateWeekly2R(plan, series, now, asset) {
  const submitted = Date.parse(plan.created_at);
  const expires = submitted + PLAN_MS;
  const through = Math.min(expires, now - CANDLE_MS);
  const byTime = new Map();
  const duplicateTimes = new Set();
  for (const bar of series?.bars ?? []) {
    if (!Number.isSafeInteger(bar.time) || bar.time <= 0) continue;
    const open = bar.time * 1000;
    if (open < submitted || open + CANDLE_MS > through) continue;
    if (byTime.has(open)) duplicateTimes.add(open);
    byTime.set(open, bar);
  }

  const bars = [];
  let entryTime = null;
  const verified = (status, at, decisionTime = null) => ({
    status, at, state: null,
    evidence: { source: series?.source, entryTime, decisionTime, bars },
  });

  if (!asset || !Number.isFinite(submitted)) return { state: 'missing' };
  for (const open of weekly2RSlots(asset, submitted, through)) {
    const bar = byTime.get(open);
    if (!bar || duplicateTimes.has(open) ||
        ![bar.open, bar.high, bar.low, bar.close].every(value => Number.isFinite(value) && value > 0) ||
        bar.high < Math.max(bar.open, bar.low, bar.close) || bar.low > Math.min(bar.open, bar.close) ||
        !Number.isFinite(bar.volume) || bar.volume < 0) return { state: 'missing' };

    const { time, open: first, high, low, close, volume } = bar;
    bars.push({ time, open: first, high, low, close, volume });
    if (bar.volume === 0) continue;
    const enteredEarlier = entryTime !== null;
    if (!enteredEarlier && bar.low <= plan.entry_price && bar.high >= plan.entry_price) entryTime = bar.time;
    if (entryTime === null) continue;

    const stopHit = plan.direction === 'SHORT' ? bar.high >= plan.stop_loss : bar.low <= plan.stop_loss;
    const targetHit = plan.direction === 'SHORT' ? bar.low <= plan.target_price : bar.high >= plan.target_price;
    if (stopHit) return verified('hit_sl', open + CANDLE_MS, bar.time);
    // A high or low in the entry candle may precede the entry.
    if (targetHit && (enteredEarlier || bar.open === plan.entry_price)) {
      return verified('hit_tp', open + CANDLE_MS, bar.time);
    }
  }
  if (through >= expires && bars.length) return verified('closed', expires);
  return { state: null };
}

async function recordResult(ideaId, { status, at, evidence, state }, now) {
  const [settlement] = await storage.batch([
    operation(`UPDATE community_weekly_2r_plans SET result=?, result_ms=?, evidence_json=?, data_state=?
      WHERE idea_id=? AND result IS NULL
        AND EXISTS(SELECT 1 FROM community_trade_ideas WHERE id=? AND status='active' AND hidden=0)`, status, at, evidence ? JSON.stringify(evidence) : null, state, ideaId, ideaId),
    operation(`UPDATE community_trade_ideas SET status=?, updated_at=?
      WHERE id=? AND status='active' AND hidden=0
        AND EXISTS(SELECT 1 FROM community_weekly_2r_plans WHERE idea_id=? AND result=? AND result_ms=?)`,
    status, new Date(now).toISOString(), ideaId, ideaId, status, at),
  ]);
  return Boolean(settlement.changes);
}

export async function settleWeekly2R({
  now = Date.now(),
  readSeries = readWeekly2RSeries,
  daily = process.env.SHARED_MARKET_DATA_MODE === 'daily',
} = {}) {
  // The VPS daily mode fetches only symbols with submitted plans, once per
  // Bangkok data round. Opening or refreshing the battle never calls a vendor.
  const dueBefore = daily ? dailyWindow(now).start : now;
  const submittedBefore = new Date(dueBefore).toISOString();
  const instruments = await storage.all(`SELECT i.market, i.symbol FROM community_weekly_2r_plans p
    JOIN community_trade_ideas i ON i.id=p.idea_id
    WHERE p.result IS NULL AND i.status='active' AND i.hidden=0 AND p.last_checked_ms<? AND i.created_at<=?
    GROUP BY i.market, i.symbol ORDER BY MIN(p.last_checked_ms), i.market, i.symbol LIMIT 20`, dueBefore, submittedBefore);
  const summary = { instruments: instruments.length, settled: 0, rewarded: 0, unavailable: 0, missingCoverage: 0, rewardRetries: 0 };

  for (const { market, symbol } of instruments) {
    const plans = await storage.all(`SELECT i.id, i.created_at, i.direction, i.entry_price, i.stop_loss, i.target_price
      FROM community_trade_ideas i JOIN community_weekly_2r_plans p ON p.idea_id=i.id
      WHERE i.market=? AND i.symbol=? AND p.result IS NULL AND i.status='active' AND i.hidden=0
        AND p.last_checked_ms<? AND i.created_at<=?`, market, symbol, dueBefore, submittedBefore);
    if (!plans.length) continue;
    const asset = weekly2RAsset(market, symbol);
    if (readSeries === readWeekly2RSeries) await delay(650);
    const series = asset ? await readSeries(asset, now).catch(() => null) : null;
    if (!series?.bars.length) summary.unavailable++;
    for (const plan of plans) {
      let result = evaluateWeekly2R(plan, series, dueBefore, asset);
      if (result.state === 'missing') summary.missingCoverage++;
      const expires = Date.parse(plan.created_at) + PLAN_MS;
      // Allow one additional week for backfill or a vendor correction.
      if (!result.status && now >= expires + PLAN_MS) {
        result = { status: 'closed', at: expires, state: 'unverified' };
      }
      if (result.status && await recordResult(plan.id, result, now)) summary.settled++;
      await storage.run(`UPDATE community_weekly_2r_plans SET last_checked_ms=?, data_state=?
        WHERE idea_id=? AND result IS NULL AND last_checked_ms<=?`, now, result.state, plan.id, now);
    }
  }

  // Pending rewards survive a restart between recording a result and crediting the wallet.
  const wins = await storage.all(`SELECT i.author_id, p.idea_id, p.result_ms FROM community_weekly_2r_plans p
    JOIN community_trade_ideas i ON i.id=p.idea_id
    WHERE p.result='hit_tp' AND p.rewarded_ms IS NULL AND p.evidence_json IS NOT NULL ORDER BY p.result_ms, p.idea_id LIMIT 100`);
  for (const win of wins) {
    try {
      const reward = await awardWeekly2RTp(win.author_id, win.result_ms);
      await storage.run('UPDATE community_weekly_2r_plans SET rewarded_ms=? WHERE idea_id=? AND rewarded_ms IS NULL', now, win.idea_id);
      if (!reward.alreadyClaimed) summary.rewarded++;
    } catch {
      summary.rewardRetries++;
    }
  }

  return summary;
}

export function startWeekly2RSettlement({ onResult, onError }) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      onResult(await settleWeekly2R());
    } catch (error) {
      onError(error);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(run, SETTLEMENT_INTERVAL_MS);
  timer.unref();
  void run();
  return () => clearInterval(timer);
}
