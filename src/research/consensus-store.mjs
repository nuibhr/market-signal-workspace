import { createHash, randomUUID } from 'node:crypto';
import { storage } from '../storage/database.mjs';
import { ALL_ASSETS } from '../markets/catalog.mjs';
import { isLocalDevEnvironment } from '../membership/dev-mode-policy.mjs';

const STALE_DAYS_IAA = 90; // Settrade IAA specifies showing updates within 3 months (~90 days)
const DAY_MS = 86_400_000;

export function sanitizeUntrustedText(raw, maxLen = 400) {
  let clean = String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/gi, '[redacted-instruction]')
    .replace(/<\/?(?:system|assistant|developer|tool_call|prompt)[^>]*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length > maxLen) clean = clean.slice(0, maxLen).trim();
  return clean;
}

export function validatePublicSourceUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  let u;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    throw new Error('INVALID_SOURCE_URL');
  }
  if (u.protocol !== 'https:') throw new Error('UNSAFE_SOURCE_URL');
  const host = u.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('UNSAFE_SOURCE_URL');
  }
  return u.toString();
}

export function normalizeSymbolAndMarket(rawSymbol, fallbackMarket = 'thai') {
  const sym = String(rawSymbol ?? '').trim().toUpperCase().replace(/\.BK$/i, '');
  if (!sym || !/^[A-Z0-9._/-]{1,20}$/.test(sym)) return null;
  const asset = ALL_ASSETS.find((a) => a.symbol === sym);
  return {
    symbol: sym,
    market: asset?.id && ['thai', 'dr', 'us', 'tfex'].includes(asset.id) ? asset.id : fallbackMarket,
    known: Boolean(asset),
  };
}

