/**
 * Multi-Channel Signal Notification Broadcaster
 * Supports Telegram (Recommended: 100% Free, Unlimited Broadcasts) & LINE Messaging API.
 */

const defaultAppOrigin = (env = process.env) => env?.APP_ORIGIN || 'https://nugaom.io';

export function formatTelegramTradeMessage(signal, { appOrigin = defaultAppOrigin() } = {}) {
  const isLong = signal.side === 'LONG';
  const sideEmoji = isLong ? '🟢' : '🔴';
  const sideTh = isLong ? 'BUY (ซื้อ / ฝั่ง LONG)' : 'SHORT (ขาย / ฝั่ง SHORT)';
  const symbol = signal.symbol || 'XAUUSD';
  const entry = Number.isFinite(signal.plan?.entry) ? signal.plan.entry.toLocaleString('en-US', { maximumFractionDigits: 4 }) : (signal.trigger ?? '—');
  const stop = Number.isFinite(signal.plan?.stop) ? signal.plan.stop.toLocaleString('en-US', { maximumFractionDigits: 4 }) : (signal.stop ?? '—');
  const target = Number.isFinite(signal.plan?.target) ? signal.plan.target.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '—';
  const risk = Number.isFinite(signal.plan?.risk) ? signal.plan.risk.toFixed(2) : '—';
  const atr = Number.isFinite(signal.atr) ? signal.atr.toFixed(2) : '—';
  const timeStr = new Date(signal.signalTime ? signal.signalTime * 1000 : Date.now()).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });

  return `⚡ <b>NUGAOM AI · สัญญาณเดย์เทรด 15m คมชัด</b> ⚡
────────────────────────
🏆 <b>สินทรัพย์:</b> <code>#${symbol}</code> (${symbol.startsWith('XAU') ? 'Spot Gold / ทองคำ' : 'Forex Major'})
📊 <b>คำสั่ง:</b> ${sideEmoji} <b>${sideTh}</b>
⏱️ <b>เวลาแท่งปิด:</b> ${timeStr} น. (ไทม์เฟรม 15 นาที)

🎯 <b>จุดเข้า (Entry):</b> <code>${entry}</code>
🛑 <b>จุดตัดขาดทุน (SL):</b> <code>${stop}</code>
🏁 <b>เป้าหมายทำกำไร (TP 2R):</b> <code>${target}</code>
⚖️ <b>Risk/Reward Ratio:</b> 1 : 2.0 (ระยะเสี่ยง: ${risk} | ATR: ${atr})
💡 <b>วินัยคุมพอร์ต:</b> คุมความเสี่ยงไม่เกิน 1–2% ของเงินทุน ไม่ Overtrade
🔗 <b>เปิดดูกราฟสด & สถิติย้อนหลัง:</b> <a href="${appOrigin}/forex?symbol=${encodeURIComponent(symbol)}">เปิด Nugaom Forex Terminal ↗</a>`;
}

export function formatTelegramEaSignalMessage(eaSignal, { appOrigin = defaultAppOrigin() } = {}) {
  const isLong = eaSignal.side === 'LONG' || eaSignal.side === 'BUY';
  const sideEmoji = isLong ? '🟢' : '🔴';
  const sideTh = isLong ? 'BUY' : 'SELL';
  const symbol = eaSignal.symbol || 'XAUUSD';
  const strategyName = eaSignal.strategyName || 'Gold London/NY Trend Pullback';
  const stage = eaSignal.stage || 'ENTRY';

  const stageLabels = {
    ENTRY: '⚡ เข้าไม้ใหม่ (NEW ENTRY)',
    LOCK_PROFIT: '🛡️ ขยับ SL ล็อคกำไรหน้าทุน (LOCK PROFIT)',
    TP1: '🎯 ถึงเป้าหมาย TP1 (เก็บเงินสด 50%)',
    TP2: '🏁 ปิดรันเนอร์ TP2 (จบรอบเทรนด์)',
  };

  const stageHeader = stageLabels[stage] || stageLabels.ENTRY;
  const entry = Number.isFinite(eaSignal.entry) ? eaSignal.entry.toLocaleString('en-US', { maximumFractionDigits: 4 }) : (eaSignal.entry ?? '—');
  const stopLoss = Number.isFinite(eaSignal.stopLoss) ? eaSignal.stopLoss.toLocaleString('en-US', { maximumFractionDigits: 4 }) : (eaSignal.stopLoss ?? '—');
  const lockBuffer = Number.isFinite(eaSignal.lockBuffer) ? eaSignal.lockBuffer.toLocaleString('en-US', { maximumFractionDigits: 4 }) : (eaSignal.lockBuffer ?? '—');
  const tp1 = Number.isFinite(eaSignal.tp1) ? eaSignal.tp1.toLocaleString('en-US', { maximumFractionDigits: 4 }) : (eaSignal.tp1 ?? '—');
  const tp2 = Number.isFinite(eaSignal.tp2) ? eaSignal.tp2.toLocaleString('en-US', { maximumFractionDigits: 4 }) : (eaSignal.tp2 ?? '—');
  const lotSize = eaSignal.recommendedLot || '0.02 - 0.05 Lot';
  const timeStr = new Date(eaSignal.time ? eaSignal.time * 1000 : Date.now()).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });

  const actionTip = stage === 'ENTRY'
    ? '1. เปิดแอป MT4/MT5 กรอก Entry, SL, TP1 ตามตัวเลขด้านบน\n2. ตั้งเตือนเมื่อราคาแตะจุด Lock Profit เพื่อเลื่อน SL มากันทุน'
    : stage === 'LOCK_PROFIT'
    ? `⚠️ <b>กรุณาขยับ Stop Loss ในแอป MT4/MT5 มาที่ ${lockBuffer} ทันที</b> ไม้นี้จะกลายเป็น Risk-Free 100%`
    : 'ปิดทำกำไรตามแผน ปลอดภัยและรักษาวินัย';

  return `🤖 <b>NUGAOM AI · PRO COPY EA STABLE SIGNAL</b> 🤖
────────────────────────
📢 <b>สถานะคำสั่ง:</b> <b>${stageHeader}</b>
🏆 <b>สินทรัพย์:</b> <code>#${symbol}</code>
📐 <b>กลยุทธ์:</b> ${strategyName}
📊 <b>ทิศทาง:</b> ${sideEmoji} <b>${sideTh}</b>
⏱️ <b>เวลาส่งสัญญาณ:</b> ${timeStr} น.

🎯 <b>ราคาเข้า (Entry):</b> <code>${entry}</code>
🛑 <b>ตัดขาดทุน (Initial SL):</b> <code>${stopLoss}</code>
🛡️ <b>จุดล็อคทุน (Lock Profit @ +1R):</b> <code>${lockBuffer}</code> (+0.5R Buffer)
💰 <b>เป้า 1 (TP1 50%):</b> <code>${tp1}</code>
🚀 <b>เป้า 2 (TP2 Runner):</b> <code>${tp2}</code>
📦 <b>ขนาด Lot แนะนำ:</b> <code>${lotSize}</code> (พอร์ต $500–$1,000)
────────────────────────
💡 <b>วิธีปฏิบัติใน 15 วินาที:</b>
${actionTip}
🔗 <b>เปิดดูผลงาน Live Ledger:</b> <a href="${appOrigin}/forex">เปิดดู Pro Copy EA Terminal ↗</a>`;
}

