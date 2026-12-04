import { storage } from '../storage/database.mjs';
import { ALL_ASSETS } from '../markets/catalog.mjs';
import { DR_SPECS } from '../dr/strategy-feed.mjs';
import { loadChartBackup } from '../market-data/chart-backup.mjs';
import { diagnoseStock, resolveCatalogOrDynamicAsset } from '../market-data/stock-doctor.mjs';
import { getUsDailyBars } from '../market-data/us-eod.mjs';
import { fetchExternalConsensus, formatResearchContextForAi, getStockResearch } from '../research/consensus-store.mjs';
import { isLocalDevEnvironment } from '../membership/dev-mode-policy.mjs';
import {
  classifyAssistantIntent,
  detectThaiStockAliases,
  fetchCompactMarketHeadlines,
  fetchCompactOnlineResearchForChat,
  fetchGlobalMacroPulse,
  fetchMarketSentiment,
} from './assistant-intelligence.mjs';

export function resolveGrokProvider(env = process.env) {
  const groqKey = env.GROQ_API_KEY?.trim() || '';
  const xaiKey = env.XAI_API_KEY?.trim() || '';
  const grokKey = env.GROK_API_KEY?.trim() || '';

  const rawKey = xaiKey || grokKey || groqKey;
  if (!rawKey) return null;

  const isGroq = (!xaiKey && Boolean(groqKey) && !grokKey) || rawKey.startsWith('gsk_');
  if (isGroq) {
    return {
      id: 'groq',
      label: 'Groq AI',
      apiKey: rawKey,
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: env.GROQ_MODEL?.trim() || env.GROK_MODEL?.trim() || 'llama-3.3-70b-versatile',
    };
  }
  return {
    id: 'xai',
    label: 'xAI Grok',
    apiKey: rawKey,
    endpoint: 'https://api.x.ai/v1/chat/completions',
    model: env.XAI_MODEL?.trim() || env.GROK_MODEL?.trim() || 'grok-3-mini',
  };
}

export async function callGrokChat({
  messages,
  jsonMode = false,
  temperature = 0.2,
  maxTokens = 900,
  env = process.env,
  fetcher = fetch,
  timeoutMs = 45_000,
}) {
  const cfg = resolveGrokProvider(env);
  if (!cfg) throw new Error('GROK_NOT_CONFIGURED');

  const body = {
    model: cfg.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream: false,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  };

  let res;
  try {
    res = await fetcher(cfg.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
  } catch (err) {
    if (err?.name === 'TimeoutError') throw new Error('GROK_TIMEOUT');
    throw new Error('GROK_UNAVAILABLE');
  }

  if (res.status === 401 || res.status === 403) throw new Error('GROK_AUTH_FAILED');
  if (res.status === 429) throw new Error('GROK_RATE_LIMIT');
  if (!res.ok) throw new Error('GROK_UNAVAILABLE');

  const data = await res.json();
  const content = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!content) throw new Error('GROK_EMPTY_RESPONSE');
  return { content, provider: cfg.label, providerId: cfg.id, model: data?.model || cfg.model };
}

const ASSET_BY_SYMBOL = new Map(ALL_ASSETS.map((a) => [a.symbol.toUpperCase(), a]));
const DR_SPEC_BY_SYMBOL = new Map(DR_SPECS.map((d) => [d.symbol.toUpperCase(), d]));

export function resolveDrUnderlying(symbol) {
  const sym = String(symbol || '').trim().toUpperCase().replace(/\.BK$/i, '');
  const spec = DR_SPEC_BY_SYMBOL.get(sym);
  if (spec) return { drSymbol: sym, underlying: spec.underlying, ratio: spec.ratio, currency: spec.currency, name: spec.name };
  const asset = ASSET_BY_SYMBOL.get(sym);
  if (asset?.id === 'dr' && /80$/.test(sym)) {
    const base = sym.replace(/80$/, '');
    const usAsset = ASSET_BY_SYMBOL.get(base);
    if (usAsset?.id === 'us') {
      return { drSymbol: sym, underlying: usAsset.symbol, ratio: null, currency: 'USD', name: asset.name };
    }
  }
  return null;
}