export function normalizeReportDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || /^ไม่ระบุ|unknown|n\/a|-$/i.test(s)) return null;

  // YYYY-MM-DD (handles Buddhist Era years e.g. 2569-11-18 -> 2026-11-18)
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    let year = Number(m[1]);
    if (year >= 2400) year -= 543;
    const iso = `${year}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    if (Number.isFinite(Date.parse(`${iso}T00:00:00Z`))) return iso;
  }

  // DD/MM/YYYY or DD-MM-YYYY (handles Thai BE e.g. 18/11/2569)
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) {
    let year = Number(m[3]);
    if (year >= 2400) year -= 543;
    const iso = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (Number.isFinite(Date.parse(`${iso}T00:00:00Z`))) return iso;
  }

  const parsed = Date.parse(s);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return null;
}

export function assessFreshness(dateIso, nowMs = Date.now(), maxDays = STALE_DAYS_IAA) {
  if (!dateIso) return { status: 'unknown', ageDays: null, isStale: false, label: 'ไม่ระบุวันที่' };
  const ts = Date.parse(dateIso.length === 10 ? `${dateIso}T00:00:00Z` : dateIso);
  if (!Number.isFinite(ts)) return { status: 'unknown', ageDays: null, isStale: false, label: 'ไม่ระบุวันที่' };
  const ageDays = Math.floor((nowMs - ts) / DAY_MS);
  if (ageDays < -1) return { status: 'unknown', ageDays, isStale: false, label: 'วันที่ไม่ถูกต้อง' };
  if (ageDays > maxDays) return { status: 'stale', ageDays, isStale: true, label: `ข้อมูลเก่า (${ageDays} วัน · เกิน 3 เดือน)` };
  return { status: 'recent', ageDays: Math.max(0, ageDays), isStale: false, label: `อัปเดต ${Math.max(0, ageDays)} วันที่แล้ว` };
}

export function normalizeRecommendation(raw) {
  const clean = sanitizeUntrustedText(raw, 60);
  if (!clean) return { raw: null, norm: 'UNKNOWN' };
  const low = clean.toLowerCase();
  if (/(strong[\s_-]?sell|underperform|reduce|sell|ขาย)/i.test(low)) return { raw: clean, norm: 'SELL' };
  if (/(neutral|market[\s_-]?perform|hold|ถือ|wait)/i.test(low)) return { raw: clean, norm: 'HOLD' };
  if (/(strong[\s_-]?buy|outperform|overweight|trading[\s_-]?buy|accumulate|add|buy|ซื้อ|ทยอยซื้อ|เก็งกำไร)/i.test(low)) {
    return { raw: clean, norm: 'BUY' };
  }
  return { raw: clean, norm: 'UNKNOWN' };
}

export function normalizeFiscalPeriod(raw) {
  const clean = String(raw ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!clean) return '12M_FWD';
  const thaiYear = clean.match(/^(?:FY)?(25\d{2})$/);
  if (thaiYear) return `FY${Number(thaiYear[1]) - 543}`;
  if (/^FY\d{4}$/.test(clean)) return clean;
  if (/^\d{4}$/.test(clean)) return `FY${clean}`;
  return clean.slice(0, 20);
}

function medianOf(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parseIaaCsvOrJson(rawInput) {
  const text = String(rawInput ?? '').trim();
  if (!text) throw new Error('EMPTY_IMPORT_PAYLOAD');
  if (text.startsWith('[') || text.startsWith('{')) {
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.records) ? parsed.records : [parsed];
    return arr;
  }
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) throw new Error('INVALID_CSV_HEADER');
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
}

function numOrNull(v, { positive = false } = {}) {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  const n = Number(String(v).replace(/,/g, '').trim());
  if (!Number.isFinite(n)) return null;
  if (positive && n <= 0) return null;
  return Math.round(n * 10000) / 10000;
}

export async function importIaaRecords(
  rawInput,
  {
    sourceProvider = 'iaa_export',
    rightsStatus = 'CONFIRMED',
    actorId = 'admin',
    now = new Date().toISOString(),
  } = {}
) {
  const items = Array.isArray(rawInput) ? rawInput : parseIaaCsvOrJson(rawInput);
  if (!items.length) throw new Error('NO_RECORDS_FOUND');

  let imported = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 0; i < items.length; i += 1) {
    const row = items[i] || {};
    const symInfo = normalizeSymbolAndMarket(row.symbol || row.ticker || row.stock, row.market || 'thai');
    if (!symInfo) {
      skipped += 1;
      errors.push(`Row ${i + 1}: invalid symbol`);
      continue;
    }
    const targetPrice = numOrNull(row.target_price ?? row.target ?? row.tp ?? row.price_target, { positive: true });
    const fiscalPeriod = normalizeFiscalPeriod(row.fiscal_period ?? row.fiscal_year ?? row.period);
    const brokerName = sanitizeUntrustedText(row.broker_name ?? row.broker ?? row.house ?? 'IAA Member', 80) || 'IAA Member';
    const analystName = sanitizeUntrustedText(row.analyst_name ?? row.analyst ?? '', 80) || null;
    const rec = normalizeRecommendation(row.recommendation_raw ?? row.recommendation ?? row.rec ?? row.rating);
    const eps = numOrNull(row.eps ?? row.eps_est);
    const divYield = numOrNull(row.dividend_yield_pct ?? row.div_yield ?? row.div);
    const peRatio = numOrNull(row.pe_ratio ?? row.pe, { positive: true });
    const sourceAsOf = normalizeReportDate(row.source_as_of ?? row.last_update ?? row.updated_at ?? row.date);
    let sourceUrl = null;
    try {
      sourceUrl = validatePublicSourceUrl(row.source_url || row.url);
    } catch {
      sourceUrl = null;
    }

    if (targetPrice === null && rec.norm === 'UNKNOWN' && eps === null) {
      skipped += 1;
      errors.push(`Row ${i + 1} (${symInfo.symbol}): missing target, rating, or EPS`);
      continue;
    }

    const dedupeHash = createHash('sha256')
      .update(`${symInfo.symbol}|${sourceProvider}|${brokerName}|${fiscalPeriod}|${sourceAsOf || 'none'}|${targetPrice ?? ''}|${rec.raw || ''}`)
      .digest('hex')
      .slice(0, 24);
    const id = `iaa_${dedupeHash}`;

    const buyCount = rec.norm === 'BUY' ? 1 : 0;
    const holdCount = rec.norm === 'HOLD' ? 1 : 0;
    const sellCount = rec.norm === 'SELL' ? 1 : 0;

    await storage.run(
      `INSERT INTO research_consensus_records (
        id, symbol, market, source_provider, broker_name, analyst_name, fiscal_period,
        target_price, target_high, target_low, target_median, currency,
        recommendation_raw, recommendation_norm, eps, dividend_yield_pct, pe_ratio,
        analyst_count, buy_count, hold_count, sell_count,
        source_as_of, retrieved_at, rights_status, source_url, raw_json, created_by, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        target_price = excluded.target_price,
        recommendation_raw = excluded.recommendation_raw,
        recommendation_norm = excluded.recommendation_norm,
        eps = excluded.eps,
        dividend_yield_pct = excluded.dividend_yield_pct,
        pe_ratio = excluded.pe_ratio,
        source_as_of = excluded.source_as_of,
        retrieved_at = excluded.retrieved_at,
        rights_status = excluded.rights_status`,
      id,
      symInfo.symbol,
      symInfo.market,
      sourceProvider,
      brokerName,
      analystName,
      fiscalPeriod,
      targetPrice,
      targetPrice,
      targetPrice,
      targetPrice,
      symInfo.market === 'us' ? 'USD' : 'THB',
      rec.raw,
      rec.norm,
      eps,
      divYield,
      peRatio,
      Number(row.analyst_count) > 0 ? Math.floor(Number(row.analyst_count)) : 1,
      buyCount,
      holdCount,
      sellCount,
      sourceAsOf,
      now,
      rightsStatus,
      sourceUrl,
      JSON.stringify({ ...row, sanitizedBy: 'nugaom-iaa-v1' }),
      actorId,
      now
    );
    imported += 1;
  }

  return { imported, skipped, errors };
}

export function extractFieldsDeterministically(rawText, { fallbackFiscalPeriod = '12M_FWD' } = {}) {
  const safeText = sanitizeUntrustedText(rawText, 16_000);
  const pages = String(rawText ?? '').split(/\n\s*(?:---\s*Page\s*(\d+)\s*---|\[Page\s*(\d+)\]|หน้า\s*(\d+))\s*\n/i);

  // Extract explicit page chunks if provided, else treat as Page 1
  const pageChunks = [];
  if (pages.length > 1) {
    let currentPage = 1;
    for (let i = 0; i < pages.length; i += 4) {
      const text = sanitizeUntrustedText(pages[i], 8000);
      if (text) pageChunks.push({ page: currentPage, text });
      const nextPageNum = Number(pages[i + 1] || pages[i + 2] || pages[i + 3]);
      if (Number.isFinite(nextPageNum) && nextPageNum > 0) currentPage = nextPageNum;
    }
  } else if (safeText) {
    pageChunks.push({ page: 1, text: safeText });
  }

  let targetPrice = null;
  let rec = { raw: null, norm: 'UNKNOWN' };
  let fiscalPeriod = fallbackFiscalPeriod;
  let reportDate = null;
  let evidencePage = null;
  let evidenceQuote = null;
  const bullets = [];
  let conflictDetected = false;
  const foundTargets = new Set();

  const targetRegex = /(?:target\s*price|fair\s*value|tp|ราคาเป้าหมาย|มูลค่าเหมาะสม)\s*[:\-=]?\s*(?:thb|bt|฿|บาท|\$|usd)?\s*([0-9]{1,5}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*(?:บาท|thb)?/gi;
  const recRegex = /(?:recommendation|rating|คำแนะนำ)\s*[:\-=]?\s*([a-zA-Zก-๙\s/]{2,30})/i;
  const dateRegex = /(?:date|dated|วันที่|ออกรายงาน)\s*[:\-=]?\s*([0-9]{1,4}[-/][0-9]{1,2}[-/][0-9]{1,4})/i;
  const fyRegex = /\b(FY\s?20[2-3]\d|25[6-7]\d)\b/i;

  for (const chunk of pageChunks) {
    for (const m of chunk.text.matchAll(targetRegex)) {
      const val = numOrNull(m[1], { positive: true });
      if (val && val > 0) {
        foundTargets.add(val);
        if (targetPrice === null) {
          targetPrice = val;
          evidencePage = chunk.page;
          const idx = m.index ?? 0;
          evidenceQuote = sanitizeUntrustedText(chunk.text.slice(Math.max(0, idx - 40), idx + 140), 220);
        }
      }
    }

    if (rec.norm === 'UNKNOWN') {
      const rm = chunk.text.match(recRegex);
      if (rm) {
        const parsed = normalizeRecommendation(rm[1]);
        if (parsed.norm !== 'UNKNOWN') {
          rec = parsed;
          if (!evidenceQuote) {
            evidencePage = chunk.page;
            evidenceQuote = sanitizeUntrustedText(rm[0], 220);
          }
        }
      }
    }

    if (!reportDate) {
      const dm = chunk.text.match(dateRegex);
      if (dm) reportDate = normalizeReportDate(dm[1]);
    }

    const fm = chunk.text.match(fyRegex);
    if (fm && fiscalPeriod === fallbackFiscalPeriod) {
      fiscalPeriod = normalizeFiscalPeriod(fm[1]);
    }

    if (bullets.length < 3) {
      const sentences = chunk.text.split(/(?<=[.!?])\s+|\s+-\s+/).filter((s) => s.length >= 25 && s.length <= 240);
      for (const s of sentences) {
        if (bullets.length < 3 && !bullets.includes(s)) bullets.push(s);
      }
    }
  }

  if (foundTargets.size > 1) {
    // Flag conflicting targets across sections for human review unless identical
    const arr = [...foundTargets];
    const spread = Math.max(...arr) / Math.min(...arr);
    if (spread > 1.25) conflictDetected = true;
  }

  return {
    targetPrice,
    recommendationRaw: rec.raw,
    recommendationNorm: rec.norm,
    fiscalPeriod,
    reportDate,
    evidencePage,
    evidenceQuote,
    bullets,
    conflictDetected,
    pageCount: pageChunks.length || 1,
  };
}

export async function ingestBrokerReport(
  input,
  { actorId = 'admin', now = new Date().toISOString() } = {}
) {
  const symInfo = normalizeSymbolAndMarket(input?.symbol, input?.market || 'thai');
  if (!symInfo) throw new Error('INVALID_SYMBOL');

  const brokerName = sanitizeUntrustedText(input?.brokerName || input?.broker, 80);
  if (!brokerName) throw new Error('BROKER_REQUIRED');

  const reportTitle = sanitizeUntrustedText(input?.reportTitle || input?.title || `${brokerName} Research - ${symInfo.symbol}`, 140);
  const rawText = String(input?.rawText ?? '');
  const manualTarget = numOrNull(input?.targetPrice, { positive: true });
  const manualRec = normalizeRecommendation(input?.recommendation);
  const manualDate = normalizeReportDate(input?.reportDate);
  const manualFiscal = input?.fiscalPeriod ? normalizeFiscalPeriod(input.fiscalPeriod) : null;
  const ocrConfidence = input?.ocrConfidence === undefined || input?.ocrConfidence === null ? 1.0 : Number(input.ocrConfidence);
  const sourceUrl = validatePublicSourceUrl(input?.sourceUrl);
  const rightsStatus = ['CONFIRMED', 'PRIVATE_ONLY', 'UNCONFIRMED', 'REVOKED'].includes(input?.rightsStatus)
    ? input.rightsStatus
    : 'CONFIRMED';

  const extracted = rawText.trim()
    ? extractFieldsDeterministically(rawText, { fallbackFiscalPeriod: manualFiscal || '12M_FWD' })
    : { targetPrice: null, recommendationRaw: null, recommendationNorm: 'UNKNOWN', fiscalPeriod: manualFiscal || '12M_FWD', reportDate: null, evidencePage: null, evidenceQuote: null, bullets: [], conflictDetected: false, pageCount: 1 };

  const targetPrice = manualTarget ?? extracted.targetPrice;
  const recNorm = manualRec.norm !== 'UNKNOWN' ? manualRec.norm : extracted.recommendationNorm;
  const recRaw = manualRec.raw || extracted.recommendationRaw;
  const reportDate = manualDate ?? extracted.reportDate;
  const fiscalPeriod = manualFiscal || extracted.fiscalPeriod;
  const evidencePage = Number.isInteger(Number(input?.evidencePage)) && Number(input?.evidencePage) > 0
    ? Number(input.evidencePage)
    : extracted.evidencePage;
  const evidenceQuote = sanitizeUntrustedText(input?.evidenceQuote || extracted.evidenceQuote || '', 260) || null;
  const summaryBullets = Array.isArray(input?.bullets) && input.bullets.length
    ? input.bullets.slice(0, 3).map((b) => sanitizeUntrustedText(b, 220)).filter(Boolean)
    : extracted.bullets;

  const contentBasis = rawText.trim() || `${symInfo.symbol}|${brokerName}|${reportTitle}|${reportDate || ''}|${targetPrice ?? ''}|${evidenceQuote || ''}`;
  const documentId = createHash('sha256').update(contentBasis).digest('hex');

  // Check for existing duplicate hash
  const existingExact = await storage.first('SELECT * FROM broker_research_documents WHERE document_id = ?', documentId);
  if (existingExact) {
    return { status: 'duplicate', document: existingExact };
  }

  // Check previous revision for version chain
  const previousRev = await storage.first(
    `SELECT document_id, version FROM broker_research_documents
     WHERE symbol = ? AND broker_name = ? AND COALESCE(report_date, '') = ?
     ORDER BY version DESC LIMIT 1`,
    symInfo.symbol,
    brokerName,
    reportDate || ''
  );
  const version = previousRev ? Number(previousRev.version || 1) + 1 : 1;

  // Fail closed to human review when OCR confidence low, conflicting numbers, or missing evidence/target
  const hasMinimumEvidence = Boolean(targetPrice && evidenceQuote && evidencePage);
  const autoApprove =
    input?.autoApprove === true &&
    rightsStatus === 'CONFIRMED' &&
    ocrConfidence >= 0.75 &&
    !extracted.conflictDetected &&
    hasMinimumEvidence;
  const reviewStatus = autoApprove ? 'approved' : 'needs_review';

  await storage.run(
    `INSERT INTO broker_research_documents (
      document_id, symbol, market, broker_name, report_title, report_date, fiscal_period,
      target_price, currency, recommendation_raw, recommendation_norm,
      summary_bullets_json, evidence_page, evidence_quote, extraction_method,
      review_status, rights_status, version, supersedes_id, source_url, page_count,
      ocr_confidence, imported_by, retrieved_at, created_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    documentId,
    symInfo.symbol,
    symInfo.market,
    brokerName,
    reportTitle,
    reportDate,
    fiscalPeriod,
    targetPrice,
    symInfo.market === 'us' ? 'USD' : 'THB',
    recRaw,
    recNorm,
    JSON.stringify(summaryBullets),
    evidencePage,
    evidenceQuote,
    rawText.trim() ? 'deterministic' : 'manual',
    reviewStatus,
    rightsStatus,
    version,
    previousRev?.document_id ?? null,
    sourceUrl,
    Number(input?.pageCount) > 0 ? Number(input.pageCount) : extracted.pageCount,
    ocrConfidence,
    actorId,
    now,
    now
  );

  const saved = await storage.first('SELECT * FROM broker_research_documents WHERE document_id = ?', documentId);
  return { status: 'created', document: saved, conflictDetected: extracted.conflictDetected };
}