export function formatTelegramAdminAnnouncement({ title, body, author = 'แอดมินน้องนักออม', appOrigin = defaultAppOrigin() } = {}) {
  const timeStr = new Date().toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
  const dateStr = new Date().toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium' });

  return `📢 <b>NUGAOM AI · ประกาศสำคัญจากทีมงาน VIP</b> 📢
────────────────────────
📌 <b>หัวข้อ:</b> <b>${title}</b>
⏱️ <b>เวลา:</b> ${dateStr} ${timeStr} น.
👤 <b>ผู้ดูแล:</b> ${author}

${body}
────────────────────────
🔗 <b>เข้าสู่ระบบสมาชิก VIP:</b> <a href="${appOrigin}/account">เปิด Nugaom Member Portal ↗</a>`;
}

export const TELEGRAM_MARKET_CATEGORIES = Object.freeze({
  thai: {
    id: 'thai',
    badge: '🇹🇭 โพยหุ้นไทย SET100',
    hashtag: '#หุ้นไทย #SET100',
    path: '/thai',
    envChatKey: 'TELEGRAM_CHAT_ID_THAI',
    envThreadKey: 'TELEGRAM_THREAD_ID_THAI',
    scheduleNote: '09:30 โพยเช้า · 13:30 โพยบ่าย · 17:30 การบ้านเย็น',
  },
  dr: {
    id: 'dr',
    badge: '🌐 โพย DR80 หุ้นโลก',
    hashtag: '#DR80 #หุ้นต่างประเทศ',
    path: '/dr',
    envChatKey: 'TELEGRAM_CHAT_ID_DR',
    envThreadKey: 'TELEGRAM_THREAD_ID_DR',
    scheduleNote: '09:30 โพยเช้า · 13:30 โพยบ่าย · 17:30 การบ้านเย็น (เทียบ Fair Value)',
  },
  tfex: {
    id: 'tfex',
    badge: '⚡ โพย TFEX & SET50 Futures',
    hashtag: '#TFEX #S50 #GO',
    path: '/tfex',
    envChatKey: 'TELEGRAM_CHAT_ID_TFEX',
    envThreadKey: 'TELEGRAM_THREAD_ID_TFEX',
    scheduleNote: '09:30 เปิดตลาดเช้า · 13:30 เปิดตลาดบ่าย · แจ้งเตือน LONG/SHORT',
  },
  us: {
    id: 'us',
    badge: '🇺🇸 โพยหุ้นอเมริกา S&P 500',
    hashtag: '#USStocks #Stage2 #Nugaom2R',
    path: '/us',
    envChatKey: 'TELEGRAM_CHAT_ID_US',
    envThreadKey: 'TELEGRAM_THREAD_ID_US',
    scheduleNote: '19:30 ตั้งคำสั่ง GTC ล่วงหน้า · 06:00 สรุปปิดตลาดสหรัฐฯ',
  },
  forex: {
    id: 'forex',
    badge: '🥇 โพย Forex & Gold (Pro Copy EA)',
    hashtag: '#XAUUSD #Forex #ProCopyEA',
    path: '/forex',
    envChatKey: 'TELEGRAM_CHAT_ID_FOREX',
    envThreadKey: 'TELEGRAM_THREAD_ID_FOREX',
    scheduleNote: 'แจ้งเตือนเรียลไทม์ 4 จังหวะ (Entry / Lock Profit / TP1 / TP2)',
  },
});

export const TELEGRAM_ROUND_LABELS = Object.freeze({
  morning_0930: '🌅 รอบเช้า 09:30 น. · เช้านี้เล่นอะไรดี?',
  afternoon_1330: '☀️ รอบบ่าย 13:30 น. · บ่ายนี้เล่นอะไรดี?',
  evening_1730: '🌙 รอบเย็น 17:30 น. · หุ้นการบ้านเฝ้าพรุ่งนี้ (คัดชุดใหม่ไม่ซ้ำรอบเช้า)',
});