export function detectSymbols(question, selectedSymbol) {
  const explicit = [];
  const seen = new Set();
  const tokens = String(question || '').toUpperCase().match(/[A-Z0-9._/-]{2,14}/g) || [];
  for (const rawTok of tokens) {
    const isExplicitBk = /\.BK$/i.test(rawTok);
    const tok = rawTok.replace(/\.BK$/i, '');
    const isCatalog = ASSET_BY_SYMBOL.has(tok);
    const isDynamicDr = /^[A-Z0-9]{2,10}(?:80|01|06|13|19|23)$/.test(tok);
    if ((isCatalog || isExplicitBk || isDynamicDr) && /^[A-Z0-9._-]{1,16}$/.test(tok) && !seen.has(tok)) {
      seen.add(tok);
      explicit.push(tok);
    }
  }
  for (const thaiSym of detectThaiStockAliases(question)) {
    if (!seen.has(thaiSym)) {
      seen.add(thaiSym);
      explicit.push(thaiSym);
    }
  }
  if (explicit.length > 0) {
    return { symbols: explicit.slice(0, 3), explicitMatched: true };
  }
  const fallback = String(selectedSymbol || '').trim().toUpperCase().replace(/\.BK$/i, '');
  if (fallback && (ASSET_BY_SYMBOL.has(fallback) || Boolean(resolveCatalogOrDynamicAsset(fallback)))) {
    return { symbols: [fallback], explicitMatched: false };
  }
  return { symbols: [], explicitMatched: false };
}

function summarizeDailyBars(symbol, ascendingBars, sourceLabel) {
  if (!Array.isArray(ascendingBars) || !ascendingBars.length) return null;
  const recent = ascendingBars.slice(-20);
  const latest = recent[recent.length - 1];
  const prev = recent.length >= 2 ? recent[recent.length - 2] : null;
  const high20 = Math.max(...recent.map((b) => Number(b.high || b.close)));
  const low20 = Math.min(...recent.map((b) => Number(b.low || b.close)));
  const chg1d = prev?.close ? Math.round(((latest.close - prev.close) / prev.close) * 10000) / 100 : null;
  return {
    symbol,
    latestDay: latest.time,
    close: latest.close,
    open: latest.open,
    high: latest.high,
    low: latest.low,
    volume: latest.volume,
    chg1d,
    low20,
    high20,
    barCount: recent.length,
    source: sourceLabel || 'SQLite EOD',
  };
}