export async function reviewBrokerReport(documentId, action, { targetPrice, recommendation, evidenceQuote, evidencePage } = {}) {
  const row = await storage.first('SELECT * FROM broker_research_documents WHERE document_id = ?', documentId);
  if (!row) throw new Error('NOT_FOUND');

  if (action === 'revoke') {
    await storage.run("UPDATE broker_research_documents SET rights_status = 'REVOKED', review_status = 'rejected' WHERE document_id = ?", documentId);
    return { ok: true, status: 'REVOKED' };
  }
  if (action === 'reject') {
    await storage.run("UPDATE broker_research_documents SET review_status = 'rejected' WHERE document_id = ?", documentId);
    return { ok: true, status: 'rejected' };
  }
  if (action === 'approve') {
    const finalTarget = targetPrice !== undefined ? numOrNull(targetPrice, { positive: true }) : row.target_price;
    const rec = recommendation ? normalizeRecommendation(recommendation) : { raw: row.recommendation_raw, norm: row.recommendation_norm };
    const quote = evidenceQuote ? sanitizeUntrustedText(evidenceQuote, 260) : row.evidence_quote;
    const page = evidencePage ? Number(evidencePage) : row.evidence_page;
    await storage.run(
      `UPDATE broker_research_documents
       SET review_status = 'approved', target_price = ?, recommendation_raw = ?, recommendation_norm = ?,
           evidence_quote = ?, evidence_page = ?
       WHERE document_id = ?`,
      finalTarget,
      rec.raw,
      rec.norm,
      quote,
      page,
      documentId
    );
    return { ok: true, status: 'approved' };
  }
  throw new Error('INVALID_ACTION');
}