export function resolveTelegramCategoryDestination(category = 'thai', env = process.env, explicitThreadId = null) {
  const cat = TELEGRAM_MARKET_CATEGORIES[category] || TELEGRAM_MARKET_CATEGORIES.thai;
  const chatId = (cat.envChatKey && env?.[cat.envChatKey]) ? env[cat.envChatKey] : env?.TELEGRAM_CHAT_ID;
  const rawThread = explicitThreadId ?? (cat.envThreadKey ? env?.[cat.envThreadKey] : null);
  const parsedThread = Number(rawThread);
  const messageThreadId = Number.isInteger(parsedThread) && parsedThread > 0 ? parsedThread : null;
  return { chatId, messageThreadId, categoryMeta: cat };
}

function parseTelegramStaffRoutes(env = process.env) {
  const raw = env?.TELEGRAM_STAFF_ROUTES_JSON;
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function resolveTelegramStaffLeadDestination(brokerId, env = process.env, brokerTeam = null) {
  let chatId = null;
  let threadId = null;
  const teamLower = brokerTeam ? String(brokerTeam).trim().toLowerCase() : null;
  const teamUpper = brokerTeam ? String(brokerTeam).trim().toUpperCase() : null;

  // 0. Compact JSON routing config (fits within Cloudflare Workers 64-var limit cleanly)
  const routes = parseTelegramStaffRoutes(env);
  const brokerRoute = routes?.leads?.[brokerId];
  if (brokerRoute && typeof brokerRoute === 'object') {
    const teamRoute = teamLower ? brokerRoute.teams?.[teamLower] : null;
    chatId = teamRoute?.chatId || brokerRoute.chatId || null;
    threadId = teamRoute?.threadId ?? brokerRoute.threadId ?? null;
  }

  // 1. Broker-specific (or staff sub-team Topic / Channel) dedicated env vars
  if (!chatId && !threadId) {
    if (brokerId === '003') {
      if (teamUpper) {
        chatId = env?.[`TELEGRAM_CHAT_ID_LEADS_PI_${teamUpper}`] || null;
        threadId = env?.[`TELEGRAM_THREAD_ID_LEADS_PI_${teamUpper}`] || null;
      }
      if (!chatId) chatId = env?.TELEGRAM_CHAT_ID_LEADS_PI || env?.TELEGRAM_CHAT_ID_PI || null;
      if (!threadId) threadId = env?.TELEGRAM_THREAD_ID_LEADS_PI || null;
    } else if (brokerId === '022') {
      if (teamUpper) {
        chatId = env?.[`TELEGRAM_CHAT_ID_LEADS_TRINITY_${teamUpper}`] || null;
        threadId = env?.[`TELEGRAM_THREAD_ID_LEADS_TRINITY_${teamUpper}`] || null;
      }
      if (!chatId) chatId = env?.TELEGRAM_CHAT_ID_LEADS_TRINITY || env?.TELEGRAM_CHAT_ID_TRINITY || null;
      if (!threadId) threadId = env?.TELEGRAM_THREAD_ID_LEADS_TRINITY || null;
    } else if (brokerId === '050') {
      if (teamLower === 'kaija') {
        chatId = env?.TELEGRAM_CHAT_ID_LEADS_ASL_KAIJA || env?.TELEGRAM_CHAT_ID_ASL_KAIJA || null;
        threadId = env?.TELEGRAM_THREAD_ID_LEADS_ASL_KAIJA || null;
      } else if (teamLower === 'mira') {
        chatId = env?.TELEGRAM_CHAT_ID_LEADS_ASL_MIRA || env?.TELEGRAM_CHAT_ID_ASL_MIRA || null;
        threadId = env?.TELEGRAM_THREAD_ID_LEADS_ASL_MIRA || null;
      } else if (teamLower === 'toke') {
        chatId = env?.TELEGRAM_CHAT_ID_LEADS_ASL_TOKE || env?.TELEGRAM_CHAT_ID_ASL_TOKE || null;
        threadId = env?.TELEGRAM_THREAD_ID_LEADS_ASL_TOKE || null;
      } else if (teamUpper) {
        chatId = env?.[`TELEGRAM_CHAT_ID_LEADS_ASL_${teamUpper}`] || null;
        threadId = env?.[`TELEGRAM_THREAD_ID_LEADS_ASL_${teamUpper}`] || null;
      }
      // Inherit shared ASL group Chat ID while preserving staff Topic Thread ID
      if (!chatId) {
        chatId = env?.TELEGRAM_CHAT_ID_LEADS_ASL || env?.TELEGRAM_CHAT_ID_ASL || null;
      }
      if (!threadId) {
        threadId = env?.TELEGRAM_THREAD_ID_LEADS_ASL || null;
      }
    }
  }

  // 2. Central staff / marketing leads channel fallback (never fall back into another broker's exclusive group)
  if (!chatId) {
    const candidate = env?.TELEGRAM_CHAT_ID_STAFF || env?.TELEGRAM_CHAT_ID_ADMIN || env?.TELEGRAM_CHAT_ID_LEADS || null;
    const dedicatedChats = new Set(
      [
        ...Object.entries(routes?.leads || {})
          .filter(([b]) => b !== brokerId)
          .map(([, v]) => String(v?.chatId || '')),
        brokerId !== '003' ? env?.TELEGRAM_CHAT_ID_LEADS_PI : '',
        brokerId !== '022' ? env?.TELEGRAM_CHAT_ID_LEADS_TRINITY : '',
        brokerId !== '050' ? env?.TELEGRAM_CHAT_ID_LEADS_ASL : '',
      ].filter(Boolean)
    );
    if (candidate && !dedicatedChats.has(String(candidate))) {
      chatId = candidate;
    }
  }
  if (!threadId && chatId && chatId === (env?.TELEGRAM_CHAT_ID_STAFF || env?.TELEGRAM_CHAT_ID_ADMIN || env?.TELEGRAM_CHAT_ID_LEADS)) {
    threadId = env?.TELEGRAM_THREAD_ID_STAFF || env?.TELEGRAM_THREAD_ID_ADMIN || env?.TELEGRAM_THREAD_ID_LEADS || null;
  }

  const parsedThread = Number(threadId);
  const messageThreadId = Number.isInteger(parsedThread) && parsedThread > 0 ? parsedThread : null;

  return { chatId, messageThreadId };
}

export function formatTelegramMarketPlaybookMessage({
  category = 'thai',
  round = 'morning_0930',
  picks = [],
  regime = 'ตลาดเอื้อ (SET100 / Global)',
  appOrigin = defaultAppOrigin(),
  trackingPath,
  date = new Date(),
} = {}) {
  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const cat = TELEGRAM_MARKET_CATEGORIES[category] || TELEGRAM_MARKET_CATEGORIES.thai;
  const roundTitle = TELEGRAM_ROUND_LABELS[round] || TELEGRAM_ROUND_LABELS.morning_0930;
  const dateStr = date.toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium' });
  const unit = category === 'us' || category === 'forex' ? '$' : category === 'tfex' ? 'จุด' : '฿';

  const lines = (picks || []).slice(0, 5).map((item, idx) => {
    const sym = esc(item.symbol || '—');
    const rawEntry = item.entry ?? '—';
    const rawTp = item.tp1 ?? item.target ?? '—';
    const rawSl = item.sl ?? item.stop ?? '—';
    const entry = Number.isFinite(Number(rawEntry)) ? Number(rawEntry).toLocaleString('en-US', { maximumFractionDigits: 4 }) : esc(rawEntry);
    const tp1 = Number.isFinite(Number(rawTp)) ? Number(rawTp).toLocaleString('en-US', { maximumFractionDigits: 4 }) : esc(rawTp);
    const sl = Number.isFinite(Number(rawSl)) ? Number(rawSl).toLocaleString('en-US', { maximumFractionDigits: 4 }) : esc(rawSl);
    const note = item.note ? ` · <i>${esc(item.note)}</i>` : '';
    const kind = item.kind === 'continued' ? ' · <b>เฝ้าต่อ</b>' : item.kind === 'new' ? ' · <b>แผนใหม่</b>' : '';
    const reference = item.referencePrice == null ? '' : ` · อ้างอิง ${item.referencePrice.toLocaleString('en-US', { maximumFractionDigits: 4 })} ${unit}`;
    return `${idx + 1}. <b><code>#${sym}</code></b>${kind}${note}${reference}\n   🟢 แนวรับ/จุดเข้า: <code>${entry} ${unit}</code> | 🎯 เป้า TP1: <code>${tp1} ${unit}</code> | 🔴 จุดคัท SL: <code>${sl} ${unit}</code>`;
  });

  return `📣 <b>[${esc(cat.badge)}]</b>\n<b>${esc(roundTitle)}</b>
────────────────────────
📅 <b>ประจำวันที่:</b> ${esc(dateStr)}
📊 <b>ภาวะตลาด:</b> ${esc(regime)}

${lines.length ? lines.join('\n\n') : '• กำลังอัปเดตรายชื่อเข้าแผนรอบล่าสุด'}
────────────────────────
💡 <b>วินัย 2R Management:</b> ตั้งรับที่โซนแนวรับ ไม่ไล่ราคา แบ่งขายล็อกกำไร 50% ที่ TP1 และยก Stop บังทุนเสมอ
🏷️ <b>หมวดหมู่:</b> ${esc(cat.hashtag)}
${trackingPath ? `🔗 <a href="${esc(appOrigin + trackingPath)}">ติดตามผลโพยรอบนี้ ↗</a>` : `🔗 <a href="${esc(appOrigin + cat.path)}">เปิดหน้า ${esc(cat.badge)} ↗</a>`}`;
}

export function formatTelegramStockOrbSignalMessage({
  symbol,
  market = 'thai',
  eventType,
  price,
  stopLoss,
  targetPrice,
  detail = '',
  appOrigin = defaultAppOrigin(),
} = {}) {
  const metaMap = {
    thai: { name: '🇹🇭 หุ้นไทย (SET100)', path: '/thai', unit: 'บาท' },
    dr: { name: '🌐 DR หุ้นต่างประเทศ', path: '/dr', unit: 'บาท' },
    us: { name: '🇺🇸 หุ้นอเมริกา (US Equities)', path: '/us', unit: 'USD' },
  };
  const meta = metaMap[market] || metaMap.dr;
  const marketName = meta.name;
  const timeStr = new Date().toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
  const path = meta.path;
  const unit = meta.unit;

  if (eventType === 'ENTRY') {
    return `⚡ <b>[NUGAOM AI · สัญญาณซื้อ 15m ORB คอนเฟิร์ม]</b> ⚡
────────────────────────
🏆 <b>สินทรัพย์:</b> <code>#${symbol}</code> (${marketName})
📊 <b>สถานะ:</b> 🟢 <b>BUY (แท่ง 15 นาทีปิดยืนยันเข้าซื้อ)</b>
⏱️ <b>เวลา:</b> ${timeStr} น.

🎯 <b>ราคาเข้าซื้อ (Entry):</b> <code>${Number(price).toFixed(2)} ${unit}</code>
🛑 <b>จุดตัดขาดทุน (SL):</b> <code>${Number(stopLoss).toFixed(2)} ${unit}</code> (คุมเสี่ยง ~2%)
🏁 <b>เป้าทำกำไร (TP):</b> <code>${Number(targetPrice).toFixed(2)} ${unit}</code> (R:R ≥ 1.5–2.0 เท่า)
💡 <b>เงื่อนไข:</b> ${detail || 'แท่ง 15m ปิดเหนือกรอบเปิด + ยืนเหนือ VWAP'}
────────────────────────
🔒 <i>วางแผนตามกรอบและรักษาวินัย Stop Loss อย่างเคร่งครัด</i>
🔗 <b>ดูกราฟและแผน:</b> <a href="${appOrigin}${path}?symbol=${encodeURIComponent(symbol)}">เปิด Nugaom Workspace ↗</a>`;
  }

  if (eventType === 'TARGET') {
    return `🎯 <b>[NUGAOM AI · ปิดทำกำไรตามเป้า WIN +2R]</b> 🎯
────────────────────────
🏆 <b>สินทรัพย์:</b> <code>#${symbol}</code> (${marketName})
📊 <b>ผลลัพธ์:</b> 🟢 <b>TARGET HIT (ชนเป้าหมายทำกำไร)</b>
⏱️ <b>เวลาปิดสถานะ:</b> ${timeStr} น.

💰 <b>ราคาเป้าหมาย (TP):</b> <code>${Number(price || targetPrice).toFixed(2)} ${unit}</code>
📈 <b>สถิติผลงาน:</b> +2.0R (กำไร 2 เท่าของความเสี่ยงตามแผน)
────────────────────────
✅ <i>ระบบบันทึกผลงานลงใน Trade Ledger เพื่อความโปร่งใสเรียบร้อยแล้ว</i>
🔗 <b>เปิดดู Trade Ledger:</b> <a href="${appOrigin}${path}">เปิดดูผลงานย้อนหลัง ↗</a>`;
  }

  if (eventType === 'STOP') {
    return `🛑 <b>[NUGAOM AI · ตัดขาดทุนตามวินัย STOP LOSS]</b> 🛑
────────────────────────
🏆 <b>สินทรัพย์:</b> <code>#${symbol}</code> (${marketName})
📊 <b>ผลลัพธ์:</b> 🔴 <b>STOP HIT (แตะจุดคัทลอส)</b>
⏱️ <b>เวลาตัดขาดทุน:</b> ${timeStr} น.

🛑 <b>ราคาตัดขาดทุน (SL):</b> <code>${Number(price || stopLoss).toFixed(2)} ${unit}</code>
📉 <b>ผลการตัดขาดทุน:</b> -1.0R (ตัดขาดทุนตามแผน รักษาเงินต้นพอร์ตใหญ่)
────────────────────────
🔒 <i>การตัดขาดทุนตามแผนคือหัวใจสำคัญของการสร้างกำไรยั่งยืนในระยะยาว</i>
🔗 <b>เปิดดู Trade Ledger:</b> <a href="${appOrigin}${path}">เปิดดูผลงานย้อนหลัง ↗</a>`;
  }

  return null;
}

export async function broadcastAutoPickEvent(pick, event, { env = process.env, send = sendTelegramMessage, appOrigin = null } = {}) {
  if (!['ENTRY', 'TARGET', 'STOP'].includes(event?.type)) return { sent: false, reason: 'IGNORED_EVENT_TYPE' };
  const dest = resolveTelegramCategoryDestination(pick.market || 'thai', env);
  if (!dest.chatId || !env.TELEGRAM_BOT_TOKEN) return { sent: false, reason: 'TELEGRAM_NOT_CONFIGURED' };

  const plan = pick.plan || {};
  const price = Number.isFinite(event.price) ? event.price : (event.type === 'ENTRY' ? (pick.entryPrice || plan.entry) : (event.type === 'TARGET' ? plan.tp1 : plan.stopLoss));
  const stopLoss = plan.stopLoss ?? pick.stopLoss;
  const targetPrice = plan.tp1 ?? pick.targetPrice;

  const text = formatTelegramStockOrbSignalMessage({
    symbol: pick.symbol,
    market: pick.market || 'thai',
    eventType: event.type,
    price,
    stopLoss,
    targetPrice,
    detail: event.detail,
    appOrigin: appOrigin || defaultAppOrigin(env),
  });

  if (!text) return { sent: false, reason: 'NO_MESSAGE' };

  try {
    const res = await send({
      token: env.TELEGRAM_BOT_TOKEN,
      chatId: dest.chatId,
      messageThreadId: dest.messageThreadId,
      text,
      parseMode: 'HTML',
    });
    return { sent: true, messageId: res.messageId };
  } catch (err) {
    return { sent: false, error: err.message };
  }
}

export async function sendTelegramMessage({ token, chatId, messageThreadId = null, text, parseMode = 'HTML', fetcher = fetch } = {}) {
  if (!token || !chatId) {
    throw Object.assign(new Error('TELEGRAM_CREDENTIALS_REQUIRED'), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  }

  const payload = {
    chat_id: chatId,
    text,
    parse_mode: parseMode,
    disable_web_page_preview: false,
  };
  if (Number.isInteger(Number(messageThreadId)) && Number(messageThreadId) > 0) {
    payload.message_thread_id = Number(messageThreadId);
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const response = await fetcher(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) {
    const errorMsg = data.description || `HTTP_${response.status}`;
    throw Object.assign(new Error(errorMsg), { code: 'TELEGRAM_DISPATCH_FAILED', details: data });
  }

  return { success: true, messageId: data.result?.message_id, messageDate: data.result?.date };
}

export async function verifyTelegramBot({ token, fetcher = fetch } = {}) {
  if (!token) return { valid: false, error: 'TOKEN_REQUIRED' };
  try {
    const response = await fetcher(`https://api.telegram.org/bot${token}/getMe`, {
      signal: AbortSignal.timeout(8000),
    });
    const data = await response.json();
    if (response.ok && data.ok) {
      return { valid: true, botName: data.result?.first_name, username: data.result?.username };
    }
    return { valid: false, error: data.description || 'INVALID_TOKEN' };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

async function callTelegramBotApi({ token, method, body = {}, errorCode = 'TELEGRAM_API_FAILED', timeoutMs = 10000, fetcher = fetch } = {}) {
  if (!token) {
    throw Object.assign(new Error('TELEGRAM_CREDENTIALS_REQUIRED'), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  }
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const response = await fetcher(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) {
    const errorMsg = data.description || `HTTP_${response.status}`;
    throw Object.assign(new Error(errorMsg), { code: errorCode, details: data });
  }
  return data.result;
}

export async function createTelegramInviteLink({
  token,
  chatId,
  name,
  expireDate,
  memberLimit = 1,
  createsJoinRequest = false,
  fetcher = fetch
} = {}) {
  if (!token || !chatId) {
    throw Object.assign(new Error('TELEGRAM_CREDENTIALS_REQUIRED'), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  }

  const body = {
    chat_id: chatId,
    creates_join_request: Boolean(createsJoinRequest),
  };
  if (name) body.name = String(name).slice(0, 32);
  // Telegram rejects member_limit when creates_join_request is true.
  if (!createsJoinRequest && Number.isFinite(memberLimit) && memberLimit > 0) body.member_limit = memberLimit;
  if (Number.isFinite(expireDate) && expireDate > 0) body.expire_date = Math.floor(expireDate / 1000);

  const result = await callTelegramBotApi({
    token,
    method: 'createChatInviteLink',
    body,
    errorCode: 'TELEGRAM_INVITE_FAILED',
    fetcher,
  });

  return {
    success: true,
    inviteLink: result?.invite_link,
    name: result?.name,
    memberLimit: result?.member_limit,
    expireDate: result?.expire_date,
    createsJoinRequest: Boolean(result?.creates_join_request ?? createsJoinRequest),
  };
}

export async function approveTelegramJoinRequest({ token, chatId, userId, fetcher = fetch } = {}) {
  if (!token || !chatId) throw Object.assign(new Error('TELEGRAM_CREDENTIALS_REQUIRED'), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  if (!userId) throw Object.assign(new Error('TELEGRAM_USER_ID_REQUIRED'), { code: 'TELEGRAM_USER_ID_REQUIRED' });
  await callTelegramBotApi({
    token,
    method: 'approveChatJoinRequest',
    body: { chat_id: chatId, user_id: userId },
    errorCode: 'TELEGRAM_APPROVE_FAILED',
    fetcher,
  });
  return { success: true, approved: true, userId };
}

export async function declineTelegramJoinRequest({ token, chatId, userId, fetcher = fetch } = {}) {
  if (!token || !chatId) throw Object.assign(new Error('TELEGRAM_CREDENTIALS_REQUIRED'), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  if (!userId) throw Object.assign(new Error('TELEGRAM_USER_ID_REQUIRED'), { code: 'TELEGRAM_USER_ID_REQUIRED' });
  await callTelegramBotApi({
    token,
    method: 'declineChatJoinRequest',
    body: { chat_id: chatId, user_id: userId },
    errorCode: 'TELEGRAM_DECLINE_FAILED',
    fetcher,
  });
  return { success: true, declined: true, userId };
}

export async function revokeTelegramInviteLink({ token, chatId, inviteLink, fetcher = fetch } = {}) {
  if (!token || !chatId || !inviteLink) {
    throw Object.assign(new Error('TELEGRAM_INVITE_REVOKE_PARAMS_REQUIRED'), { code: 'TELEGRAM_INVITE_REVOKE_PARAMS_REQUIRED' });
  }
  const result = await callTelegramBotApi({
    token,
    method: 'revokeChatInviteLink',
    body: { chat_id: chatId, invite_link: inviteLink },
    errorCode: 'TELEGRAM_REVOKE_FAILED',
    fetcher,
  });
  return { success: true, revoked: true, inviteLink: result?.invite_link || inviteLink };
}

export async function setTelegramWebhook({ token, url, secretToken, allowedUpdates = ['chat_join_request', 'chat_member'], fetcher = fetch } = {}) {
  if (!token || !url) throw Object.assign(new Error('TELEGRAM_WEBHOOK_PARAMS_REQUIRED'), { code: 'TELEGRAM_WEBHOOK_PARAMS_REQUIRED' });
  const body = { url, allowed_updates: allowedUpdates };
  if (secretToken) body.secret_token = secretToken;
  await callTelegramBotApi({
    token,
    method: 'setWebhook',
    body,
    errorCode: 'TELEGRAM_SET_WEBHOOK_FAILED',
    fetcher,
  });
  return { success: true, url };
}

export async function kickTelegramChatMember({ token, chatId, userId, fetcher = fetch } = {}) {
  if (!token || !chatId) {
    throw Object.assign(new Error('TELEGRAM_CREDENTIALS_REQUIRED'), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  }
  if (!userId) {
    throw Object.assign(new Error('TELEGRAM_USER_ID_REQUIRED'), { code: 'TELEGRAM_USER_ID_REQUIRED' });
  }

  // Step 1: Ban the member to kick them out immediately
  const banUrl = `https://api.telegram.org/bot${token}/banChatMember`;
  const banResponse = await fetcher(banUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, user_id: userId }),
    signal: AbortSignal.timeout(10000),
  });

  const banData = await banResponse.json().catch(() => ({}));
  if (!banResponse.ok || !banData.ok) {
    const errorMsg = banData.description || `HTTP_${banResponse.status}`;
    throw Object.assign(new Error(errorMsg), { code: 'TELEGRAM_KICK_FAILED', details: banData });
  }

  // Step 2: Unban immediately with only_if_banned: true so they can rejoin in the future when renewed!
  const unbanUrl = `https://api.telegram.org/bot${token}/unbanChatMember`;
  await fetcher(unbanUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, user_id: userId, only_if_banned: true }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => {});

  return { success: true, kicked: true, userId };
}

export async function unbanTelegramChatMember({ token, chatId, userId, fetcher = fetch } = {}) {
  if (!token || !chatId) {
    throw Object.assign(new Error('TELEGRAM_CREDENTIALS_REQUIRED'), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  }
  if (!userId) {
    throw Object.assign(new Error('TELEGRAM_USER_ID_REQUIRED'), { code: 'TELEGRAM_USER_ID_REQUIRED' });
  }

  const unbanUrl = `https://api.telegram.org/bot${token}/unbanChatMember`;
  const response = await fetcher(unbanUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, user_id: userId, only_if_banned: true }),
    signal: AbortSignal.timeout(8000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok) {
    const errorMsg = data.description || `HTTP_${response.status}`;
    throw Object.assign(new Error(errorMsg), { code: 'TELEGRAM_UNBAN_FAILED', details: data });
  }

  return { success: true, unbanned: true, userId };
}

export function resolveTelegramStaffPaymentDestination(env = process.env) {
  const routes = parseTelegramStaffRoutes(env);
  if (routes?.payments?.chatId) {
    const parsed = Number(routes.payments.threadId);
    return {
      chatId: routes.payments.chatId,
      messageThreadId: Number.isInteger(parsed) && parsed > 0 ? parsed : null,
    };
  }
  const dedicatedBrokerChats = new Set(
    [
      ...Object.values(routes?.leads || {}).map(v => String(v?.chatId || '')),
      env?.TELEGRAM_CHAT_ID_LEADS_PI,
      env?.TELEGRAM_CHAT_ID_LEADS_TRINITY,
      env?.TELEGRAM_CHAT_ID_LEADS_ASL,
    ].filter(Boolean)
  );
  const rawStaff = env?.TELEGRAM_CHAT_ID_STAFF || env?.TELEGRAM_CHAT_ID_ADMIN || env?.TELEGRAM_CHAT_ID_LEADS || null;
  const chatId =
    env?.TELEGRAM_CHAT_ID_PAYMENTS ||
    (rawStaff && !dedicatedBrokerChats.has(String(rawStaff)) ? rawStaff : null) ||
    null;
  const rawThread =
    env?.TELEGRAM_THREAD_ID_PAYMENTS ||
    (chatId === rawStaff ? (env?.TELEGRAM_THREAD_ID_STAFF || env?.TELEGRAM_THREAD_ID_ADMIN) : null) ||
    null;
  const parsedThread = Number(rawThread);
  const messageThreadId = Number.isInteger(parsedThread) && parsedThread > 0 ? parsedThread : null;
  return { chatId, messageThreadId };
}

export async function sendLinePushMessage({ channelAccessToken, to, text, retryKey, fetcher = fetch } = {}) {
  if (!channelAccessToken || !to || !text) {
    return { sent: false, reason: 'LINE_PUSH_PARAMS_REQUIRED' };
  }
  const response = await fetcher('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${channelAccessToken}`,
      ...(retryKey ? { 'X-Line-Retry-Key': retryKey } : {}),
    },
    body: JSON.stringify({
      to: String(to).trim(),
      messages: [{ type: 'text', text }],
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (retryKey && response.status === 409 && response.headers?.get('x-line-accepted-request-id')) return { sent: true };
  if (!response.ok) {
    throw Object.assign(new Error(data.message || `HTTP_${response.status}`), { code: 'LINE_PUSH_FAILED', status: response.status, details: data });
  }
  return { sent: true };
}

export async function notifyStaffPaymentCompleted({
  memberId,
  displayName = '',
  planId = '',
  interval = 'month',
  amountPaidSatang = 0,
  currency = 'thb',
  invoiceNumber = '',
  invoiceId = '',
  affiliateCode = '',
  commissionSatang = 0,
  paidUntil = '',
  env = process.env,
  sendTelegram = sendTelegramMessage,
  sendLinePush = sendLinePushMessage,
} = {}) {
  const amountThb = (Number(amountPaidSatang || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const commThb = (Number(commissionSatang || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const intervalLabel = interval === 'year' ? 'รายปี (Annual)' : 'รายเดือน (Monthly)';
  const timeStr = new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });
  const untilStr = paidUntil ? new Date(paidUntil).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium' }) : '—';

  const telegramDest = resolveTelegramStaffPaymentDestination(env);
  let telegramSent = false;
  if (env?.TELEGRAM_BOT_TOKEN && telegramDest.chatId) {
    const htmlText = `💰 <b>[แจ้งเตือนแอดมิน] ลูกค้าชำระเงินสำเร็จ (Stripe)!</b>
────────────────────────
👤 <b>สมาชิก:</b> ${displayName || 'สมาชิก LINE'} (<code>${memberId}</code>)
📦 <b>แพ็กเกจ:</b> <b>${String(planId).toUpperCase()}</b> · ${intervalLabel}
💵 <b>ยอดชำระจริง:</b> <b>฿${amountThb}</b> (${String(currency || 'THB').toUpperCase()})
🧾 <b>เลขใบเสร็จ:</b> <code>${invoiceNumber || invoiceId || '—'}</code>
${affiliateCode ? `🤝 <b>รหัสพันธมิตร (Affiliate):</b> <code>${affiliateCode}</code> (คอมมิชชัน ฿${commThb})\n` : ''}📅 <b>สิทธิ์ VIP ถึงวันที่:</b> ${untilStr}
⏱️ <b>เวลาชำระเงิน:</b> ${timeStr} น.
────────────────────────
✅ <i>ระบบปลดล็อกสิทธิ์ VIP + บันทึกบัญชีรายได้หลังบ้านอัตโนมัติเรียบร้อยแล้ว</i>`;

    try {
      await sendTelegram({
        token: env.TELEGRAM_BOT_TOKEN,
        chatId: telegramDest.chatId,
        messageThreadId: telegramDest.messageThreadId,
        text: htmlText,
      });
      telegramSent = true;
    } catch {
      // non-fatal
    }
  }

  let lineSent = false;
  const adminLineId = (env?.ADMIN_LINE_IDS || '').split(',').map(s => s.trim()).find(id => /^U[a-f0-9]{32}$/i.test(id));
  if (env?.LINE_CHANNEL_ACCESS_TOKEN && adminLineId) {
    const plainText = `💰 [แจ้งเตือนแอดมิน] ชำระเงินสำเร็จ!\nสมาชิก: ${displayName || memberId}\nแพ็กเกจ: ${String(planId).toUpperCase()} (${intervalLabel})\nยอดชำระ: ฿${amountThb}${affiliateCode ? `\nAffiliate: ${affiliateCode} (คอมฯ ฿${commThb})` : ''}\nสิทธิ์ถึง: ${untilStr}`;
    try {
      await sendLinePush({
        channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN,
        to: adminLineId,
        text: plainText,
      });
      lineSent = true;
    } catch {
      // non-fatal
    }
  }

  return { telegramSent, lineSent };
}

export async function notifyStaffSupportTicket({
  memberId = '',
  displayName = '',
  team = 'marketing',
  subject = '',
  body = '',
  env = process.env,
  sendTelegram = sendTelegramMessage,
  sendLinePush = sendLinePushMessage,
} = {}) {
  const teamLabel = team === 'analyst' ? 'ข้อมูลหุ้นและแผนเทรด' : 'บัญชี / การชำระเงิน';
  const timeStr = new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });
  const appOrigin = defaultAppOrigin(env);
  const safeSubj = String(subject || '').slice(0, 140);
  const safeBody = String(body || '').slice(0, 320);

  const telegramDest = resolveTelegramStaffPaymentDestination(env);
  let telegramSent = false;
  if (env?.TELEGRAM_BOT_TOKEN && telegramDest.chatId) {
    const htmlText = `💬 <b>[ซัพพอร์ทใหม่] ลูกค้าส่งคำถามถึงทีมงาน</b>
────────────────────────
👤 <b>สมาชิก:</b> ${displayName || 'สมาชิก LINE'} (<code>${memberId}</code>)
📂 <b>หมวด:</b> ${teamLabel}
📌 <b>หัวข้อ:</b> ${safeSubj}
📝 <b>ข้อความ:</b> ${safeBody}
⏱️ <b>เวลา:</b> ${timeStr} น.
────────────────────────
👉 <a href="${appOrigin}/team">เปิดกล่องงานทีมเพื่อตอบกลับทันที ↗</a>`;
    try {
      await sendTelegram({
        token: env.TELEGRAM_BOT_TOKEN,
        chatId: telegramDest.chatId,
        messageThreadId: telegramDest.messageThreadId,
        text: htmlText,
      });
      telegramSent = true;
    } catch {}
  }

  let lineSent = false;
  const adminLineId = (env?.ADMIN_LINE_IDS || '').split(',').map(s => s.trim()).find(id => /^U[a-f0-9]{32}$/i.test(id));
  if (env?.LINE_CHANNEL_ACCESS_TOKEN && adminLineId) {
    const plainText = `💬 [ซัพพอร์ทใหม่] ${displayName || memberId}\nหมวด: ${teamLabel}\nหัวข้อ: ${safeSubj}\nข้อความ: ${safeBody}\nตอบกลับที่: ${appOrigin}/team`;
    try {
      await sendLinePush({
        channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN,
        to: adminLineId,
        text: plainText,
      });
      lineSent = true;
    } catch {}
  }

  return { telegramSent, lineSent };
}

export async function sendLineBroadcast({ channelAccessToken, text, fetcher = fetch } = {}) {
  if (!channelAccessToken) {
    throw Object.assign(new Error('LINE_TOKEN_REQUIRED'), { code: 'LINE_TOKEN_REQUIRED' });
  }

  const response = await fetcher('https://api.line.me/v2/bot/message/broadcast', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${channelAccessToken}`,
    },
    body: JSON.stringify({
      messages: [{ type: 'text', text }],
    }),
    signal: AbortSignal.timeout(10000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.message || `HTTP_${response.status}`), { code: 'LINE_DISPATCH_FAILED', details: data });
  }

  return { success: true };
}