export async function loadGroundedSymbolSummary(
  symbol,
  { allowExternalFallback = false, includeLocalDev = false, env = process.env } = {}
) {
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return null;
  try {
    const rows = await storage.all(
      "SELECT time, bar_json, source FROM scanner_candles WHERE symbol = ? AND timeframe = '1d' ORDER BY time DESC LIMIT 20",
      sym
    );
    const parsed = (rows || [])
      .map((r) => {
        try {
          const b = JSON.parse(r.bar_json);
          return { time: r.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, source: r.source };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .reverse();
    if (parsed.length) {
      return summarizeDailyBars(sym, parsed, parsed[parsed.length - 1].source || 'SQLite EOD');
    }
  } catch {
    // Fall through cleanly to backup market feed if allowed
  }

  if (!allowExternalFallback) return null;

  const asset = ASSET_BY_SYMBOL.get(sym);
  if (!asset) return null;
  const localDevAllowed = Boolean(includeLocalDev && isLocalDevEnvironment(env));
  const allowedProviders = localDevAllowed ? ['settrade', 'fmp', 'yahoo'] : null;

  try {
    if (asset.id === 'us') {
      const series = await getUsDailyBars(asset.symbol, {
        assetKind: asset.sectionId === 'US_ETFS' ? 'etf' : 'stock',
        allowedProviders: localDevAllowed ? ['fmp', 'yahoo'] : null,
      });
      if (series?.bars?.length) {
        return summarizeDailyBars(sym, series.bars, series.source || 'US EOD');
      }
    }
    const backup = await loadChartBackup(asset, '1d', { env, allowedProviders });
    if (backup?.bars?.length) {
      return summarizeDailyBars(sym, backup.bars, backup.source || 'Chart Backup EOD');
    }
  } catch {
    // Market backup unavailable for this symbol right now
  }
  return null;
}

async function resolveResearchTextWithFallback(symbol, { includeLocalDev = false, allowNetwork = false, env = process.env } = {}) {
  try {
    let text = await formatResearchContextForAi(symbol, { includeLocalDev });
    if (!text && allowNetwork && (includeLocalDev || ASSET_BY_SYMBOL.get(symbol)?.id === 'us')) {
      await fetchExternalConsensus(symbol, { localDev: includeLocalDev, env }).catch(() => null);
      text = await formatResearchContextForAi(symbol, { includeLocalDev });
    }
    return text || '';
  } catch {
    return '';
  }
}

function inferMarketForSymbol(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  const asset = ASSET_BY_SYMBOL.get(sym);
  if (asset?.id) return asset.id;
  if (/(?:80|01|06|13|19|23)$/.test(sym)) return 'dr';
  return 'thai';
}

function fmtNum(val, decimals = 2) {
  const n = Number(val);
  return Number.isFinite(n) ? Number(n.toFixed(decimals)) : null;
}

async function diagnoseWithTimeout(symbol, market, liveDiagnoser, timeoutMs = 6000) {
  const fn = typeof liveDiagnoser === 'function' ? liveDiagnoser : diagnoseStock;
  try {
    const res = await Promise.race([
      fn(symbol, { market }),
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    return res?.status === 'available' && res?.row ? res.row : null;
  } catch {
    return null;
  }
}

function formatRealtimeDoctorLine(row, labelPrefix = 'ราคาเรียลไทม์') {
  if (!row || !Number.isFinite(Number(row.price))) return null;
  const ccy = row.market === 'us' ? 'USD' : 'บาท';
  const chg = fmtNum(row.changePercent, 2);
  const chgStr = chg !== null ? `${chg >= 0 ? '+' : ''}${chg}%` : '—';
  const asOf = row.dataAsOf || row.priceDay || 'ล่าสุด';
  const parts = [
    `• ${labelPrefix} ${row.symbol} (${asOf}, ${row.source || 'Live Market'}): ล่าสุด=${fmtNum(row.price, 2)} ${ccy} (${chgStr})`,
  ];

  const tech = [];
  if (fmtNum(row.rsi ?? row.rsi14, 1) !== null) tech.push(`RSI14=${fmtNum(row.rsi ?? row.rsi14, 1)}`);
  if (fmtNum(row.rvol, 2) !== null) tech.push(`RVOL=${fmtNum(row.rvol, 2)}x`);
  if (fmtNum(row.ema20, 2) !== null) tech.push(`EMA20=${fmtNum(row.ema20, 2)}`);
  if (fmtNum(row.ema50, 2) !== null) tech.push(`EMA50=${fmtNum(row.ema50, 2)}`);
  if (fmtNum(row.ema200, 2) !== null) tech.push(`EMA200=${fmtNum(row.ema200, 2)}`);
  if (row.stageLabel) tech.push(`แนวโน้ม=${row.stageLabel}`);
  else if (Number.isInteger(row.stage)) tech.push(`Stage=${row.stage}`);
  if (tech.length) parts.push(`อินดิเคเตอร์: ${tech.join(', ')}`);

  const entry = row.buyZone || fmtNum(row.plan?.entry ?? row.entry, 2);
  const sl = row.sl ?? fmtNum(row.plan?.stopLoss ?? row.stopLoss, 2);
  const tp1 = row.tp1 ?? fmtNum(row.plan?.minimumTarget, 2);
  const tp2 = row.tp2 ?? fmtNum(row.plan?.target2, 2);
  const levels = [];
  if (entry !== null && entry !== undefined) levels.push(`โซนรับ/จุดเข้า=${entry}`);
  if (sl !== null && sl !== undefined) levels.push(`StopLoss=${sl}`);
  if (tp1 !== null && tp1 !== undefined) levels.push(`TP1(2R)=${tp1}`);
  if (tp2 !== null && tp2 !== undefined) levels.push(`TP2=${tp2}`);
  if (levels.length) parts.push(`แผน 2R: ${levels.join(', ')}`);

  const val = [];
  if (fmtNum(row.pe, 2) !== null) val.push(`P/E=${fmtNum(row.pe, 2)}`);
  if (fmtNum(row.dividendPercent, 2) !== null) val.push(`Div=${fmtNum(row.dividendPercent, 2)}%`);
  if (val.length) parts.push(val.join(', '));

  if (row.market === 'dr') {
    if (row.tradingHours?.label) parts.push(`เวลาเทรด=${row.tradingHours.label}`);
    if (row.underlying && Number.isFinite(Number(row.underlyingUsd))) {
      const fair = fmtNum(row.fairPrice, 2);
      const diff = fmtNum(row.diffPct, 2);
      parts.push(
        `หุ้นแม่ ${row.underlying}=${fmtNum(row.underlyingUsd, 2)} ${row.currency || 'USD'} (FX=${fmtNum(row.fxRate, 2)})` +
          `${fair !== null ? `, FairValue=${fair} บาท` : ''}` +
          `${diff !== null ? `, ส่วนต่าง=${diff >= 0 ? '+' : ''}${diff}%` : ''}` +
          `${row.spreadStatus ? ` [${row.spreadStatus}]` : ''}`
      );
    }
  }
  return parts.join(' | ');
}

export async function collectSymbolContextLines(
  sym,
  { includeLocalDev = false, allowNetwork = false, env = process.env, liveDiagnoser = null, includeLegacyLine = false } = {}
) {
  const lines = [];
  const allowLive = typeof liveDiagnoser === 'function' || (allowNetwork && env?.NODE_ENV !== 'test');
  let hasLive = false;

  if (allowLive) {
    const liveRow = await diagnoseWithTimeout(sym, inferMarketForSymbol(sym), liveDiagnoser);
    const liveLine = formatRealtimeDoctorLine(liveRow);
    if (liveLine) {
      lines.push(liveLine);
      hasLive = true;
    }
  }

  const snap = await loadGroundedSymbolSummary(sym, {
    allowExternalFallback: !hasLive && allowNetwork,
    includeLocalDev,
    env,
  });
  if (snap) {
    if (hasLive && !includeLegacyLine) {
      lines.push(`• กรอบราคา ${snap.barCount} วันย้อนหลังของ ${sym} (EOD ถึง ${snap.latestDay}): [${snap.low20} - ${snap.high20}]`);
    } else if (includeLegacyLine) {
      lines.push(
        `• ${sym}: ราคาล่าสุด=${snap.close} (วันที่ ${snap.latestDay}, แหล่งข้อมูล=${snap.source}), ` +
          `${snap.chg1d !== null ? `เปลี่ยนแปลง 1 วัน=${snap.chg1d}%, ` : ''}` +
          `กรอบ ${snap.barCount} วัน=[${snap.low20} - ${snap.high20}]`
      );
    } else {
      lines.push(
        `• ราคาตลาด ${sym} (ณ ${snap.latestDay}, ${snap.source}): ปิด=${snap.close}, เปลี่ยนแปลง 1 วัน=${snap.chg1d ?? '—'}%, กรอบ ${snap.barCount} วัน=[${snap.low20} - ${snap.high20}]`
      );
    }
  }
  const researchText = await resolveResearchTextWithFallback(sym, { includeLocalDev, allowNetwork, env });
  if (researchText) lines.push(researchText);

  if (allowNetwork && env?.NODE_ENV !== 'test') {
    const onlineLines = await fetchCompactOnlineResearchForChat(sym, { includeNews: true });
    if (onlineLines.length) lines.push(...onlineLines);
  }

  const drInfo = resolveDrUnderlying(sym);
  if (drInfo) {
    const ratioNote = drInfo.ratio ? `อัตราส่วน ${drInfo.ratio}:1, สกุลอ้างอิง ${drInfo.currency}` : `สกุลอ้างอิง ${drInfo.currency}`;
    lines.push(`• โครงสร้าง DR ${drInfo.drSymbol}: อ้างอิงหุ้นแม่ ${drInfo.underlying} (${ratioNote})`);
    if (ASSET_BY_SYMBOL.has(drInfo.underlying) || allowLive) {
      let hasUnderlyingLive = false;
      if (allowLive) {
        const underRow = await diagnoseWithTimeout(
          drInfo.underlying,
          ASSET_BY_SYMBOL.get(drInfo.underlying)?.id || (drInfo.currency === 'USD' ? 'us' : 'thai'),
          liveDiagnoser
        );
        const underLine = formatRealtimeDoctorLine(underRow, 'ราคาเรียลไทม์หุ้นแม่');
        if (underLine) {
          lines.push(underLine);
          hasUnderlyingLive = true;
        }
      }
      if (!hasUnderlyingLive && ASSET_BY_SYMBOL.has(drInfo.underlying)) {
        const underSnap = await loadGroundedSymbolSummary(drInfo.underlying, {
          allowExternalFallback: allowNetwork,
          includeLocalDev,
          env,
        });
        if (underSnap) {
          lines.push(
            `• ราคาหุ้นแม่อ้างอิง ${drInfo.underlying} (ณ ${underSnap.latestDay}, ${underSnap.source}): ปิด=${underSnap.close} ${drInfo.currency}, เปลี่ยนแปลง 1 วัน=${underSnap.chg1d ?? '—'}%, กรอบ ${underSnap.barCount} วัน=[${underSnap.low20} - ${underSnap.high20}]`
          );
        }
      }
      if (ASSET_BY_SYMBOL.has(drInfo.underlying)) {
        const underResearch = await resolveResearchTextWithFallback(drInfo.underlying, { includeLocalDev, allowNetwork, env });
        if (underResearch) lines.push(underResearch);
      }
    }
  }
  return { lines, snap, hasLive };
}

export async function collectRealtimeContextForSymbols(symbols = [], opts = {}) {
  const lines = [];
  let hasLive = false;
  let hasDbSnap = false;
  for (const sym of symbols) {
    const res = await collectSymbolContextLines(sym, opts);
    lines.push(...res.lines);
    if (res.hasLive) hasLive = true;
    if (res.snap) hasDbSnap = true;
  }
  return { lines, hasLive, hasDbSnap };
}

export function buildConversationMessages(history = [], limit = 4) {
  if (!Array.isArray(history) || !history.length) return [];
  return history
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .slice(-limit)
    .map((m) => ({
      role: m.role,
      content: m.text.trim().slice(0, 380),
    }));
}

export function detectSymbolsWithHistory(question, selectedSymbol, history = []) {
  const detected = detectSymbols(question, selectedSymbol);
  if (detected.symbols.length > 0 || !Array.isArray(history) || !history.length) return detected;
  const recentUserText = history
    .filter((m) => m?.role === 'user' && typeof m.text === 'string')
    .slice(-3)
    .map((m) => m.text)
    .join(' ');
  const histDetected = detectSymbols(recentUserText, selectedSymbol);
  return histDetected.symbols.length > 0 ? histDetected : detected;
}

export function cleanNaturalChatText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|\s)\*([^*\n]+?)\*(?=\s|$|[.,!?:;)])/g, '$1$2')
    .replace(/^\s*\*\s+/gm, '• ')
    .replace(/\*\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function researchWithGrok(
  question,
  selectedSymbol,
  {
    env = process.env,
    fetcher = fetch,
    includeLocalDev = isLocalDevEnvironment(env),
    history = [],
    liveDiagnoser = null,
    macroLoader = null,
    sentimentLoader = null,
    headlinesLoader = null,
  } = {}
) {
  const detected = detectSymbolsWithHistory(question, selectedSymbol, history);
  const route = classifyAssistantIntent(question, detected);
  const allowNetwork = fetcher === fetch;
  const shouldFetchExternal = allowNetwork && env?.NODE_ENV !== 'test';

  const contextParts = [];
  let hasLive = false;
  let hasMacro = false;
  let hasSentiment = false;
  let hasHeadlines = false;

  // Smart Intent Router: only fetch what this question actually needs (saves ~60% tokens on general Q&A)
  if (route.needsStock && detected.symbols.length > 0) {
    const stockRes = await collectRealtimeContextForSymbols(detected.symbols, {
      includeLocalDev,
      allowNetwork,
      env,
      liveDiagnoser,
    });
    contextParts.push(...stockRes.lines);
    if (stockRes.hasLive) hasLive = true;
  } else if (!route.needsMacro && !route.needsMarketNews && !route.needsStock) {
    // Pure general investing / education question -> 0 external API calls!
  }

  const macroJobs = [];
  if (route.needsMacro && (typeof macroLoader === 'function' || shouldFetchExternal)) {
    macroJobs.push(
      (typeof macroLoader === 'function' ? macroLoader() : fetchGlobalMacroPulse())
        .then((res) => { if (res?.summary) { contextParts.push(res.summary); hasMacro = true; } })
        .catch(() => {})
    );
  }
  if (route.needsSentiment && (typeof sentimentLoader === 'function' || shouldFetchExternal)) {
    macroJobs.push(
      (typeof sentimentLoader === 'function' ? sentimentLoader() : fetchMarketSentiment())
        .then((res) => { if (res?.summary) { contextParts.push(res.summary); hasSentiment = true; } })
        .catch(() => {})
    );
  }
  if (route.needsMarketNews && (typeof headlinesLoader === 'function' || shouldFetchExternal)) {
    macroJobs.push(
      (typeof headlinesLoader === 'function' ? headlinesLoader() : fetchCompactMarketHeadlines())
        .then((res) => { if (res?.summary) { contextParts.push(res.summary); hasHeadlines = true; } })
        .catch(() => {})
    );
  }
  if (macroJobs.length) await Promise.all(macroJobs);

  const sources = [];

  const system =
    'คุณคือน้องนักออม AI ผู้ช่วยวิเคราะห์และวิจัยหุ้นเรียลไทม์ของ Nugaom AI Pick\n' +
    'กติกา:\n' +
    '1. คุยเป็นภาษาไทยที่สุภาพ เป็นกันเอง ไหลลื่นเหมือนแชทบอทที่ปรึกษาส่วนตัว อ่านง่าย เป็นธรรมชาติ (ไม่เกิน 1,500 ตัวอักษร)\n' +
    '2. ห้ามใช้สัญลักษณ์ Markdown เช่น **, __, #, ### หรือตารางขีดเส้นในคำตอบเด็ดขาด ให้ใช้ข้อความธรรมดาที่จัดย่อหน้าสั้นๆ หรือขีดสั้นๆ ให้อ่านสบายตาเหมือนคุยแชทจริงๆ\n' +
    '3. อ้างอิงตัวเลขเรียลไทม์ล่าสุด (%เปลี่ยนแปลง, เวลาอัปเดต, แนวรับ/จุดเข้า, Stop Loss, เป้า 2R, RSI/EMA/Stage), เป้านักวิเคราะห์ออนไลน์, งบสำคัญ, ข่าวล่าสุด หรือภาพรวมตลาดโลก/Fear & Greed จากข้อมูลที่แนบมาให้ก่อนเสมอ — อย่าตอบแค่ราคาปิดเก่าหากมีข้อมูลเรียลไทม์แนบอยู่ ถ้าเป็น DR เช่น NVDA80 ให้เล่าเทียบราคา DR ฝั่งไทย, ราคาหุ้นแม่, Fair Value / Premium-Discount และเวลาเทรด 08:00–16:30 / 19:00–02:45 น.\n' +
    '4. ใช้หลักการบริหารความเสี่ยงของ Nugaom (1R = ระยะจุดเข้าถึง Stop Loss ไม่เกิน 8%, เป้าหมาย 2R = 2 เท่าของความเสี่ยง) ห้ามแต่งราคาหรือข้อมูลที่ไม่มีอยู่จริง ปิดท้ายอย่างเป็นธรรมชาติว่าเป็นข้อมูลประกอบการค้นคว้า ไม่ใช่คำแนะนำซื้อขาย';

  const targetLine = route.intent === 'macro'
    ? 'หัวข้อ: ภาพรวมตลาดโลก / เศรษฐกิจมหภาค'
    : detected.explicitMatched
      ? `หุ้นที่ผู้ใช้ถามถึง: ${detected.symbols.join(', ')}`
      : route.needsStock && detected.symbols[0]
        ? `สินทรัพย์บนหน้าจอ: ${detected.symbols[0]}`
        : 'หัวข้อ: คำถามการลงทุนทั่วไป';

  const contextBlock = contextParts.length
    ? `\n\nข้อมูลตลาดเรียลไทม์ เทคนิค และบทวิเคราะห์จากระบบ Nugaom:\n${contextParts.join('\n')}`
    : '\n\n(คำถามทั่วไป ไม่ต้องดึงราคาตลาด — ตอบหลักการลงทุน การคุมความเสี่ยง 2R หรือช่วยแนะนำต่ออย่างเป็นธรรมชาติ)';

  const historyMsgs = buildConversationMessages(history, 4);
  const res = await callGrokChat({
    messages: [
      { role: 'system', content: system },
      ...historyMsgs,
      { role: 'user', content: `${targetLine}\nคำถาม: ${question}${contextBlock}` },
    ],
    temperature: 0.3,
    maxTokens: 900,
    env,
    fetcher,
  });

  const nowIso = new Date().toISOString();
  const sourceTags = [];
  if (hasLive) sourceTags.push('Nugaom Real-Time Quotes & Research');
  else if (route.needsStock && contextParts.length) sourceTags.push('Nugaom Market & Research Data');
  if (hasMacro) sourceTags.push('Global Macro Pulse');
  if (hasSentiment) sourceTags.push('Fear & Greed');
  if (hasHeadlines) sourceTags.push('Live News');

  sources.push({
    title: `${res.provider} (${res.model})${sourceTags.length ? ` + ${sourceTags.join(' · ')}` : ''}`,
    url: null,
    publishedAt: nowIso,
  });

  return {
    answer: cleanNaturalChatText(res.content).slice(0, 8000),
    sources,
    intent: route.intent,
    provider: `${res.provider} (${res.model})`,
    generatedAt: nowIso,
    chatId: null,
    checkpointId: null,
  };
}

export async function analyzeStockWithGrok(
  rawSymbol,
  { clientSnapshot = null, includeLocalDev = false, env = process.env, fetcher = fetch, liveDiagnoser = null } = {}
) {
  const symbol = String(rawSymbol || '').trim().toUpperCase();
  if (!symbol) throw new Error('INVALID_SYMBOL');

  const allowNetwork = fetcher === fetch;
  const { lines: contextLines, snap: dbSnap, hasLive } = await collectSymbolContextLines(symbol, {
    includeLocalDev,
    allowNetwork,
    env,
    liveDiagnoser,
  });
  const research = await getStockResearch(symbol, { includeLocalDev });
  const researchText = await resolveResearchTextWithFallback(symbol, { includeLocalDev, allowNetwork: false, env });

  const facts = [...contextLines];
  if (clientSnapshot && typeof clientSnapshot === 'object') {
    const parts = [];
    if (Number.isFinite(Number(clientSnapshot.price))) parts.push(`ราคาบนกราฟ=${clientSnapshot.price}`);
    if (Number.isFinite(Number(clientSnapshot.support))) parts.push(`แนวรับ=${clientSnapshot.support}`);
    if (Number.isFinite(Number(clientSnapshot.resistance))) parts.push(`แนวต้าน=${clientSnapshot.resistance}`);
    if (Number.isFinite(Number(clientSnapshot.rsi14))) parts.push(`RSI14=${Number(clientSnapshot.rsi14).toFixed(1)}`);
    if (clientSnapshot.trend) parts.push(`เทรนด์=${clientSnapshot.trend}`);
    if (parts.length) facts.push(`ตัวชี้วัดกราฟปัจจุบัน: ${parts.join(', ')}`);
    if (typeof clientSnapshot.onlineResearchSummary === 'string' && clientSnapshot.onlineResearchSummary.trim()) {
      facts.push(clientSnapshot.onlineResearchSummary.trim().slice(0, 1200));
    }
  }

  const schemaPrompt =
    'คุณคือ Nugaom AI Stock Analyst วิเคราะห์หุ้นจากตัวเลขจริงที่ให้มาเท่านั้น\n' +
    'ห้ามคัดลอกข้อความอธิบายฟิลด์ ให้เขียนคำวิเคราะห์จริงเป็นภาษาไทยในรูปแบบ JSON 4 ฟิลด์ ได้แก่ headline, technicalView, fundamentalView และ riskPlan:\n' +
    '- headline: สรุปภาพรวมหุ้น 1 ประโยคโดยอ้างอิงชื่อหุ้นและราคาจริง\n' +
    '- technicalView: วิเคราะห์ราคา แนวรับ แนวต้าน RSI และแนวโน้มจากตัวเลขจริง 2 ประโยค\n' +
    '- fundamentalView: สรุป Consensus เป้าหมายนักวิเคราะห์หรือบทวิเคราะห์ที่มี (หากไม่มีให้ระบุว่ายังไม่มีข้อมูล)\n' +
    '- riskPlan: แนวทางกำหนด Stop Loss และคุมความเสี่ยงตามหลัก 2R (ปิดท้ายว่าไม่ใช่คำแนะนำซื้อขาย)';

  const userPrompt = `วิเคราะห์หุ้น ${symbol}\n\nข้อมูลอ้างอิงในระบบ:\n${facts.length ? facts.join('\n') : '(ยังไม่มีแท่งราคาหรือบทวิเคราะห์สำหรับหุ้นนี้ในฐานข้อมูล)'}`;

  let rawContent;
  let providerLabel;
  let modelName;

  if (resolveGrokProvider(env)) {
    const res = await callGrokChat({
      messages: [
        { role: 'system', content: schemaPrompt },
        { role: 'user', content: userPrompt },
      ],
      jsonMode: true,
      temperature: 0.2,
      maxTokens: 750,
      env,
      fetcher,
    });
    rawContent = res.content;
    providerLabel = res.provider;
    modelName = res.model;
  } else if (includeLocalDev && isLocalDevEnvironment(env)) {
    const model = env.OLLAMA_MODEL || 'qwen3:4b';
    const r = await fetcher('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        format: {
          type: 'object',
          additionalProperties: false,
          properties: {
            headline: { type: 'string' },
            technicalView: { type: 'string' },
            fundamentalView: { type: 'string' },
            riskPlan: { type: 'string' },
          },
          required: ['headline', 'technicalView', 'fundamentalView', 'riskPlan'],
        },
        options: { temperature: 0.2, num_predict: 700 },
        system: schemaPrompt,
        prompt: userPrompt,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!r.ok) throw new Error('OLLAMA_UNAVAILABLE');
    const j = await r.json();
    rawContent = j.response;
    providerLabel = 'Ollama Local Dev';
    modelName = model;
  } else {
    throw new Error('GROK_NOT_CONFIGURED');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    parsed = {
      headline: `สรุปมุมมอง ${symbol}`,
      technicalView: String(rawContent || '').slice(0, 400),
      fundamentalView: researchText || 'ยังไม่มีข้อมูลบทวิเคราะห์',
      riskPlan: 'กำหนด Stop Loss และขนาดไม้ตามหลัก 2R ก่อนเข้าลงทุน',
    };
  }

  return {
    status: 'available',
    symbol,
    provider: providerLabel,
    model: modelName,
    generatedAt: new Date().toISOString(),
    hasPriceData: Boolean(dbSnap || hasLive),
    hasResearchData: Boolean(research && research.status === 'available'),
    analysis: {
      headline: cleanNaturalChatText(parsed.headline),
      technicalView: cleanNaturalChatText(parsed.technicalView),
      fundamentalView: cleanNaturalChatText(parsed.fundamentalView),
      riskPlan: cleanNaturalChatText(parsed.riskPlan),
    },
  };
}