export function summarizeConsensus(records, nowMs = Date.now()) {
  if (!records?.length) return [];

  const groups = new Map();
  for (const r of records) {
    if (r.rights_status === 'REVOKED' || r.rights_status === 'UNCONFIRMED') continue;
    const fp = r.fiscal_period || '12M_FWD';
    if (!groups.has(fp)) groups.set(fp, []);
    groups.get(fp).push(r);
  }

  const periods = [];
  for (const [fiscalPeriod, rows] of groups.entries()) {
    const targets = [];
    let buy = 0;
    let hold = 0;
    let sell = 0;
    let analystCount = 0;
    let latestAsOf = null;
    let unknownDates = 0;
    let staleCount = 0;

    for (const r of rows) {
      if (Number.isFinite(r.target_price) && r.target_price > 0) targets.push(r.target_price);
      if (Number.isFinite(r.target_high) && r.target_high > 0) targets.push(r.target_high);
      if (Number.isFinite(r.target_low) && r.target_low > 0) targets.push(r.target_low);
      buy += Number(r.buy_count || (r.recommendation_norm === 'BUY' ? 1 : 0));
      hold += Number(r.hold_count || (r.recommendation_norm === 'HOLD' ? 1 : 0));
      sell += Number(r.sell_count || (r.recommendation_norm === 'SELL' ? 1 : 0));
      analystCount += Number(r.analyst_count || 1);

      const f = assessFreshness(r.source_as_of, nowMs);
      if (f.status === 'unknown') unknownDates += 1;
      if (f.status === 'stale') staleCount += 1;
      if (r.source_as_of && (!latestAsOf || r.source_as_of > latestAsOf)) latestAsOf = r.source_as_of;
    }

    // For aggregate rows that supplied high/low/mean directly, preserve dedicated fields if single aggregate row
    const singleAgg = rows.length === 1 && Number(rows[0].analyst_count) > 1 ? rows[0] : null;
    const meanTarget = singleAgg?.target_price ?? (targets.length ? Math.round((targets.reduce((a, b) => a + b, 0) / targets.length) * 100) / 100 : null);
    const highTarget = singleAgg?.target_high ?? (targets.length ? Math.max(...targets) : null);
    const lowTarget = singleAgg?.target_low ?? (targets.length ? Math.min(...targets) : null);
    const medianTarget = singleAgg?.target_median ?? (targets.length ? Math.round((medianOf(targets) || 0) * 100) / 100 : null);

    const freshness = assessFreshness(latestAsOf, nowMs);
    periods.push({
      fiscalPeriod,
      currency: rows[0]?.currency || 'THB',
      sourceProvider: [...new Set(rows.map((r) => r.source_provider))].join(', '),
      rightsStatus: rows.some((r) => r.rights_status === 'CONFIRMED') ? 'CONFIRMED' : rows[0]?.rights_status,
      analystCount,
      recordCount: rows.length,
      targetMean: meanTarget,
      targetMedian: medianTarget,
      targetHigh: highTarget,
      targetLow: lowTarget,
      counts: { buy, hold, sell },
      latestAsOf,
      freshness,
      hasUnknownDates: unknownDates > 0,
      hasStaleRecords: staleCount > 0,
      brokers: rows.map((r) => ({
        id: r.id,
        brokerName: r.broker_name,
        analystName: r.analyst_name,
        targetPrice: r.target_price,
        recommendationRaw: r.recommendation_raw,
        recommendationNorm: r.recommendation_norm,
        eps: r.eps,
        peRatio: r.pe_ratio,
        dividendYieldPct: r.dividend_yield_pct,
        sourceAsOf: r.source_as_of,
        freshness: assessFreshness(r.source_as_of, nowMs),
        sourceProvider: r.source_provider,
        rightsStatus: r.rights_status,
      })),
    });
  }

  return periods;
}

