import { randomUUID } from 'node:crypto';
import {
  formatTelegramMarketPlaybookMessage,
  resolveTelegramCategoryDestination,
  sendTelegramMessage,
  TELEGRAM_MARKET_CATEGORIES,
} from './broadcaster.mjs';
import { telegramHistory } from './history.mjs';
import { dayKeyForMarket } from '../market-data/contracts/v1/universe-scanner.mjs';

export function extractPlaybookPicks(market, compatPayload, limit = 5) {
  const sourceRows =
    market === 'dr'
      ? compatPayload?.scoredDRs ?? []
      : compatPayload?.rows ?? [];

  const picks = [];
  for (const r of sourceRows) {
    let entry = null;
    let tp1 = null;
    let sl = null;
    let note = '';

    if (market === 'dr') {
      entry = Number(r.scored?.entry ?? r.currentPrice ?? r.price);
      tp1 = Number(r.scored?.tp1 ?? r.tp1);
      sl = Number(r.scored?.sl ?? r.stopLoss);
      const sc = r.scored?.totalScore ?? r.score;
      note = Number.isFinite(sc) ? `DR Score ${sc}/14` : 'DR Watch';
    } else if (market === 'us') {
      entry = Number(r.entry ?? r.price);
      tp1 = Number(r.tp1);
      sl = Number(r.stopLoss);
      const st = r.stage ? `Stage ${r.stage}` : 'US Stage 2';
      note = Number.isFinite(r.rsRating) ? `${st} · RS ${r.rsRating}` : st;
    } else {
      entry = Number(r.plan?.entry ?? r.price);
      tp1 = Number(r.plan?.minimumTarget ?? r.tp1);
      sl = Number(r.plan?.stopLoss ?? r.stopLoss);
      const st = r.stage ? `Stage ${r.stage}` : 'SET';
      note = Number.isFinite(r.score) ? `${st} · คะแนน ${r.score}/8` : st;
    }

    if (!r.symbol || ![entry, tp1, sl].every((n) => Number.isFinite(n) && n > 0)) continue;
    picks.push({ symbol: r.symbol, entry, tp1, sl, note });
    if (picks.length >= limit) break;
  }
  return picks;
}

export async function broadcastMarketScanPlaybook(
  market,
  {
    round = 'morning_0930',
    compatPayload,
    regime = null,
    force = false,
    env = process.env,
    send = sendTelegramMessage,
    history = telegramHistory,
    actorId = 'system-scanner',
    now = Date.now(),
  } = {}
) {
  if (!TELEGRAM_MARKET_CATEGORIES[market]) {
    return { ok: false, sent: false, market, reason: 'UNSUPPORTED_MARKET' };
  }

  const dest = resolveTelegramCategoryDestination(market, env);
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token || !dest.chatId) {
    return { ok: false, sent: false, market, reason: 'TELEGRAM_NOT_CONFIGURED' };
  }

  const picks = extractPlaybookPicks(market, compatPayload);
  if (!picks.length) {
    return { ok: false, sent: false, market, reason: 'NO_VALID_PICKS', picksCount: 0 };
  }

  const dayKey = dayKeyForMarket(market, now);
  const baseId = `playbook:${market}:${round}:${dayKey}`;
  const deliveryId = force ? `${baseId}:${randomUUID().slice(0, 8)}` : baseId;
  const cat = TELEGRAM_MARKET_CATEGORIES[market];
  const summary = `[${cat.badge}] ${round} · ${picks.map((p) => p.symbol).join(', ')}`;

  const claimed = await history.start({ id: deliveryId, actor: actorId, summary });
  if (!claimed) {
    return { ok: true, sent: false, skippedDuplicate: true, market, round, dayKey, deliveryId, picksCount: picks.length };
  }

  const defaultRegime =
    market === 'thai'
      ? 'SET100 + mai · สแกนครบทั้งตลาดคัดไม่ซ้ำ'
      : market === 'dr'
        ? 'DR80 หุ้นโลก · สแกนครบ 141 ตัวไม่ซ้ำ'
        : 'US S&P 500 Stage 2 · สแกนครบไม่ซ้ำ';

  const text = formatTelegramMarketPlaybookMessage({
    category: market,
    round,
    picks,
    regime: regime || defaultRegime,
    appOrigin: env.APP_ORIGIN || 'http://localhost:3000',
  });

  try {
    const res = await send({
      token,
      chatId: dest.chatId,
      messageThreadId: dest.messageThreadId,
      text,
      parseMode: 'HTML',
    });
    await history.finish(deliveryId, 'SENT', res.messageId);
    return {
      ok: true,
      sent: true,
      market,
      round,
      dayKey,
      deliveryId,
      messageId: res.messageId,
      chatIdMasked: String(dest.chatId).slice(0, 5) + '***',
      messageThreadId: dest.messageThreadId,
      picks: picks.map((p) => p.symbol),
      picksCount: picks.length,
    };
  } catch (err) {
    await history.finish(deliveryId, 'FAILED', null);
    return { ok: false, sent: false, market, round, dayKey, deliveryId, error: err?.message || 'TELEGRAM_DISPATCH_FAILED' };
  }
}
