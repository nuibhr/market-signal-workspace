import { randomUUID } from 'node:crypto';
import {
  formatTelegramMarketPlaybookMessage,
  resolveTelegramCategoryDestination,
  sendTelegramMessage,
  TELEGRAM_MARKET_CATEGORIES,
} from './broadcaster.mjs';
import { telegramHistory } from './history.mjs';
import { publishPlaybook, reservePlaybook } from '../playbook/store.mjs';
import { playbookReferencePrices } from '../playbook/prices.mjs';
import { playbookHref } from '../playbook/links.mjs';
import { ALL_ASSETS } from '../markets/catalog.mjs';
import { dayKeyForMarket } from '../market-data/contracts/v1/universe-scanner.mjs';

export function extractPlaybookPicks(market, compatPayload, limit = 5, round = 'morning_0930') {
  const sourceRows =
    market === 'dr'
      ? compatPayload?.scoredDRs ?? []
      : compatPayload?.rows ?? [];

  const allPicks = [];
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
    [entry, tp1, sl] = [entry, tp1, sl].map(n => Number(n.toFixed(4)));
    if (!(sl > 0 && sl < entry && entry < tp1)) continue;
    const reference = Number(market === 'dr' ? r.currentPrice ?? r.price : r.price);
    const referenceMs = Date.parse(r.observedAt ?? r.dataAsOf);
    const instrument = ALL_ASSETS.find(asset => asset.id === market && asset.symbol === r.symbol);
    allPicks.push({
      symbol: r.symbol, instrumentId: instrument?.instrumentId ?? null, entry, tp1, sl, note,
      referencePrice: reference > 0 && Number.isFinite(reference) ? Number(reference.toFixed(4)) : null,
      referenceAt: Number.isFinite(referenceMs) ? new Date(referenceMs).toISOString() : null,
      referenceSource: r.source ?? null,
    });
  }
  if (allPicks.length <= limit) return allPicks.slice(0, limit);
  const start = round === 'evening_1730' ? 5 : round === 'afternoon_1330' ? 3 : 0;
  const rotated = [...allPicks.slice(start % allPicks.length), ...allPicks.slice(0, start % allPicks.length)];
  return rotated.slice(0, limit);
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
    actorId = 'system-scanner',
    now = Date.now(),
    evidence = {},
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

  const picks = extractPlaybookPicks(market, compatPayload, 5, round);
  if (!picks.length) {
    return { ok: false, sent: false, market, reason: 'NO_VALID_PICKS', picksCount: 0 };
  }

  const dayKey = dayKeyForMarket(market, now);
  const baseId = `playbook:${market}:${round}:${dayKey}`;
  const deliveryId = force ? `${baseId}:${randomUUID().slice(0, 8)}` : baseId;
  const cat = TELEGRAM_MARKET_CATEGORIES[market];
  const summary = `[${cat.badge}] ${round} · ${picks.map((p) => p.symbol).join(', ')}`;

  const pricedPicks = await playbookReferencePrices(market, picks, { now, evidence, env });
  const frozenPicks = await reservePlaybook({ id: deliveryId, actor: actorId, summary, market, round, now, picks: pricedPicks });
  if (!frozenPicks) {
    return { ok: true, sent: false, skippedDuplicate: true, market, round, dayKey, deliveryId, picksCount: picks.length };
  }

  const defaultRegime =
    market === 'thai'
      ? 'SET100 + mai · แผนจากแท่งรายวัน'
      : market === 'dr'
        ? 'DR80 หุ้นโลก · แผนจากแท่งรายวัน'
        : 'US Stage 2 · แผนจากแท่งรายวัน';

  const text = formatTelegramMarketPlaybookMessage({
    category: market,
    round,
    picks: frozenPicks,
    regime: regime || defaultRegime,
    appOrigin: env.APP_ORIGIN || 'https://nugaom.io',
    trackingPath: playbookHref(market, deliveryId),
    date: new Date(now),
  });

  let res;
  try {
    res = await send({ token, chatId: dest.chatId, messageThreadId: dest.messageThreadId, text, parseMode: 'HTML' });
    if (!Number.isInteger(res?.messageId) || res.messageId <= 0) throw Error('TELEGRAM_MESSAGE_ID_MISSING');
  } catch (err) {
    if (err?.details?.ok === false) await telegramHistory.finish(deliveryId, 'FAILED', null);
    return { ok: false, sent: false, market, round, dayKey, deliveryId, reason: 'TELEGRAM_DISPATCH_FAILED' };
  }

  const publishedMs = Number.isSafeInteger(res.messageDate) && res.messageDate > 0
    ? res.messageDate * 1000
    : Date.now();
  // Retry the database acknowledgement only. Telegram may already have accepted
  // the message, so an acknowledgement failure must never send a second post.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await publishPlaybook(deliveryId, res.messageId, publishedMs);
      return {
        ok: true, sent: true, market, round, dayKey, deliveryId, messageId: res.messageId,
        chatIdMasked: String(dest.chatId).slice(0, 5) + '***',
        messageThreadId: dest.messageThreadId, picks: picks.map(p => p.symbol), picksCount: picks.length,
      };
    } catch {
      if (attempt === 2) {
        console.error('Playbook acknowledgement pending', deliveryId, res.messageId, publishedMs);
        return { ok: false, sent: true, market, round, dayKey, deliveryId, messageId: res.messageId,
          reason: 'TRACKING_ACK_PENDING', picksCount: picks.length };
      }
    }
  }
}