export async function fetchExternalConsensus(
  rawSymbol,
  { localDev = false, env = process.env, fetcher = fetch, now = new Date().toISOString() } = {}
) {
  const symInfo = normalizeSymbolAndMarket(rawSymbol);
  if (!symInfo) throw new Error('INVALID_SYMBOL');

  // 1. Official FMP endpoint for US stocks (requires FMP_API_KEY + display rights or local dev)
  if (symInfo.market === 'us' && env.FMP_API_KEY?.trim() && (env.FMP_DISPLAY_RIGHTS_CONFIRMED === 'true' || localDev)) {
    try {
      const res = await fetcher(
        `https://financialmodelingprep.com/stable/price-target-consensus?symbol=${encodeURIComponent(symInfo.symbol)}&apikey=${encodeURIComponent(env.FMP_API_KEY.trim())}`,
        { signal: AbortSignal.timeout(8000), cache: 'no-store' }
      );
      if (res.ok) {
        const list = await res.json();
        const item = Array.isArray(list) ? list[0] : list;
        if (item && Number(item.targetConsensus) > 0) {
          const id = `fmp_${symInfo.symbol}_12M_FWD`;
          const rights = env.FMP_DISPLAY_RIGHTS_CONFIRMED === 'true' ? 'CONFIRMED' : 'LOCAL_DEV_ONLY';
          await storage.run(
            `INSERT INTO research_consensus_records (
              id, symbol, market, source_provider, broker_name, fiscal_period,
              target_price, target_high, target_low, target_median, currency,
              recommendation_raw, recommendation_norm, analyst_count,
              source_as_of, retrieved_at, rights_status, raw_json, created_by, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET
              target_price = excluded.target_price, target_high = excluded.target_high,
              target_low = excluded.target_low, target_median = excluded.target_median,
              retrieved_at = excluded.retrieved_at, rights_status = excluded.rights_status`,
            id, symInfo.symbol, 'us', 'fmp_us', 'FMP Analyst Consensus', '12M_FWD',
            Number(item.targetConsensus), numOrNull(item.targetHigh), numOrNull(item.targetLow), numOrNull(item.targetMedian),
            'USD', null, 'UNKNOWN', 1, null, now, rights, JSON.stringify(item), 'system', now
          );
          return { ok: true, provider: 'fmp_us', symbol: symInfo.symbol };
        }
      }
    } catch {
      // Fall through cleanly without crashing
    }
  }

  // 2. Yahoo Finance aggregate consensus ONLY in Local Dev (never on public production!)
  if (localDev && isLocalDevEnvironment(env) && ['thai', 'dr', 'us'].includes(symInfo.market)) {
    try {
      const { default: YahooFinance } = await import('yahoo-finance2');
      const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });
      const yfSym = ['thai', 'dr'].includes(symInfo.market) ? `${symInfo.symbol}.BK` : symInfo.symbol;
      const q = await yf.quoteSummary(yfSym, { modules: ['financialData', 'recommendationTrend'] });
      const fd = q?.financialData;
      const trend = q?.recommendationTrend?.trend?.[0];
      if (fd && (Number(fd.targetMeanPrice) > 0 || Number(fd.numberOfAnalystOpinions) > 0)) {
        const id = `yahoo_dev_${symInfo.symbol}_12M_FWD`;
        const rec = normalizeRecommendation(fd.recommendationKey);
        const buyCount = Number(trend?.strongBuy || 0) + Number(trend?.buy || 0);
        const holdCount = Number(trend?.hold || 0);
        const sellCount = Number(trend?.sell || 0) + Number(trend?.strongSell || 0);
        const count = Number(fd.numberOfAnalystOpinions) || (buyCount + holdCount + sellCount) || 1;
        await storage.run(
          `INSERT INTO research_consensus_records (
            id, symbol, market, source_provider, broker_name, fiscal_period,
            target_price, target_high, target_low, target_median, currency,
            recommendation_raw, recommendation_norm, analyst_count,
            buy_count, hold_count, sell_count, source_as_of, retrieved_at,
            rights_status, raw_json, created_by, created_at
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET
            target_price = excluded.target_price, target_high = excluded.target_high,
            target_low = excluded.target_low, recommendation_raw = excluded.recommendation_raw,
            recommendation_norm = excluded.recommendation_norm, analyst_count = excluded.analyst_count,
            buy_count = excluded.buy_count, hold_count = excluded.hold_count, sell_count = excluded.sell_count,
            retrieved_at = excluded.retrieved_at, rights_status = 'LOCAL_DEV_ONLY'`,
          id,
          symInfo.symbol,
          symInfo.market,
          'yahoo_dev',
          'Yahoo Finance (Local Dev Preview)',
          '12M_FWD',
          numOrNull(fd.targetMeanPrice, { positive: true }),
          numOrNull(fd.targetHighPrice, { positive: true }),
          numOrNull(fd.targetLowPrice, { positive: true }),
          null,
          symInfo.market === 'us' ? 'USD' : 'THB',
          rec.raw,
          rec.norm,
          count,
          buyCount,
          holdCount,
          sellCount,
          null, // Yahoo summary does not disclose per-analyst date; mark explicitly unknown
          now,
          'LOCAL_DEV_ONLY',
          JSON.stringify({ financialData: fd, trend }),
          'local-dev',
          now
        );
        return { ok: true, provider: 'yahoo_dev', symbol: symInfo.symbol };
      }
    } catch {
      return { ok: false, provider: 'yahoo_dev', reason: 'UNAVAILABLE' };
    }
  }

  return { ok: false, reason: 'NO_LICENSED_EXTERNAL_SOURCE' };
}

export async function getStockResearch(rawSymbol, { includeLocalDev = false, nowMs = Date.now() } = {}) {
  const symInfo = normalizeSymbolAndMarket(rawSymbol);
  if (!symInfo) return null;

  const allowedRights = includeLocalDev ? ['CONFIRMED', 'LOCAL_DEV_ONLY'] : ['CONFIRMED'];
  const placeholders = allowedRights.map(() => '?').join(',');

  const consensusRows = await storage.all(
    `SELECT * FROM research_consensus_records
     WHERE symbol = ? AND rights_status IN (${placeholders})
     ORDER BY source_as_of DESC, retrieved_at DESC`,
    symInfo.symbol,
    ...allowedRights
  );

  const reportRows = await storage.all(
    `SELECT * FROM broker_research_documents
     WHERE symbol = ? AND review_status = 'approved' AND rights_status = 'CONFIRMED'
     ORDER BY report_date DESC, created_at DESC LIMIT 10`,
    symInfo.symbol
  );

  const periods = summarizeConsensus(consensusRows, nowMs);
  const reports = (reportRows || []).map((doc) => {
    let bullets = [];
    try {
      bullets = JSON.parse(doc.summary_bullets_json || '[]');
    } catch {}
    return {
      documentId: doc.document_id,
      symbol: doc.symbol,
      brokerName: doc.broker_name,
      reportTitle: doc.report_title,
      reportDate: doc.report_date,
      fiscalPeriod: doc.fiscal_period,
      targetPrice: doc.target_price,
      currency: doc.currency,
      recommendationRaw: doc.recommendation_raw,
      recommendationNorm: doc.recommendation_norm,
      bullets,
      evidencePage: doc.evidence_page,
      evidenceQuote: doc.evidence_quote,
      freshness: assessFreshness(doc.report_date, nowMs),
      version: doc.version,
      sourceUrl: doc.source_url,
    };
  });

  const warnings = [];
  if (!periods.length && !reports.length) warnings.push('NO_DATA');
  if (periods.some((p) => p.rightsStatus === 'LOCAL_DEV_ONLY')) warnings.push('LOCAL_DEV_PREVIEW_ONLY');
  if (periods.some((p) => p.hasStaleRecords) || reports.some((r) => r.freshness.isStale)) warnings.push('STALE_OVER_90D');
  if (periods.some((p) => p.hasUnknownDates) || reports.some((r) => r.freshness.status === 'unknown')) warnings.push('UNKNOWN_DATE');
  if (!reports.length) warnings.push('NO_PDF_EVIDENCE');

  return {
    symbol: symInfo.symbol,
    market: symInfo.market,
    status: periods.length || reports.length ? 'available' : 'no_data',
    consensusPeriods: periods,
    brokerReports: reports,
    warnings,
    disclaimer: 'ข้อมูลนักวิเคราะห์เป็นความเห็นจากบุคคลที่สามสำหรับใช้ประกอบการค้นคว้า ไม่ใช่คำแนะนำในการซื้อหรือขายหลักทรัพย์โดยอัตโนมัติ',
  };
}

export async function listResearchDirectory({ market = 'all', q = '', includeLocalDev = false, nowMs = Date.now() } = {}) {
  const allowedRights = includeLocalDev ? "('CONFIRMED', 'LOCAL_DEV_ONLY')" : "('CONFIRMED')";
  const consensusRows = await storage.all(
    `SELECT * FROM research_consensus_records WHERE rights_status IN ${allowedRights} ORDER BY symbol ASC, fiscal_period DESC, created_at DESC`
  );
  const reportRows = await storage.all(
    `SELECT * FROM broker_research_documents WHERE review_status = 'approved' AND rights_status IN ${allowedRights} ORDER BY symbol ASC, report_date DESC, created_at DESC`
  );

  const bySymbol = new Map();
  for (const r of consensusRows || []) {
    const entry = bySymbol.get(r.symbol) || { symbol: r.symbol, market: r.market || 'thai', consensusRows: [], reportCount: 0, latestReportDate: null };
    entry.consensusRows.push(r);
    bySymbol.set(r.symbol, entry);
  }
  for (const d of reportRows || []) {
    const entry = bySymbol.get(d.symbol) || { symbol: d.symbol, market: d.market || 'thai', consensusRows: [], reportCount: 0, latestReportDate: null };
    entry.reportCount += 1;
    if (d.report_date && (!entry.latestReportDate || d.report_date > entry.latestReportDate)) {
      entry.latestReportDate = d.report_date;
    }
    bySymbol.set(d.symbol, entry);
  }

  const symbols = [...bySymbol.keys()];
  const priceBySymbol = new Map();
  if (symbols.length) {
    try {
      const candleRows = await storage.all(
        `SELECT c.symbol, c.time, c.bar_json
         FROM scanner_candles c
         JOIN (
           SELECT symbol, MAX(time) AS max_time
           FROM scanner_candles
           WHERE timeframe = '1d' AND symbol IN (SELECT value FROM json_each(?))
           GROUP BY symbol
         ) latest ON latest.symbol = c.symbol AND latest.max_time = c.time
         WHERE c.timeframe = '1d'`,
        JSON.stringify(symbols)
      );
      for (const row of candleRows || []) {
        try {
          const parsed = JSON.parse(row.bar_json);
          if (Number.isFinite(Number(parsed?.close))) {
            priceBySymbol.set(row.symbol, { close: Number(parsed.close), day: row.time });
          }
        } catch {}
      }
    } catch {}
  }

  const query = String(q || '').trim().toUpperCase();
  const marketFilter = String(market || 'all').toLowerCase();
  const items = [];

  for (const entry of bySymbol.values()) {
    if (marketFilter !== 'all' && entry.market !== marketFilter) continue;
    const asset = ALL_ASSETS.find((a) => a.symbol === entry.symbol);
    const name = asset?.name || entry.symbol;
    if (query && !entry.symbol.includes(query) && !name.toUpperCase().includes(query)) continue;

    const periods = summarizeConsensus(entry.consensusRows, nowMs);
    const primary = periods[0] || null;
    const priceInfo = priceBySymbol.get(entry.symbol) || null;
    const currentPrice = priceInfo?.close ?? null;
    const targetMean = primary?.targetMean ?? null;
    const upsidePct =
      targetMean && currentPrice && currentPrice > 0
        ? Math.round(((targetMean - currentPrice) / currentPrice) * 1000) / 10
        : null;

    items.push({
      symbol: entry.symbol,
      name,
      market: entry.market,
      sector: asset?.sector || null,
      currentPrice,
      priceDay: priceInfo?.day || null,
      targetMean,
      targetLow: primary?.targetLow ?? null,
      targetHigh: primary?.targetHigh ?? null,
      currency: primary?.currency || (entry.market === 'us' ? 'USD' : 'THB'),
      upsidePct,
      analystCount: primary?.analystCount ?? 0,
      counts: primary?.counts || { buy: 0, hold: 0, sell: 0, unknown: 0 },
      sourceProvider: primary?.sourceProvider || (entry.reportCount > 0 ? 'broker_pdf' : null),
      rightsStatus: primary?.rightsStatus || 'CONFIRMED',
      latestAsOf: primary?.latestAsOf || entry.latestReportDate || null,
      freshness: primary?.freshness || assessFreshness(entry.latestReportDate, nowMs),
      reportCount: entry.reportCount,
    });
  }

  items.sort((a, b) => (b.upsidePct ?? -9999) - (a.upsidePct ?? -9999) || (b.analystCount - a.analystCount) || a.symbol.localeCompare(b.symbol));
  return { items, total: items.length };
}

export async function listAdminResearch({ symbol = '' } = {}) {
  const symFilter = symbol.trim().toUpperCase();
  const consensus = symFilter
    ? await storage.all('SELECT * FROM research_consensus_records WHERE symbol = ? ORDER BY created_at DESC LIMIT 100', symFilter)
    : await storage.all('SELECT * FROM research_consensus_records ORDER BY created_at DESC LIMIT 100');
  const documents = symFilter
    ? await storage.all('SELECT * FROM broker_research_documents WHERE symbol = ? ORDER BY created_at DESC LIMIT 100', symFilter)
    : await storage.all('SELECT * FROM broker_research_documents ORDER BY created_at DESC LIMIT 100');

  return {
    consensus: (consensus || []).map((r) => ({ ...r, freshness: assessFreshness(r.source_as_of) })),
    documents: (documents || []).map((d) => ({ ...d, freshness: assessFreshness(d.report_date) })),
    summary: {
      consensusCount: consensus?.length || 0,
      documentCount: documents?.length || 0,
      needsReviewCount: (documents || []).filter((d) => d.review_status === 'needs_review').length,
      approvedCount: (documents || []).filter((d) => d.review_status === 'approved' && d.rights_status === 'CONFIRMED').length,
    },
  };
}

export async function deleteConsensusRecord(id) {
  await storage.run('DELETE FROM research_consensus_records WHERE id = ?', id);
}

export async function formatResearchContextForAi(symbol, { includeLocalDev = false } = {}) {
  const data = await getStockResearch(symbol, { includeLocalDev });
  if (!data || data.status === 'no_data') return '';
  const lines = [];
  for (const p of data.consensusPeriods.slice(0, 2)) {
    const tp = p.targetMean ? `${p.targetMean} ${p.currency} (กรอบ ${p.targetLow ?? '—'}–${p.targetHigh ?? '—'})` : 'ไม่ระบุราคาเป้าหมาย';
    lines.push(
      `• Consensus [${data.symbol} · ${p.fiscalPeriod} · ที่มา: ${p.sourceProvider}]: เป้าหมายเฉลี่ย=${tp}, นักวิเคราะห์=${p.analystCount} ราย (Buy=${p.counts.buy}/Hold=${p.counts.hold}/Sell=${p.counts.sell}), วันที่ข้อมูล=${p.latestAsOf || 'ไม่ระบุ'} (${p.freshness.label})`
    );
  }
  for (const r of data.brokerReports.slice(0, 3)) {
    lines.push(
      `• บทวิเคราะห์ ${r.brokerName} (${r.reportDate || 'ไม่ระบุวัน'}, หน้า ${r.evidencePage ?? '?'}): เป้าหมาย=${r.targetPrice ?? '—'} ${r.currency}, คำแนะนำ="${r.recommendationRaw || r.recommendationNorm}", หลักฐาน: "${r.evidenceQuote || ''}"`
    );
  }
  return lines.join('\n');
}
